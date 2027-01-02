// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Interfaces.Services.Achievements;

public interface ITrailProgressService
{
    // keep-comment: adds a saved hike to the user's lap of the trail it was started on, and of every other trail it or a walk of a shared hike followed; a no-op for a plain recording or with achievements off
    Task<Result> RecordAsync(HikeSaved saved, CancellationToken ctoken);

    // keep-comment: the current lap; empty while achievements are off
    Task<Result<TrailProgressResponse>> GetAsync(string userIdentifier, string trailIdentifier, CancellationToken ctoken);
}
