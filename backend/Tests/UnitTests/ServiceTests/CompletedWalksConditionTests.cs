// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class CompletedWalksConditionTests
{
    private static readonly CompletedWalksCondition Two = new(2);

    [Fact]
    public void Progress_CountsWalksOfOthersOnce_NotOnesOwnATrailNorOneNotCompleted()
    {
        var facts = Published(Walk(1, author: 2), Walk(2, author: null), Walk(3, author: Me), Walk(4, author: 2)).Completed(1, 1, 2, 3, 99);

        Two.Progress(facts).Should().Be(new AchievementProgress(2, 2));
    }

    [Fact]
    public void IsReachable_OnceOthersHavePublishedThatMany()
    {
        Two.IsReachable(Published(Walk(1, author: 2), Walk(2, author: Me))).Should().BeFalse();
        Two.IsReachable(Published(Walk(1, author: 2), Walk(2, author: 2))).Should().BeTrue();
    }
}
