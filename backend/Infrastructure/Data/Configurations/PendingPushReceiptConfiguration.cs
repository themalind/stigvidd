// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class PendingPushReceiptConfiguration : IEntityTypeConfiguration<PendingPushReceipt>
{
    public void Configure(EntityTypeBuilder<PendingPushReceipt> builder)
    {
        builder.HasOne(r => r.UserPushToken)
            .WithMany()
            .HasForeignKey(r => r.UserPushTokenId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.Property(r => r.TicketId)
            .HasMaxLength(100);

        builder.HasIndex(r => r.SentAt);
    }
}
