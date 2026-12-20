// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using WebDataContracts.RequestModels.ContentReport;
using WebDataContracts.ResponseModels.ContentReport;

namespace Core.Services.Reporting;

public class ContentReportService : IContentReportService
{
    private const int DefaultMaxReportsPerUserPerDay = 5;
    private const int DefaultDismissedReportsBeforeHideIsWithheld = 3;
    private const int DefaultSnapshotMaxLength = 2000;

    // keep-comment: a rolling window like ActiveObstacles, not a calendar day
    private static readonly TimeSpan DayWindow = TimeSpan.FromHours(24);

    private const int DefaultPageSize = 25;
    private const int MaxPageSize = 100;

    private readonly IContentReportRepository _reportRepository;
    private readonly IUserRepository _userRepository;
    private readonly IWebDavService _webDavService;
    private readonly IPushQueue _pushQueue;
    private readonly ContentReportResponseFactory _responseFactory;
    private readonly StigviddMetrics _metrics;
    private readonly ReportableContentHandlers _handlers;
    private readonly ILogger<ContentReportService> _logger;
    private readonly int _maxReportsPerUserPerDay;
    private readonly int _dismissedReportsBeforeHideIsWithheld;
    private readonly int _snapshotMaxLength;

    public ContentReportService(
        IContentReportRepository reportRepository,
        IUserRepository userRepository,
        IWebDavService webDavService,
        IPushQueue pushQueue,
        ContentReportResponseFactory responseFactory,
        StigviddMetrics metrics,
        ReportableContentHandlers handlers,
        ILogger<ContentReportService> logger,
        IConfiguration configuration)
    {
        _reportRepository = reportRepository;
        _userRepository = userRepository;
        _webDavService = webDavService;
        _pushQueue = pushQueue;
        _responseFactory = responseFactory;
        _metrics = metrics;
        _handlers = handlers;
        _logger = logger;
        _maxReportsPerUserPerDay = int.TryParse(configuration["ContentReports:MaxReportsPerUserPerDay"], out var max)
            ? max : DefaultMaxReportsPerUserPerDay;
        _dismissedReportsBeforeHideIsWithheld = int.TryParse(configuration["ContentReports:DismissedReportsBeforeHideIsWithheld"], out var threshold)
            ? threshold : DefaultDismissedReportsBeforeHideIsWithheld;
        _snapshotMaxLength = int.TryParse(configuration["ContentReports:SnapshotMaxLength"], out var length)
            ? length : DefaultSnapshotMaxLength;
    }

    public async Task<Result<ContentReportResponse?>> CreateAsync(
        string reporterIdentifier, CreateContentReportRequest request, CancellationToken ctoken)
    {
        return await MetricOutcome.RecordAsync(
            () => CreateCoreAsync(reporterIdentifier, request, ctoken),
            outcome => _metrics.RecordContentReport(ContentTypeTag(request.ContentType), outcome),
            ctoken);
    }

    private string ContentTypeTag(string? contentType)
    {
        if (!Enum.TryParse<ReportedContentType>(contentType, out var parsed))
            return MetricTags.Values.ContentTypeUnknown;

        return _handlers.For(parsed)?.MetricTag ?? MetricTags.Values.ContentTypeUnknown;
    }

