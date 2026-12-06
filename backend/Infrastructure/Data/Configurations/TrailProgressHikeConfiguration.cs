// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class TrailProgressHikeConfiguration : IEntityTypeConfiguration<TrailProgressHike>
{
    public void Configure(EntityTypeBuilder<TrailProgressHike> builder)
    {
        builder.HasKey(h => new { h.TrailId, h.HikeId });

        builder.HasIndex(h => h.UserId);
        builder.HasIndex(h => h.HikeId);

        builder.HasOne(h => h.Trail)
            .WithMany()
            .HasForeignKey(h => h.TrailId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(h => h.Hike)
            .WithMany()
            .HasForeignKey(h => h.HikeId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(h => h.User)
            .WithMany()
            .HasForeignKey(h => h.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
