// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Telemetry;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Logging;
using WebDataContracts.ResponseModels.Friend;
using WebDataContracts.ResponseModels.Review;
using WebDataContracts.ResponseModels.Trail;
using WebDataContracts.ResponseModels.User;

namespace Core.Services.Account;

public class UserService : IUserService
{
    private readonly IUserRepository _userRepository;
    private readonly IAccountDeletionRepository _accountDeletionRepository;
    private readonly UserResponseFactory _userResponseFactory;
    private readonly IHikeService _hikeService;
    private readonly IWebDavService _webDavService;
    private readonly IUserBlockService _userBlockService;
    private readonly IPushQueue _pushQueue;
    private readonly StigviddMetrics _metrics;
    private readonly ILogger<UserService> _logger;

    public UserService(IUserRepository userResponseRepository,
    IAccountDeletionRepository accountDeletionRepository,
    UserResponseFactory userResponseFactory,
    IHikeService hikeService,
    IWebDavService webDavService,
    IUserBlockService userBlockService,
    IPushQueue pushQueue,
    StigviddMetrics metrics,
    ILogger<UserService> logger)
    {
        _pushQueue = pushQueue;
        _userRepository = userResponseRepository;
        _accountDeletionRepository = accountDeletionRepository;
        _userResponseFactory = userResponseFactory;
        _hikeService = hikeService;
        _webDavService = webDavService;
        _userBlockService = userBlockService;
        _metrics = metrics;
        _logger = logger;
    }

    public async Task<Result<UserResponse?>> GetUserBySubjectAsync(string subjectId, CancellationToken ctoken)
    {
        var result = await _userRepository.GetUserBySubjectAsync(
            subjectId,
            u => UserResponse.Create(u.Identifier, u.NickName, u.Email, null, null, u.Bans.Where(b => b.LiftedAt == null).Select(b => (DateTime?)b.BannedAt).FirstOrDefault()),
            ctoken);

        if (!result.IsSuccess)
            return Result.Fail<UserResponse?>(new Message(404, $"User with subject id {subjectId} not found."));

        return Result.Ok<UserResponse?>(result.Value);
    }

    public async Task<Result<int>> GetUserIdByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        var result = await _userRepository.GetUserIdByIdentifierAsync(identifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail<int>(new Message(404, $"User with identifier {identifier} not found."));

        return Result.Ok(result.Value);
    }

    public async Task<Result<UserResponse?>> GetUserByIdentifierAsync(string identifier, CancellationToken ctoken)
    {
        var result = await _userRepository.GetUserByIdentifierAsync(
            identifier,
            u => UserResponse.Create(u.Identifier, u.NickName, u.Email, null, null),
            ctoken);

        if (!result.IsSuccess)
            return Result.Fail<UserResponse?>(new Message(404, $"User with identifier {identifier} not found."));

        return Result.Ok<UserResponse?>(result.Value);
    }

    public async Task<Result<IReadOnlyCollection<UserFavoritesTrailResponse?>>> GetFavoritesByUserIdentifierAsync(string userIdentifier, CancellationToken ctoken)
    {
        var favorites = await _userRepository.GetFavoritesByUserIdentifierAsync(
            userIdentifier,
            t => UserFavoritesTrailResponse.Create(
                t.Identifier,
                t.Name ?? string.Empty,
                t.TrailLength,
                t.City,
                t.Classification,
                t.Accessibility,
                (decimal?)t.GeoPath!.StartPoint.Coordinate.Y,
                (decimal?)t.GeoPath.StartPoint.Coordinate.X,
                t.Reviews!.Select(r => RatingResponse.Create(r.Identifier, r.Rating)).ToList(),
                t.TrailImages!.Select(ti => TrailImageResponse.Create(_userResponseFactory.PresentableBaseUrl, ti.Identifier, ti.ImageUrl)).Take(1).ToList()
            ), ctoken);

        return Result.Ok<IReadOnlyCollection<UserFavoritesTrailResponse?>>(favorites);
    }

