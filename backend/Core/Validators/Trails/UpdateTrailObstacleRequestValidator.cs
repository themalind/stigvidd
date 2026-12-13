// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.TrailObstacle;

namespace Core.Validators.Trails;

// keep-comment: an empty description is allowed here; the service refuses one when no image is left
public class UpdateTrailObstacleRequestValidator : AbstractValidator<UpdateTrailObstacleRequest>
{
    public UpdateTrailObstacleRequestValidator()
    {
        RuleFor(request => request.Description)
            .Must(TrailObstacleLimits.FitsDescription)
            .WithMessage(TrailObstacleLimits.DescriptionMessage)
            .When(request => !string.IsNullOrWhiteSpace(request.Description));
        RuleFor(request => request.IssueType)
            .NotEmpty()
            .WithMessage("IssueType can not be empty");
        RuleForEach(request => request.RemovedImageIdentifiers)
            .NotEmpty();
    }
}
