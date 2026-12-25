// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.Account;

namespace Core.Validators.Account;

public class RegisterRequestValidator : AbstractValidator<RegisterRequest>
{
    public RegisterRequestValidator()
    {
        RuleFor(request => request.Email)
            .NotEmpty().WithMessage("Email is required.")
            .EmailAddress().WithMessage("Invalid email format.");
        RuleFor(request => request.NickName)
            .NotEmpty().WithMessage("NickName is required.")
            .MinimumLength(2).WithMessage("NickName must be at least 2 characters.")
            .MaximumLength(20).WithMessage("NickName cannot exceed 20 characters.")
            .Matches(@"^[a-zA-Z0-9åäöÅÄÖ_-]+\z").WithMessage("NickName may only contain letters, digits, _ and -.");
    }
}
