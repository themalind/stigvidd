// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

public class ContentReportImage : BaseEntity
{
    public required string ImageUrl { get; set; }
    public int ContentReportId { get; set; }

    public ContentReport? ContentReport { get; set; }
}
