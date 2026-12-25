// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Account;

public interface IUserLookupService
{
    Task<Result<string>> GetIdentifierBySubjectAsync(string subjectId, CancellationToken ctoken);
    Task<Result<bool>> IsBannedAsync(string subjectId, CancellationToken ctoken);
}
