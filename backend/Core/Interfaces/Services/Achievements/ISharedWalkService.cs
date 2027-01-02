// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Interfaces.Services.Achievements;

public interface ISharedWalkService
{
    // keep-comment: adds a saved hike to the user's lap of the shared hike it was started on; a no-op without one or with achievements off
    Task RecordAsync(HikeSaved saved, CancellationToken ctoken);

    // keep-comment: the current lap; empty while achievements are off
    Task<Result<TrailProgressResponse>> GetAsync(string userIdentifier, string hikeIdentifier, CancellationToken ctoken);
}
