// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Core.Services.Push;

public class ExpoPushService : IPushNotificationService
{
    private const string PushEndpoint = "--/api/v2/push/send";
    private const string ReceiptsEndpoint = "--/api/v2/push/getReceipts";
    private const int MaxAttempts = 4;
    private const int ReceiptBatchSize = 1000; // keep-comment: Expo's getReceipts limit
    private static readonly TimeSpan FirstRetryDelay = TimeSpan.FromSeconds(2);
    private static readonly TimeSpan MaxRetryAfter = TimeSpan.FromSeconds(30);
    private static readonly TimeSpan ReceiptDelay = TimeSpan.FromMinutes(15); // keep-comment: Expo's advice for when to read receipts
    private static readonly TimeSpan ReceiptLifetime = TimeSpan.FromHours(24); // keep-comment: Expo deletes receipts after this
    private static readonly JsonSerializerOptions _jsonOptions = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    private readonly IUserPushTokenRepository _userPushTokenRepository;
    private readonly IPendingPushReceiptRepository _pendingReceiptRepository;
    private readonly IUserRepository _userRepository;
    private readonly IUserBlockRepository _userBlockRepository;
    private readonly HttpClient _httpClient;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger _logger;

    public ExpoPushService(
        IUserPushTokenRepository userPushTokenRepository,
        IPendingPushReceiptRepository pendingReceiptRepository,
        IUserRepository userRepository,
        IUserBlockRepository userBlockRepository,
        HttpClient httpClient,
        TimeProvider timeProvider,
        IConfiguration configuration,
        ILogger<ExpoPushService> logger)
    {
        _userPushTokenRepository = userPushTokenRepository;
        _pendingReceiptRepository = pendingReceiptRepository;
        _userRepository = userRepository;
        _userBlockRepository = userBlockRepository;
        _httpClient = httpClient;
        _timeProvider = timeProvider;
        _logger = logger;

        // Required once push security is turned on in the Expo dashboard, optional before that. keep-comment: why the token may be missing
        var accessToken = configuration["ExpoPush:AccessToken"];
        if (accessToken is not null)
            _httpClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
    }

    public async Task<Result> RegisterTokenAsync(string userIdentifier, string expoToken, string platform, CancellationToken ctoken)
    {
        var userResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (userResult.Message is not null)
            return Result.Fail(userResult.Message);

        await _userPushTokenRepository.UpsertAsync(userResult.Value, expoToken, platform, ctoken);

        return Result.Ok();
    }

