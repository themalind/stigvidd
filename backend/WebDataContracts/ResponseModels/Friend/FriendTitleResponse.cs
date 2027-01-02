// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Friend;

public class FriendTitleResponse
{
    public required string TitleKey { get; set; }

    // keep-comment: the area in a title for a whole area; null for the others
    public required string? AreaName { get; set; }
}
