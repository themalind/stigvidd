// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using FluentValidation;
using WebDataContracts.RequestModels.TrailObstacle;

namespace Core.Validators.Trails;

public class CreateTrailObstacleRequestValidator : AbstractValidator<CreateTrailObstacleRequest>
{
    public CreateTrailObstacleRequestValidator()
    {
        // keep-comment: an empty description is allowed here; the service refuses one without images
        RuleFor(request => request.Description)
            .Must(TrailObstacleLimits.FitsDescription)
            .WithMessage(TrailObstacleLimits.DescriptionMessage)
            .When(request => !string.IsNullOrWhiteSpace(request.Description));
        RuleFor(request => request.IssueType)
            .NotEmpty()
            .WithMessage("IssueType can not be empty");
        RuleFor(request => request.TrailIdentifier)
            .NotEmpty().WithMessage("TrailIdentifier is required.")
            .Length(36).WithMessage("TrailIdentifier must be 36 characters long.");
        RuleFor(request => request.IncidentLongitude)
            .InclusiveBetween(-180, 180).WithMessage("Longitude must be between -180 and 180.")
            .When(request => request.IncidentLongitude.HasValue);
        RuleFor(request => request.IncidentLatitude)
            .InclusiveBetween(-90, 90).WithMessage("Latitude must be between -90 and 90.")
            .When(request => request.IncidentLatitude.HasValue);
        RuleFor(request => request.IncidentLatitude)
            .Must((request, _) => request.IncidentLatitude.HasValue == request.IncidentLongitude.HasValue)
            .WithMessage("IncidentLatitude and IncidentLongitude must be supplied together.");
    }
}
