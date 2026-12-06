// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class TrailProgressConfiguration : IEntityTypeConfiguration<TrailProgress>
{
    public void Configure(EntityTypeBuilder<TrailProgress> builder)
    {
        builder.HasKey(p => new { p.UserId, p.TrailId });

        builder.Property(p => p.CoveragePercent).HasPrecision(5, 2);
        builder.Property(p => p.TrailFingerprint).HasMaxLength(64);
        builder.Property(p => p.Version).IsConcurrencyToken();

        builder.HasOne(p => p.User)
            .WithMany()
            .HasForeignKey(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(p => p.Trail)
            .WithMany()
            .HasForeignKey(p => p.TrailId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
