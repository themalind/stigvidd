// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Repositories.HikeShares;

public static class HikeShareQueries
{
    public static Expression<Func<HikeShare, bool>> NotFromHiddenUser(int[] hiddenUserIds)
    {
        return hs => hs.SharedById == null || !hiddenUserIds.Contains(hs.SharedById.Value);
    }
}
