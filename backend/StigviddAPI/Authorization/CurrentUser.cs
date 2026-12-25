// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace StigviddAPI.Authorization;

public class CurrentUser : ICurrentUser
{
    private readonly IHttpContextAccessor _httpContextAccessor;
    private readonly IUserLookupService _userLookup;
    private readonly ILogger<CurrentUser> _logger;
    private string? _identifier;
    private bool _lookedUp;

    public CurrentUser(IHttpContextAccessor httpContextAccessor, IUserLookupService userLookup, ILogger<CurrentUser> logger)
    {
        _httpContextAccessor = httpContextAccessor;
        _userLookup = userLookup;
        _logger = logger;
    }

    public string Identifier =>
        _identifier ?? throw new InvalidOperationException("No user is known here. Add [RequireUser] to the action.");

    public async Task<string?> FindIdentifierAsync(CancellationToken ctoken)
    {
        if (!_lookedUp)
        {
            _identifier = await LookUpAsync(ctoken);
            _lookedUp = true;
        }

        return _identifier;
    }

    private async Task<string?> LookUpAsync(CancellationToken ctoken)
    {
        var httpContext = _httpContextAccessor.HttpContext;
        var subjectId = httpContext is null ? null : RequestLoggingMiddleware.SubjectId(httpContext.User);

        // Anonymous callers are routine on endpoints that only optionally identify the user.
        if (string.IsNullOrEmpty(subjectId))
            return null;

        var result = await _userLookup.GetIdentifierBySubjectAsync(subjectId, ctoken);

        if (result.Success)
            return result.Value;

        _logger.LogInformation("CurrentUser: no user found for subject {SubjectId}.", subjectId);
        return null;
    }
}
