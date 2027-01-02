// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements;

public interface INewTrailNoticeRepository
{
    // keep-comment: published trails not completed, in areas whose badge the user has, that they have not been told about; only users with achievements on,
    // keep-comment: and none who has been told about any trail after quietSince
    Task<IReadOnlyList<NewAreaTrail>> GetUntoldAsync(DateTime quietSince, CancellationToken ctoken);

    // keep-comment: false, with nothing saved, when achievements are off
    Task<bool> AddAsync(int userId, IReadOnlyCollection<int> trailIds, DateTime sentAt, CancellationToken ctoken);
}