    public async Task<Result> SendToUsersAsync(IReadOnlyCollection<int> userIds, string title, string body, IReadOnlyDictionary<string, object> data, CancellationToken ctoken, int? fromUserId = null)
    {
        try
        {
            var recipients = userIds.Distinct().ToList();
            var requested = recipients.Count;

            if (fromUserId is int senderId && recipients.Count > 0)
                recipients = recipients.Except(await GetBlockersAsync(senderId, recipients, ctoken)).ToList();

            if (recipients.Count == 0)
                return Result.Ok();

            var tokens = await _userPushTokenRepository.GetTokensForUsersAsync(recipients, ctoken);

            _logger.LogInformation(
                "ExpoPushService: SendToUsersAsync -> {PushType} to {Recipients} recipients, {SkippedBlocked} skipped as blockers, {Tokens} devices",
                data.GetValueOrDefault("type"), recipients.Count, requested - recipients.Count, tokens.Count);

            await SendToTokensAsync(tokens, title, body, data, ctoken);

            return Result.Ok();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "ExpoPushService: SendToUsersAsync -> An unexpected error occurred while sending push notifications to {Count} users.", userIds.Count);
            return Result.Fail(new Message(500, "An error occurred while sending push notifications."));
        }
    }

    // Fails open: a failed block lookup still sends. keep-comment: deliberate
    private async Task<int[]> GetBlockersAsync(int senderId, IReadOnlyCollection<int> recipients, CancellationToken ctoken)
    {
        try
        {
            return await _userBlockRepository.GetUsersWhoBlockedAsync(senderId, recipients, ctoken);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: could not read who has blocked user {UserId}; sending to everyone.", senderId);
            return [];
        }
    }

    public async Task<Result> CheckReceiptsAsync(CancellationToken ctoken)
    {
        try
        {
            var now = _timeProvider.GetUtcNow().UtcDateTime;

            await DropExpiredReceiptsAsync(now, ctoken);

            var afterId = 0;
            while (true)
            {
                var due = await _pendingReceiptRepository.GetDueAsync(now - ReceiptDelay, afterId, ReceiptBatchSize, ctoken);

                if (due.Count == 0)
                    break;

                await ReadReceiptsAsync(due, ctoken);

                if (due.Count < ReceiptBatchSize)
                    break;

                afterId = due.Max(r => r.Id);
            }

            return Result.Ok();
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: CheckReceiptsAsync -> An unexpected error occurred while reading push receipts.");
            return Result.Fail(new Message(500, "An error occurred while reading push receipts."));
        }
    }

    private async Task SendToTokensAsync(IReadOnlyCollection<UserPushToken> tokens, string title, string body, IReadOnlyDictionary<string, object> data, CancellationToken ctoken)
    {
        var tokenByExpoToken = tokens.GroupBy(t => t.ExpoToken).ToDictionary(g => g.Key, g => g.First());
        var expoPushMsg = tokenByExpoToken.Keys.Select(token => new ExpoPushMessage(
            To: token,
            Title: title,
            Body: body,
            Data: data
        ))
        .ToList()
        .Chunk(100); // keep-comment: Expo's recommended batch size

        foreach (var batch in expoPushMsg)
        {
            using var response = await PostWithRetryAsync(PushEndpoint, batch, ctoken);
            if (response is null)
                continue;

            var ticketsResponse = await response.Content.ReadFromJsonAsync<ExpoTicketsResponse>(cancellationToken: ctoken);
            if (ticketsResponse == null)
            {
                _logger.LogError("ExpoPushService: Failed to parse Expo tickets response for {Count} push notifications. Response content was null.", batch.Length);
                continue;
            }

            var accepted = new List<PushTicket>();

            // Tickets match messages by position; ticket.Id is a receipt id, not the token. keep-comment: Expo's ticket order contract
            foreach (var (message, ticket) in batch.Zip(ticketsResponse.Data))
            {
                var token = tokenByExpoToken[message.To];
                if (ticket.Status == "ok")
                {
                    if (ticket.Id is not null)
                        accepted.Add(new PushTicket(token.Id, ticket.Id));
                    continue;
                }

                await HandleFailureAsync(ticket, message.To, token.UserId, ctoken);
            }

            if (accepted.Count > 0)
                await SaveTicketsAsync(accepted, ctoken);
        }
    }

    // A failure is only logged, so the remaining batches are still sent.
    private async Task SaveTicketsAsync(List<PushTicket> accepted, CancellationToken ctoken)
    {
        try
        {
            await _pendingReceiptRepository.AddAsync(accepted, _timeProvider.GetUtcNow().UtcDateTime, ctoken);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: {Count} push tickets were not saved, so their receipts will not be read.", accepted.Count);
        }
    }

    // A failure is only logged; Expo reports the token again at the next push.
    private async Task RemoveStaleTokenAsync(string expoToken, int userId, CancellationToken ctoken)
    {
        try
        {
            await _userPushTokenRepository.DeleteByTokenAsync(expoToken, ctoken);
            _logger.LogInformation("ExpoPushService: Removed a stale push token for user {UserId}", userId);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: Could not remove a stale push token for user {UserId}.", userId);
        }
    }

    private async Task ReadReceiptsAsync(IReadOnlyList<DuePushReceipt> due, CancellationToken ctoken)
    {
        using var response = await PostWithRetryAsync(ReceiptsEndpoint, new ExpoReceiptsRequest(due.Select(r => r.TicketId).ToList()), ctoken);
        if (response is null)
            return;

        var receiptsResponse = await response.Content.ReadFromJsonAsync<ExpoReceiptsResponse>(cancellationToken: ctoken);
        if (receiptsResponse?.Data is null)
        {
            _logger.LogError("ExpoPushService: Failed to parse Expo receipts response for {Count} tickets.", due.Count);
            return;
        }

        var read = new List<int>();
        var failedTokens = new HashSet<string>();

        // A ticket missing from the response has no receipt yet, so its row stays for the next run. keep-comment: why unread rows stay
        foreach (var pending in due)
        {
            if (!receiptsResponse.Data.TryGetValue(pending.TicketId, out var receipt))
                continue;

            read.Add(pending.Id);
            if (receipt.Status == "ok" || !failedTokens.Add(pending.ExpoToken))
                continue;

            await HandleFailureAsync(receipt, pending.ExpoToken, pending.UserId, ctoken);
        }

        if (read.Count > 0)
            await DeleteReadReceiptsAsync(read, ctoken);
    }

    // A failure is only logged, so the receipts are still read.
    private async Task DropExpiredReceiptsAsync(DateTime now, CancellationToken ctoken)
    {
        try
        {
            var expired = await _pendingReceiptRepository.DeleteSentBeforeAsync(now - ReceiptLifetime, ctoken);
            if (expired > 0)
                _logger.LogWarning("ExpoPushService: {Count} push receipts never arrived within a day and were dropped.", expired);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: Expired push receipts could not be dropped.");
        }
    }

    // A failure is only logged, so the next batch is still read.
    private async Task DeleteReadReceiptsAsync(List<int> read, CancellationToken ctoken)
    {
        try
        {
            await _pendingReceiptRepository.DeleteAsync(read, ctoken);
        }
        catch (Exception ex) when (!ctoken.IsCancellationRequested)
        {
            _logger.LogError(ex, "ExpoPushService: {Count} read push receipts were not deleted and will be read again.", read.Count);
        }
    }

    private async Task HandleFailureAsync(ExpoTicket failure, string expoToken, int userId, CancellationToken ctoken)
    {
        if (failure.Details?.Error == "DeviceNotRegistered")
        {
            // The app was uninstalled or the token revoked. keep-comment: what DeviceNotRegistered means
            await RemoveStaleTokenAsync(expoToken, userId, ctoken);
            return;
        }

        // Other errors keep the token but need attention, so they warn without failing the caller. keep-comment: why only DeviceNotRegistered deletes
        _logger.LogWarning("ExpoPushService: Push notification failed for a device of user {UserId}. Error: {Error} — {Message}",
            userId, failure.Details?.Error, failure.Message);
    }

    // Retries network errors, 429 and 5xx with a growing wait; any other status is final. keep-comment: Expo's retry advice
    private async Task<HttpResponseMessage?> PostWithRetryAsync<T>(string endpoint, T body, CancellationToken ctoken)
    {
        for (var attempt = 1; ; attempt++)
        {
            TimeSpan? retryAfter = null;
            string failure;

            try
            {
                var response = await _httpClient.PostAsJsonAsync(endpoint, body, _jsonOptions, ctoken);
                if (response.IsSuccessStatusCode)
                    return response;

                if (!IsTransient(response.StatusCode))
                {
                    _logger.LogError("ExpoPushService: Expo refused a request to {Endpoint}. Status Code: {StatusCode}", endpoint, response.StatusCode);
                    response.Dispose();
                    return null;
                }

                retryAfter = response.Headers.RetryAfter?.Delta;
                failure = $"status {(int)response.StatusCode}";
                response.Dispose();
            }
            catch (HttpRequestException ex)
            {
                failure = ex.Message;
            }
            catch (TaskCanceledException) when (!ctoken.IsCancellationRequested)
            {
                failure = "timeout";
            }

            if (attempt == MaxAttempts)
            {
                _logger.LogError("ExpoPushService: Gave up on a request to {Endpoint} after {Attempts} attempts. Last failure: {Failure}", endpoint, attempt, failure);
                return null;
            }

            var delay = RetryDelay(attempt, retryAfter);
            _logger.LogWarning("ExpoPushService: A request to {Endpoint} failed ({Failure}); retrying in {Delay}.", endpoint, failure, delay);
            await Task.Delay(delay, _timeProvider, ctoken);
        }
    }

    private static bool IsTransient(HttpStatusCode statusCode)
    {
        return statusCode == HttpStatusCode.TooManyRequests || (int)statusCode >= 500;
    }

    private static TimeSpan RetryDelay(int attempt, TimeSpan? retryAfter)
    {
        if (retryAfter is TimeSpan wanted && wanted > TimeSpan.Zero)
            return wanted < MaxRetryAfter ? wanted : MaxRetryAfter;

        return FirstRetryDelay * Math.Pow(2, attempt - 1);
    }

    public async Task<Result> UnregisterTokenAsync(string userIdentifier, string expoToken, CancellationToken ctoken)
    {
        var userIdResult = await _userRepository.ResolveUserIdAsync(userIdentifier, ctoken);
        if (userIdResult.Message is not null)
            return Result.Fail(userIdResult.Message);

        var token = await _userPushTokenRepository.GetByTokenAndUserAsync(expoToken, userIdResult.Value, ctoken);
        if (token is null)
        {
            _logger.LogWarning("ExpoPushService: UnregisterTokenAsync -> Attempted to unregister a push token for user {UserId}, but it was not found.", userIdResult.Value);
            return Result.Fail(new Message(404, "Push token not found for user."));
        }

        await _userPushTokenRepository.DeleteByTokenAsync(expoToken, ctoken);

        return Result.Ok();
    }

    private record ExpoPushMessage(
    string To, string Title, string Body,
    IReadOnlyDictionary<string, object> Data,
    string Sound = "default",
    string ChannelId = "default",   // keep-comment: ignored on iOS, routes Android to the named channel
    string Priority = "high");      // keep-comment: Android's default "normal" waits for a sleeping phone to wake

    private record ExpoTicket(string Status, string? Id, string? Message,
        ExpoTicketDetails? Details);
    private record ExpoTicketDetails(string? Error);
    private record ExpoTicketsResponse(IReadOnlyList<ExpoTicket> Data);
    private record ExpoReceiptsRequest(IReadOnlyList<string> Ids);
    private record ExpoReceiptsResponse(IReadOnlyDictionary<string, ExpoTicket>? Data);
}

// https://docs.expo.dev/push-notifications/sending-notifications/ keep-comment: the API reference
