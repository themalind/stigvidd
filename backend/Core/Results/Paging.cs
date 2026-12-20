// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.RequestModels.Media;

namespace Core.Results;

public static class Paging
{
    public const int MaxPage = MediaLibraryQuery.MaxPage;

    // keep-comment: page 0 or a huge page would give Skip a negative offset
    public static int ClampPage(int page)
    {
        return Math.Clamp(page, 1, MaxPage);
    }

    public static int ClampPageSize(int pageSize, int defaultSize, int maxSize)
    {
        return pageSize <= 0 ? defaultSize : Math.Min(pageSize, maxSize);
    }
}
