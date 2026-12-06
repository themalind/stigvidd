// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.User;

namespace Core.Validators.Account;

public class FindUserRequestValidator : AbstractValidator<FindUserRequest>
{
    // keep-comment: the longest e-mail address there can be
    private const int MaxQueryLength = 254;

    public FindUserRequestValidator()
    {
        RuleFor(x => x.Query).NotEmpty().MaximumLength(MaxQueryLength);
    }
}
