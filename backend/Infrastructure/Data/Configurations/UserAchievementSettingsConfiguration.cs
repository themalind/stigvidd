// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Infrastructure.Data.Configurations;

public class UserAchievementSettingsConfiguration : IEntityTypeConfiguration<UserAchievementSettings>
{
    public void Configure(EntityTypeBuilder<UserAchievementSettings> builder)
    {
        builder.HasKey(s => s.UserId);

        builder.Property(s => s.SelectedTitleKey).HasMaxLength(UserAchievement.MaxKeyLength);

        builder.HasOne(s => s.User)
            .WithOne()
            .HasForeignKey<UserAchievementSettings>(s => s.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
