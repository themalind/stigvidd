// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class LocalWalksConditionTests
{
    // keep-comment: about 4.4 km north
    private const double FourKm = 0.04;

    private static readonly LocalWalksCondition ThreeWithin5Km = new(3, 5000);

    private static decimal Near(params double[] latitudes)
    {
        return ThreeWithin5Km.Progress(Published([.. latitudes.Select((latitude, i) => Walk(i, author: Me, latitude))])).Current;
    }

    [Fact]
    public void Progress_IsTheLargestGroup_ThatAllStartNearEachOther()
    {
        Near(57.7, 57.7 + (FourKm / 2), 57.7 + FourKm).Should().Be(3);
    }

    [Fact]
    public void Progress_DoesNotCountAChain_WhoseEndsAreFarApart()
    {
        Near(57.7, 57.7 + FourKm, 57.7 + (2 * FourKm)).Should().Be(2);
    }

    [Fact]
    public void Progress_FindsTheGroup_ThatTheFirstWalkIsNotIn()
    {
        Near(56.0, 57.7, 57.701, 57.702).Should().Be(3);
    }

    [Fact]
    public void Progress_StopsAtTheTarget_AndStartsAtNone()
    {
        Near(57.7, 57.7, 57.7, 57.7).Should().Be(3);
        Near().Should().Be(0);
    }

    [Fact]
    public void Progress_DoesNotCountTheWalksOfOthers()
    {
        ThreeWithin5Km.Progress(Published(Walk(1, author: Me), Walk(2, author: 2), Walk(3, author: 2))).Current.Should().Be(1);
    }
}
