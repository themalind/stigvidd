// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Core.Services.Achievements;

// keep-comment: bound from TrailProgress:*; to tune them on a host, add TrailProgress__* to the api service in docker-compose.yml
public sealed class TrailProgressLimits
{
    public const string Section = "TrailProgress";

    // keep-comment: measured on real hikes: GPS on a forest trail stays within this, a parallel path 30 m off does not
    public double ToleranceMetres { get; set; } = 25;

    // keep-comment: enough to allow a short cut or a GPS gap, too much to skip a real part of the trail
    public decimal CompletePercent { get; set; } = 90;

    // keep-comment: how far in one stretch a hike follows a trail it was not started on for it to count there; a crossing is about 50 m
    public double SharedStretchMetres { get; set; } = 200;

    // keep-comment: the walked parts are stored simplified to this, far below the tolerance
    public double SimplifyMetres { get; set; } = 2;

    // keep-comment: a bad value stops the API at start instead of falling back silently
    public static OptionsBuilder<TrailProgressLimits> Register(IServiceCollection services)
    {
        return services.AddOptions<TrailProgressLimits>()
            .BindConfiguration(Section)
            .Validate(l => l.ToleranceMetres > 0, $"{Section}:ToleranceMetres must be above 0.")
            .Validate(l => l.CompletePercent is > 0 and <= 100, $"{Section}:CompletePercent must be above 0 and at most 100.")
            .Validate(l => l.SharedStretchMetres > 0, $"{Section}:SharedStretchMetres must be above 0.")
            .Validate(l => l.SimplifyMetres >= 0 && l.SimplifyMetres < l.ToleranceMetres, $"{Section}:SimplifyMetres must be at least 0 and below ToleranceMetres.")
            .ValidateOnStart();
    }
}
