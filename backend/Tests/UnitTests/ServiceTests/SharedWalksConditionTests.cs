// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class SharedWalksConditionTests
{
    [Fact]
    public void Progress_CountsCompletedHikes_AlsoOnesNoLongerShared()
    {
        var facts = Published() with
        {
            SharedWalks = [new SharedWalkFact(1, "a", "A", 2m), new SharedWalkFact(2, "b", "B", 2m)],
            CompletedSharedHikeIds = new HashSet<int> { 1, 8, 9 },
        };

        new SharedWalksCondition(10).Progress(facts).Should().Be(new AchievementProgress(3, 10));
    }
}
