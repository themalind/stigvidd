// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class SharedWalkConfiguration : IEntityTypeConfiguration<SharedWalk>
{
    public void Configure(EntityTypeBuilder<SharedWalk> builder)
    {
        // keep-comment: a retried event never adds the same walk twice
        builder.HasIndex(w => w.WalkedHikeId).IsUnique();
        builder.HasIndex(w => new { w.UserId, w.SharedHikeId });

        builder.HasOne(w => w.User)
            .WithMany()
            .HasForeignKey(w => w.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(w => w.WalkedHike)
            .WithMany()
            .HasForeignKey(w => w.WalkedHikeId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}
