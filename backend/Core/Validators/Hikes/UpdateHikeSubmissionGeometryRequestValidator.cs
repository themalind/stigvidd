// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.HikeSubmission;

namespace Core.Validators.Hikes;

public class UpdateHikeSubmissionGeometryRequestValidator : AbstractValidator<UpdateHikeSubmissionGeometryRequest>
{
    public UpdateHikeSubmissionGeometryRequestValidator()
    {
        RuleFor(x => x.Coordinates).NotEmpty().MaximumLength(CoordinatePathParser.MaxJsonLength);
    }
}
