// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements;

public interface INewTrailNoticeService
{
    // keep-comment: one push per user, whatever the number of trails; does nothing outside the sending hour
    Task SendAsync(CancellationToken ctoken);
}
