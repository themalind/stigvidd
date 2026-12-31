// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Hikes;

public static class HikeStart
{
    // keep-comment: a hike cannot start after it was saved, so one that does comes from a phone whose clock is ahead, by as much as
    // keep-comment: its end is; an end after the save on its own can be one bad point, so the start then stays
    public static DateTime ByServerClock(DateTime startedAt, DateTime endedAt, DateTime savedAt)
    {
        return startedAt > savedAt ? startedAt - (endedAt - savedAt) : startedAt;
    }
}
