// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.PushToken;

namespace Core.Validators.Push;

public class RegisterPushTokenRequestValidator : AbstractValidator<RegisterPushTokenRequest>
{
    public RegisterPushTokenRequestValidator()
    {
        RuleFor(x => x.ExpoToken)
            .NotEmpty()
                .WithMessage("Expo token is required.")
            .MaximumLength(255).WithMessage("Expo token must not exceed 255 characters.");
        RuleFor(x => x.Platform).Cascade(CascadeMode.Stop)
            .NotEmpty()
                .WithMessage("Platform is required.")
            .Must(p => p.Equals("ios", StringComparison.OrdinalIgnoreCase) || p.Equals("android", StringComparison.OrdinalIgnoreCase))
            .WithMessage("Platform must be either 'ios' or 'android'.");
    }
}
