// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class WalkAuthorsConditionTests
{
    private static readonly WalkAuthorsCondition Two = new(2);

    [Fact]
    public void Progress_CountsEachAuthorOnce_AndNotADeletedAccount()
    {
        var facts = Published(Walk(1, author: 2), Walk(2, author: 2), Walk(3, author: null), Walk(4, author: 3));

        Two.Progress(facts.Completed(1, 2, 3)).Should().Be(new AchievementProgress(1, 2));
        Two.Progress(facts.Completed(1, 2, 3, 4)).Reached.Should().BeTrue();
    }

    [Fact]
    public void IsReachable_OnceThatManyOthersHavePublished()
    {
        Two.IsReachable(Published(Walk(1, author: 2), Walk(2, author: Me))).Should().BeFalse();
        Two.IsReachable(Published(Walk(1, author: 2), Walk(2, author: 3))).Should().BeTrue();
    }
}