    public async Task<Result<IReadOnlyCollection<UserWishlistTrailResponse?>>> GetWishListByUserIdentifierAsync(string userIdentifier, CancellationToken ctoken)
    {
        var wishList = await _userRepository.GetWishListByUserIdentifierAsync(
            userIdentifier,
            t => UserWishlistTrailResponse.Create(
                 t.Identifier,
                 t.Name ?? string.Empty,
                 t.TrailLength,
                 t.City,
                 t.Classification,
                 t.Accessibility,
                 (decimal?)t.GeoPath!.StartPoint.Coordinate.Y,
                 (decimal?)t.GeoPath.StartPoint.Coordinate.X,
                 t.Reviews!.Select(r => RatingResponse.Create(r.Identifier, r.Rating)).ToList(),
                 t.TrailImages!.Select(ti => TrailImageResponse.Create(_userResponseFactory.PresentableBaseUrl, ti.Identifier, ti.ImageUrl)).Take(1).ToList()
            ), ctoken);

        return Result.Ok<IReadOnlyCollection<UserWishlistTrailResponse?>>(wishList);
    }

    public async Task<Result<IReadOnlyCollection<SearchFriendResultResponse>>> FindUsersByNickNameAsync(string username, string currentUserIdentifier, CancellationToken ctoken)
    {
        var hiddenUserIds = await _userBlockService.GetHiddenUserIdsForReadAsync(currentUserIdentifier, ctoken);

        var users = await _userRepository.FindUsersByNickNameAsync(
            username,
            currentUserIdentifier,
            hiddenUserIds,
            u => SearchFriendResultResponse.Create(u.Identifier, u.NickName),
            ctoken);

        return Result.Ok(users);
    }

    public async Task<Result<UserNameResponse>> CheckForUsername(string username, CancellationToken ctoken)
    {
        return Result.Ok(UserNameResponse.Create(username, await _userRepository.NickNameExistsAsync(username, ctoken)));
    }

    public async Task<Result<UserResponse?>> CreateUserAsync(string email, string nickName, string subjectId, CancellationToken ctoken)
    {
        if (await _userRepository.NickNameExistsAsync(nickName, ctoken))
            return Result.Fail<UserResponse?>(new Message(409, $"Nickname {nickName} is already taken."));

        var existing = await _userRepository.GetUserBySubjectAsync(subjectId, u => u.Identifier, ctoken);

        if (existing.IsSuccess)
            return Result.Fail<UserResponse?>(new Message(409, $"User with identifier {subjectId} already exists."));

        var newUser = new User
        {
            SubjectId = subjectId,
            NickName = nickName,
            Email = email,
            MyFavorites = [],
            MyWishList = []
        };

        var createResult = await _userRepository.CreateUserAsync(newUser, ctoken);

        if (!createResult.IsSuccess)
            return Result.Fail<UserResponse?>(new Message(409, $"Nickname {nickName} is already taken."));

        var userResponse = _userResponseFactory.Create(newUser);
        return Result.Ok<UserResponse?>(userResponse);
    }

    // keep-comment: counted here, so a call that throws is still counted
    private Task<TResult> RecordCollectionChangeAsync<TResult>(string list, string operation, Func<Task<TResult>> change, CancellationToken ctoken)
        where TResult : Result
    {
        return MetricOutcome.RecordAsync(change, outcome => _metrics.RecordCollectionChange(list, operation, outcome), ctoken);
    }