    private async Task<Result<ContentReportResponse?>> CreateCoreAsync(
        string reporterIdentifier, CreateContentReportRequest request, CancellationToken ctoken)
    {
        if (!Enum.TryParse<ReportedContentType>(request.ContentType, out var contentType)
            || contentType == ReportedContentType.Unknown)
            return Result.Fail<ContentReportResponse?>(new Message(400, $"Unknown content type {request.ContentType}."));

        var reason = Enum.TryParse<ReportReason>(request.Reason, out var parsedReason) ? parsedReason : ReportReason.Other;

        var reporterIdResult = await _userRepository.ResolveUserIdAsync(reporterIdentifier, ctoken);

        if (reporterIdResult.Message is not null)
            return Result.Fail<ContentReportResponse?>(reporterIdResult.Message);

        var reporterUserId = reporterIdResult.Value;

        var capResult = await IsOverDailyCapAsync(reporterUserId, ctoken);

        if (capResult.IsFailure && capResult.Message != null)
            return Result.Fail<ContentReportResponse?>(capResult.Message);

        var contentResult = await _reportRepository.GetReportableContentAsync(contentType, request.ContentIdentifier, reporterUserId, ctoken);

        if (!contentResult.IsSuccess)
            return Result.Fail<ContentReportResponse?>(new Message(404, $"{request.ContentType} with identifier {request.ContentIdentifier} not found."));

        var content = contentResult.Value;

        if (content.AuthorUserId == reporterUserId)
            return Result.Fail<ContentReportResponse?>(new Message(400, "You cannot report your own content."));

        var alreadyReported = await _reportRepository.HasReporterAlreadyReportedAsync(
            reporterUserId, contentType, content.ContentId, ctoken);

        if (alreadyReported)
            return Result.Fail<ContentReportResponse?>(new Message(409, "You have already reported this content."));

        var hideOutcome = await DecideHideOutcomeAsync(reporterUserId, content.ModerationState, ctoken);

        var report = new ContentReport
        {
            ContentType = contentType,
            ContentId = content.ContentId,
            ContentIdentifier = content.ContentIdentifier,
            TrailId = content.TrailId,
            TrailIdentifier = content.TrailIdentifier,
            ContentSnapshot = Clip(content.Snapshot),
            AuthorNickNameSnapshot = content.AuthorNickName,
            ContentAuthorUserId = content.AuthorUserId,
            ReporterUserId = reporterUserId,
            Reason = reason,
            ReporterNote = request.ReporterNote,
            Status = ReportStatus.Pending,
            HideOutcome = hideOutcome,
            // keep-comment: the content's own paths, not copies; see docs/notes/hidden-reported-content-is-frozen-for-its-owner.md
            Images = content.ImageUrls.Select(url => new ContentReportImage { ImageUrl = url }).ToList(),
        };

        var addResult = await _reportRepository.AddReportAsync(report, hideOutcome == ReportHideOutcome.Hidden, ctoken);

        if (addResult.Status == RepositoryResultStatus.Conflict)
            return Result.Fail<ContentReportResponse?>(new Message(409, "You have already reported this content."));

        if (!addResult.IsSuccess)
            return Result.Fail<ContentReportResponse?>(new Message(404, $"{request.ContentType} with identifier {request.ContentIdentifier} not found."));

        return Result.Ok<ContentReportResponse?>(_responseFactory.Create(addResult.Value));
    }

    public async Task<Result<PagedResult<ContentReportSummaryResponse>>> GetQueueAsync(
        string? status, string? contentType, string? hideOutcome, int page, int pageSize, CancellationToken ctoken)
    {
        // keep-comment: an ignored unknown filter would show a full queue as empty, so it is a 400
        if (!TryParseFilter<ReportStatus>(status, out var parsedStatus))
            return BadFilter<PagedResult<ContentReportSummaryResponse>>(nameof(status), Enum.GetNames<ReportStatus>());

        if (!TryParseFilter<ReportedContentType>(contentType, out var parsedContentType))
            return BadFilter<PagedResult<ContentReportSummaryResponse>>(nameof(contentType), Enum.GetNames<ReportedContentType>());

        if (!TryParseFilter<ReportHideOutcome>(hideOutcome, out var parsedHideOutcome))
            return BadFilter<PagedResult<ContentReportSummaryResponse>>(nameof(hideOutcome), Enum.GetNames<ReportHideOutcome>());

        var result = await _reportRepository.GetPagedAsync(
            parsedStatus, parsedContentType, parsedHideOutcome, Math.Max(page, 1), ClampPageSize(pageSize), ctoken);

        return Result.Ok(new PagedResult<ContentReportSummaryResponse>(
            _responseFactory.Create(result.Items),
            result.Page,
            result.HasMore,
            result.TotalCount));
    }

