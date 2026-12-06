// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class CompletedTrailConfiguration : IEntityTypeConfiguration<CompletedTrail>
{
    public void Configure(EntityTypeBuilder<CompletedTrail> builder)
    {
        builder.HasKey(c => c.Id);

        builder.Property(c => c.Coverage).HasPrecision(5, 2);
        builder.Property(c => c.TrailLengthKm).HasPrecision(10, 3);

        builder.HasIndex(c => new { c.UserId, c.TrailId });
        builder.HasIndex(c => c.HikeId);

        builder.HasOne(c => c.User)
            .WithMany()
            .HasForeignKey(c => c.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(c => c.Trail)
            .WithMany()
            .HasForeignKey(c => c.TrailId)
            .OnDelete(DeleteBehavior.SetNull);

        builder.HasOne(c => c.Hike)
            .WithMany()
            .HasForeignKey(c => c.HikeId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
