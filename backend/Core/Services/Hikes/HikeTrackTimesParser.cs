// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts;

namespace Core.Services.Hikes;

// keep-comment: returns null for anything it cannot trust, so a hike with bad times is saved as one without times
public static class HikeTrackTimesParser
{
    private const int MaxUtcOffsetMinutes = 14 * 60;

    // keep-comment: a day short of the last DateTime, so the walker's own clock (up to UTC+14) still fits
    private static readonly double MaxEpochMilliseconds = (DateTime.MaxValue.AddDays(-1) - DateTime.UnixEpoch).TotalMilliseconds;

    public static HikeTrackTimes? Parse(IReadOnlyList<RecordedCoordinate> points, int? utcOffsetMinutes)
    {
        if (points.Count == 0)
        {
            return null;
        }

        var offsets = new List<int>(points.Count);
        var segmentStarts = new List<int>();
        double firstTime = 0;
        double previousTime = 0;
        double previousSegment = 0;

        for (var i = 0; i < points.Count; i++)
        {
            if (points[i].Time is not double time || points[i].Segment is not double segment)
            {
                return null;
            }

            if (!IsWholeNumber(time) || time < 0 || time > MaxEpochMilliseconds || !IsWholeNumber(segment) || segment < 0)
            {
                return null;
            }

            if (i == 0)
            {
                firstTime = time;
                segmentStarts.Add(0);
            }
            else
            {
                if (time < previousTime || segment < previousSegment)
                {
                    return null;
                }

                if (segment > previousSegment)
                {
                    segmentStarts.Add(i);
                }
            }

            var offsetSeconds = Math.Round((time - firstTime) / 1000, MidpointRounding.AwayFromZero);
            if (offsetSeconds > int.MaxValue)
            {
                return null;
            }

            offsets.Add((int)offsetSeconds);
            previousTime = time;
            previousSegment = segment;
        }

        return new HikeTrackTimes
        {
            StartedAt = DateTimeOffset.FromUnixTimeMilliseconds((long)firstTime).UtcDateTime,
            UtcOffsetMinutes = IsValidUtcOffset(utcOffsetMinutes) ? utcOffsetMinutes : null,
            PointOffsetsSeconds = offsets,
            SegmentStarts = segmentStarts,
        };
    }

    private static bool IsWholeNumber(double value)
    {
        return double.IsFinite(value) && Math.Floor(value) == value;
    }

    private static bool IsValidUtcOffset(int? minutes)
    {
        return minutes is >= -MaxUtcOffsetMinutes and <= MaxUtcOffsetMinutes;
    }
}
