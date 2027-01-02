// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class WalkedByOthersConditionTests
{
    [Fact]
    public void Progress_AddsUpTheWalkersOfOnesOwnWalks()
    {
        var facts = Published(
            Walk(1, author: Me, walkedByOthers: 4), Walk(2, author: Me, walkedByOthers: 3), Walk(3, author: 2, walkedByOthers: 9));

        new WalkedByOthersCondition(10).Progress(facts).Should().Be(new AchievementProgress(7, 10));
    }
}