    public async Task<Result<ContentReportDetailResponse>> GetDetailAsync(string identifier, CancellationToken ctoken)
    {
        var summaryResult = await _reportRepository.GetSummaryByIdentifierAsync(identifier, ctoken);

        if (!summaryResult.IsSuccess)
            return Result.Fail<ContentReportDetailResponse>(new Message(404, $"No report with identifier {identifier}."));

        return await WithStatisticsAsync(summaryResult.Value, identifier, ctoken);
    }

    public async Task<Result<ContentReportCountsResponse>> GetCountsAsync(CancellationToken ctoken)
    {
        var result = await _reportRepository.GetCountsByStatusAsync(ctoken);

        return Result.Ok(_responseFactory.Create(result));
    }

    // keep-comment: the same threshold as the hide decision, so a marked reporter's next report hides nothing
    public async Task<Result<PagedResult<ReporterStatisticResponse>>> GetReporterStatisticsAsync(
        int page, int pageSize, CancellationToken ctoken)
    {
        var result = await _reportRepository.GetReporterStatisticsAsync(
            Math.Max(page, 1), ClampPageSize(pageSize), ctoken);

        var items = result.Items
            .Select(reporter => _responseFactory.Create(
                reporter,
                reporter.Dismissed >= _dismissedReportsBeforeHideIsWithheld))
            .ToList();

        return Result.Ok(new PagedResult<ReporterStatisticResponse>(
            items, result.Page, result.HasMore, result.TotalCount));
    }

    public async Task<Result<PagedResult<AuthorStatisticResponse>>> GetAuthorStatisticsAsync(
        int page, int pageSize, CancellationToken ctoken)
    {
        var result = await _reportRepository.GetAuthorStatisticsAsync(
            Math.Max(page, 1), ClampPageSize(pageSize), ctoken);

        return Result.Ok(new PagedResult<AuthorStatisticResponse>(
            _responseFactory.Create(result.Items),
            result.Page,
            result.HasMore,
            result.TotalCount));
    }

    // keep-comment: the same decision again is a no-op; a contradicting one is a 409, since upholding hard-deletes
    public async Task<Result<ContentReportDetailResponse>> DecideAsync(
        string identifier, DecideContentReportRequest request, string decidedBy, CancellationToken ctoken)
    {
        if (!TryParseDecision(request.Decision, out var decision))
            return Result.Fail<ContentReportDetailResponse>(new Message(400, "Decision must be Dismiss or Uphold."));

        var reportResult = await _reportRepository.GetByIdentifierAsync(identifier, ctoken);

        if (!reportResult.IsSuccess)
            return Result.Fail<ContentReportDetailResponse>(new Message(404, $"No report with identifier {identifier}."));

        var report = reportResult.Value;

        switch (Classify(report.Status, decision))
        {
            case DecisionRoute.NoOp:
                return await GetDetailAsync(identifier, ctoken);

            case DecisionRoute.Conflict:
                return Result.Fail<ContentReportDetailResponse>(new Message(409,
                    $"This report is already {report.Status} and cannot be {request.Decision}ed."));
        }

        var outcome = await _reportRepository.ApplyDecisionAsync(
            report.ContentType, report.ContentId, decision, decidedBy, request.DecisionNote, ctoken);

        // keep-comment: files go after the commit, so a failed save never loses images of content that stays
        await MediaFiles.DeleteAsync(
            _webDavService,
            _logger,
            outcome.DeletedImageUrls,
            $"ReportIdentifier: {identifier}, ContentType: {report.ContentType}, ContentId: {report.ContentId}");

        foreach (var push in outcome.Pushes)
            _pushQueue.Enqueue(push);

        return await GetDetailAsync(identifier, ctoken);
    }

    private enum DecisionRoute { Apply, NoOp, Conflict }

