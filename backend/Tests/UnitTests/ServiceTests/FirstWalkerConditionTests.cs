// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.WalkFacts;

namespace UnitTests.ServiceTests;

public class FirstWalkerConditionTests
{
    [Theory]
    [InlineData(2, Me, true)]
    [InlineData(2, 3, false)]
    [InlineData(2, null, false)]
    public void Progress_IsReached_ByTheFirstWalkerOfSomeoneElsesWalk(int author, int? firstWalker, bool reached)
    {
        new FirstWalkerCondition().Progress(Published(Walk(1, author, firstWalker: firstWalker))).Reached.Should().Be(reached);
    }
}
