// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using Infrastructure.Data.Entities;
using WebDataContracts.RequestModels.Achievement;

namespace Core.Validators.Achievements;

public class MarkAchievementsSeenRequestValidator : AbstractValidator<MarkAchievementsSeenRequest>
{
    // keep-comment: well above the catalog, so one call can always mark everything a user has
    private const int MaxKeys = 1000;

    public MarkAchievementsSeenRequestValidator()
    {
        RuleFor(x => x.Keys).Cascade(CascadeMode.Stop).NotEmpty().Must(keys => keys.Count <= MaxKeys);
        RuleForEach(x => x.Keys).NotEmpty().MaximumLength(UserAchievement.MaxKeyLength);
    }
}