    // keep-comment: upholding ContentExpired is allowed so the strike lands even after the content went
    private static DecisionRoute Classify(ReportStatus current, ReportStatus decision)
    {
        return current switch
        {
            ReportStatus.Pending => DecisionRoute.Apply,
            ReportStatus.ContentExpired when decision == ReportStatus.Upheld => DecisionRoute.Apply,
            _ when current == decision => DecisionRoute.NoOp,
            _ => DecisionRoute.Conflict,
        };
    }

    private static bool TryParseDecision(string? decision, out ReportStatus parsed)
    {
        parsed = ReportStatus.Pending;

        if (string.Equals(decision, "Dismiss", StringComparison.OrdinalIgnoreCase))
            parsed = ReportStatus.Dismissed;
        else if (string.Equals(decision, "Uphold", StringComparison.OrdinalIgnoreCase))
            parsed = ReportStatus.Upheld;
        else
            return false;

        return true;
    }

    private async Task<Result<ContentReportDetailResponse>> WithStatisticsAsync(
        ContentReportSummary summary, string identifier, CancellationToken ctoken)
    {
        var raw = await _reportRepository.GetByIdentifierAsync(identifier, ctoken);

        if (!raw.IsSuccess)
            return Result.Fail<ContentReportDetailResponse>(new Message(404, $"No report with identifier {identifier}."));

        var strikes = 0;

        if (raw.Value.ContentAuthorUserId is { } authorUserId)
        {
            strikes = await _reportRepository.CountUpheldContentByAuthorAsync(authorUserId, ctoken);
        }

        var record = new ReporterRecord(0, 0, 0, 0);

        if (raw.Value.ReporterUserId is { } reporterUserId)
        {
            record = await _reportRepository.GetReporterRecordAsync(reporterUserId, ctoken);
        }

        return Result.Ok(_responseFactory.Create(summary, strikes, record));
    }

    private static Result<T> BadFilter<T>(string name, string[] allowed)
    {
        return Result.Fail<T>(new Message(400, $"Unknown {name}. Use one of: {string.Join(", ", allowed)}."));
    }

    private static int ClampPageSize(int pageSize)
    {
        return pageSize <= 0 ? DefaultPageSize : Math.Min(pageSize, MaxPageSize);
    }

    private static bool TryParseFilter<T>(string? value, out T? parsed) where T : struct, Enum
    {
        parsed = null;

        if (string.IsNullOrWhiteSpace(value))
            return true;

        if (!Enum.TryParse<T>(value, ignoreCase: true, out var result) || !Enum.IsDefined(result))
            return false;

        parsed = result;
        return true;
    }

    // keep-comment: zero means no cap
    private async Task<Result> IsOverDailyCapAsync(int reporterUserId, CancellationToken ctoken)
    {
        if (_maxReportsPerUserPerDay <= 0)
            return Result.Ok();

        var count = await _reportRepository.CountReportsByReporterSinceAsync(
            reporterUserId, DateTime.UtcNow - DayWindow, ctoken);

        return count >= _maxReportsPerUserPerDay
            ? Result.Fail(new Message(429, "You have reported too much content today. Try again later."))
            : Result.Ok();
    }

    // keep-comment: an often-dismissed reporter's reports still queue but stop hiding; zero disables this
    private async Task<ReportHideOutcome> DecideHideOutcomeAsync(
        int reporterUserId, ModerationState currentState, CancellationToken ctoken)
    {
        if (currentState == ModerationState.HiddenPendingReview)
            return ReportHideOutcome.AlreadyHidden;

        if (_dismissedReportsBeforeHideIsWithheld <= 0)
            return ReportHideOutcome.Hidden;

        var dismissed = await _reportRepository.CountDismissedReportsByReporterAsync(reporterUserId, ctoken);

        return dismissed >= _dismissedReportsBeforeHideIsWithheld
            ? ReportHideOutcome.WithheldReporterDismissed
            : ReportHideOutcome.Hidden;
    }

    private string? Clip(string? snapshot)
    {
        return snapshot is not null && snapshot.Length > _snapshotMaxLength
            ? snapshot[.._snapshotMaxLength]
            : snapshot;
    }
}