    public Task<Result<UserFavoritesTrailResponse?>> AddTrailToUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return RecordCollectionChangeAsync(
            MetricTags.Values.ListFavorites,
            MetricTags.Values.OperationAdd,
            () => AddToFavoritesCoreAsync(userIdentifier, trailIdentifier, ctoken),
            ctoken);
    }

    private async Task<Result<UserFavoritesTrailResponse?>> AddToFavoritesCoreAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var result = await _userRepository.AddTrailToUserFavoritesListAsync(
            userIdentifier,
            trailIdentifier,
            t => UserFavoritesTrailResponse.Create(
                t.Identifier,
                t.Name ?? string.Empty,
                t.TrailLength,
                t.City,
                t.Classification,
                t.Accessibility,
                (decimal?)t.GeoPath!.StartPoint.Coordinate.Y,
                (decimal?)t.GeoPath.StartPoint.Coordinate.X,
                t.Reviews!.Select(r => RatingResponse.Create(r.Identifier, r.Rating)).ToList(),
                t.TrailImages!.Select(ti => TrailImageResponse.Create(_userResponseFactory.PresentableBaseUrl, ti.Identifier, ti.ImageUrl)).Take(1).ToList()
            ), ctoken);

        if (result.Status == RepositoryResultStatus.NotFound)
            return Result.Fail<UserFavoritesTrailResponse?>(new Message(404, $"Failed to add trail {trailIdentifier} to favorites for user {userIdentifier}."));

        if (result.Status == RepositoryResultStatus.Conflict)
            return Result.Fail<UserFavoritesTrailResponse?>(new Message(409, $"Trail {trailIdentifier} already in favorites for user {userIdentifier}."));

        return Result.Ok(result.Value);
    }

    public Task<Result<UserWishlistTrailResponse?>> AddTrailToUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return RecordCollectionChangeAsync(
            MetricTags.Values.ListWishlist,
            MetricTags.Values.OperationAdd,
            () => AddToWishListCoreAsync(userIdentifier, trailIdentifier, ctoken),
            ctoken);
    }

    private async Task<Result<UserWishlistTrailResponse?>> AddToWishListCoreAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var result = await _userRepository.AddTrailToUserWishListAsync(
            userIdentifier,
            trailIdentifier,
            t => UserWishlistTrailResponse.Create(
                 t.Identifier,
                 t.Name ?? string.Empty,
                 t.TrailLength,
                 t.City,
                 t.Classification,
                 t.Accessibility,
                 (decimal?)t.GeoPath!.StartPoint.Coordinate.Y,
                 (decimal?)t.GeoPath.StartPoint.Coordinate.X,
                 t.Reviews!.Select(r => RatingResponse.Create(r.Identifier, r.Rating)).ToList(),
                 t.TrailImages!.Select(ti => TrailImageResponse.Create(_userResponseFactory.PresentableBaseUrl, ti.Identifier, ti.ImageUrl)).Take(1).ToList()
            ), ctoken);

        if (result.Status == RepositoryResultStatus.NotFound)
            return Result.Fail<UserWishlistTrailResponse?>(new Message(404, $"Failed to add trail {trailIdentifier} to wishlist for user {userIdentifier}."));

        if (result.Status == RepositoryResultStatus.Conflict)
            return Result.Fail<UserWishlistTrailResponse?>(new Message(409, $"Trail {trailIdentifier} already in wishlist for user {userIdentifier}."));

        return Result.Ok(result.Value);
    }

    public Task<Result> RemoveTrailFromUserFavoritesListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return RecordCollectionChangeAsync(
            MetricTags.Values.ListFavorites,
            MetricTags.Values.OperationRemove,
            () => RemoveFromFavoritesCoreAsync(userIdentifier, trailIdentifier, ctoken),
            ctoken);
    }

    private async Task<Result> RemoveFromFavoritesCoreAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var result = await _userRepository.RemoveTrailFromUserFavoritesListAsync(userIdentifier, trailIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"Failed to remove trail {trailIdentifier} from favorites for user {userIdentifier}."));

        return Result.Ok();
    }

    public Task<Result> RemoveTrailFromUserWishListAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        return RecordCollectionChangeAsync(
            MetricTags.Values.ListWishlist,
            MetricTags.Values.OperationRemove,
            () => RemoveFromWishListCoreAsync(userIdentifier, trailIdentifier, ctoken),
            ctoken);
    }

    private async Task<Result> RemoveFromWishListCoreAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken)
    {
        var result = await _userRepository.RemoveTrailFromUserWishListAsync(userIdentifier, trailIdentifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"Failed to remove trail {trailIdentifier} from wishlist for user {userIdentifier}."));

        return Result.Ok();
    }

    public async Task<Result> DeleteUserAsync(string identifier, CancellationToken ctoken)
    {
        var result = await _accountDeletionRepository.DeleteAccountAsync(identifier, ctoken);

        if (!result.IsSuccess)
            return Result.Fail(new Message(404, $"User with identifier {identifier} not found."));

        _logger.LogInformation("UserService: DeleteUserAsync -> deleted user {UserIdentifier}.", identifier);

        foreach (var push in result.Value.Pushes)
            _pushQueue.Enqueue(push);

        await MediaFiles.DeleteAsync(_webDavService, _logger, result.Value.FileUrls, $"Account deletion. UserId: {result.Value.UserId}");
        await _hikeService.CleanUpOrphanedHikesAsync(ctoken);

        return Result.Ok();
    }
}
