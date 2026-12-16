// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Repositories.Push;

public interface IUserPushTokenRepository
{
    Task UpsertAsync(int userId, string expoToken, string platform, CancellationToken ctoken);
    Task<IReadOnlyCollection<UserPushToken>> GetTokensForUsersAsync(IReadOnlyCollection<int> userIds, CancellationToken ctoken);
    Task<UserPushToken?> GetByTokenAndUserAsync(string expoToken, int userId, CancellationToken ctoken);
    Task DeleteByTokenAsync(string expoToken, CancellationToken ctoken);
}
