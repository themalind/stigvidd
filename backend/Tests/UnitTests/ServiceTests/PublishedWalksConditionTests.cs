// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class PublishedWalksConditionTests
{
    [Fact]
    public void Progress_CountsOnesOwnWalks()
    {
        var facts = Published(Walk(1, author: Me), Walk(2, author: Me), Walk(3, author: 2), Walk(4, author: null));

        new PublishedWalksCondition(3).Progress(facts).Should().Be(new AchievementProgress(2, 3));
    }
}
