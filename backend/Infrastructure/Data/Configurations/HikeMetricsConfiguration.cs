// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class HikeMetricsConfiguration : IEntityTypeConfiguration<HikeMetrics>
{
    public void Configure(EntityTypeBuilder<HikeMetrics> builder)
    {
        builder.HasKey(m => m.HikeId);

        builder.HasOne(m => m.Hike)
            .WithOne(h => h.Metrics)
            .HasForeignKey<HikeMetrics>(m => m.HikeId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Property(m => m.CountedKm)
            .HasPrecision(10, 3);

        builder.Property(m => m.PathFingerprint)
            .HasMaxLength(64);

        builder.HasIndex(m => m.PathFingerprint);
        builder.HasIndex(m => m.LocalDate);
    }
}
