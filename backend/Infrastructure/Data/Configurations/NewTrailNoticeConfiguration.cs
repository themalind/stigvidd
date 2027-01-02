// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class NewTrailNoticeConfiguration : IEntityTypeConfiguration<NewTrailNotice>
{
    public void Configure(EntityTypeBuilder<NewTrailNotice> builder)
    {
        builder.HasKey(n => new { n.UserId, n.TrailId });

        builder.HasIndex(n => n.TrailId);

        builder.HasOne(n => n.User)
            .WithMany()
            .HasForeignKey(n => n.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(n => n.Trail)
            .WithMany()
            .HasForeignKey(n => n.TrailId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
