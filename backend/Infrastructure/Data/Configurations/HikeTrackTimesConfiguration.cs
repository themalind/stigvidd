// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class HikeTrackTimesConfiguration : IEntityTypeConfiguration<HikeTrackTimes>
{
    public void Configure(EntityTypeBuilder<HikeTrackTimes> builder)
    {
        builder.HasKey(t => t.HikeId);

        builder.HasOne(t => t.Hike)
            .WithOne(h => h.TrackTimes)
            .HasForeignKey<HikeTrackTimes>(t => t.HikeId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
