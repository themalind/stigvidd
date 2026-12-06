// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Services.Hikes;

// keep-comment: which steps of a hike count as walked or run; only time differences are used, so a wrong phone clock does no harm
public static class WalkedDistance
{
    public static double Metres(IReadOnlyList<double> steps, HikeTrackTimes times, HikeMetricsLimits limits)
    {
        var counted = CountedSteps(steps, times, limits);
        var total = 0.0;

        for (var i = 0; i < steps.Count; i++)
        {
            if (counted[i])
            {
                total += steps[i];
            }
        }

        return total;
    }

    // keep-comment: element i says whether the step from point i to point i + 1 counts as walked or run
    public static bool[] CountedSteps(LineString path, HikeTrackTimes? times, HikeMetricsLimits limits)
    {
        var steps = PathMetrics.StepMetres(path);

        // keep-comment: without times the speed is unknown, so only a step too long to be a GPS step is left out
        if (times is null)
        {
            return [.. steps.Select(metres => metres <= limits.JumpMetres)];
        }

        return CountedSteps(steps, times, limits);
    }

    private static bool[] CountedSteps(IReadOnlyList<double> steps, HikeTrackTimes times, HikeMetricsLimits limits)
    {
        var maxMetresPerSecond = limits.MaxSpeedKmh / 3.6;
        var offsets = times.PointOffsetsSeconds;
        var segmentStarts = times.SegmentStarts.ToHashSet();
        var counted = new bool[steps.Count];
        var segment = new List<Step>();

        for (var i = 0; i < steps.Count; i++)
        {
            // keep-comment: the step into a segment start crosses a pause, so it is never ground covered
            if (segmentStarts.Contains(i + 1))
            {
                MarkCounted(segment, counted, limits, maxMetresPerSecond);
                segment.Clear();
                continue;
            }

            var step = new Step(i, steps[i], offsets[i + 1] - offsets[i]);
            if (!IsJump(step, limits, maxMetresPerSecond))
            {
                segment.Add(step);
            }
        }

        MarkCounted(segment, counted, limits, maxMetresPerSecond);
        return counted;
    }

    private static bool IsJump(Step step, HikeMetricsLimits limits, double maxMetresPerSecond)
    {
        return step.Metres > limits.JumpMetres
            && (step.Seconds <= 0 || step.Metres / step.Seconds > maxMetresPerSecond);
    }

    private static void MarkCounted(List<Step> segment, bool[] counted, HikeMetricsLimits limits, double maxMetresPerSecond)
    {
        for (var i = 0; i < segment.Count; i++)
        {
            if (!IsTooFast(segment, i, limits, maxMetresPerSecond))
            {
                counted[segment[i].Index] = true;
            }
        }
    }

    // keep-comment: widens a window around the step, always on the side with less time in it, until it is long enough
    private static bool IsTooFast(List<Step> segment, int index, HikeMetricsLimits limits, double maxMetresPerSecond)
    {
        var first = index;
        var last = index;
        var metres = segment[index].Metres;
        var secondsBefore = 0;
        var secondsAfter = 0;

        while (segment[index].Seconds + secondsBefore + secondsAfter < limits.SpeedWindowSeconds
            && metres < limits.SpeedWindowMetres
            && (first > 0 || last < segment.Count - 1))
        {
            var widenBefore = first > 0 && (last == segment.Count - 1 || secondsBefore <= secondsAfter);
            if (widenBefore)
            {
                first--;
                metres += segment[first].Metres;
                secondsBefore += segment[first].Seconds;
            }
            else
            {
                last++;
                metres += segment[last].Metres;
                secondsAfter += segment[last].Seconds;
            }
        }

        var seconds = segment[index].Seconds + secondsBefore + secondsAfter;
        return seconds > 0 && metres / seconds > maxMetresPerSecond;
    }

    private readonly record struct Step(int Index, double Metres, int Seconds);
}
