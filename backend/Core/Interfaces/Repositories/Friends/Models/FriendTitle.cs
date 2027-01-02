// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Friends.Models;

// keep-comment: AreaName is set for the title of a whole area, whose name the title carries
public sealed record FriendTitle(string TitleKey, string? AreaName);
