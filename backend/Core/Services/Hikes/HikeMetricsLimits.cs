// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace Core.Services.Hikes;

// keep-comment: bound from HikeMetrics:*; to tune them on a host, add HikeMetrics__* to the api service in docker-compose.yml
public sealed class HikeMetricsLimits
{
    public const string Section = "HikeMetrics";

    // keep-comment: just above the world record pace for running
    public double MaxSpeedKmh { get; set; } = 25;

    // keep-comment: the speed is averaged over this long or this far around each step, whichever is reached first
    public int SpeedWindowSeconds { get; set; } = 120;
    public double SpeedWindowMetres { get; set; } = 1000;

    // keep-comment: a single step this long and over the speed limit is a GPS jump, not ground covered
    public double JumpMetres { get; set; } = 100;

    // keep-comment: well above the highest daily badge (a marathon, 42.2 km), so only farming reaches it
    public decimal DailyCapKm { get; set; } = 100;

    // keep-comment: two hikes overlapping in time by this share of the shorter one (of the longer one on different days) are the same walk recorded twice
    public double DuplicateOverlapShare { get; set; } = 0.5;

    // keep-comment: a bad value stops the API at start instead of falling back silently
    public static OptionsBuilder<HikeMetricsLimits> Register(IServiceCollection services)
    {
        return services.AddOptions<HikeMetricsLimits>()
            .BindConfiguration(Section)
            .Validate(l => l.MaxSpeedKmh > 0, $"{Section}:MaxSpeedKmh must be above 0.")
            .Validate(l => l.SpeedWindowSeconds > 0, $"{Section}:SpeedWindowSeconds must be above 0.")
            .Validate(l => l.SpeedWindowMetres > 0, $"{Section}:SpeedWindowMetres must be above 0.")
            .Validate(l => l.JumpMetres > 0, $"{Section}:JumpMetres must be above 0.")
            .Validate(l => l.DailyCapKm > 0, $"{Section}:DailyCapKm must be above 0.")
            .Validate(l => l.DuplicateOverlapShare is > 0 and <= 1, $"{Section}:DuplicateOverlapShare must be above 0 and at most 1.")
            .ValidateOnStart();
    }
}
