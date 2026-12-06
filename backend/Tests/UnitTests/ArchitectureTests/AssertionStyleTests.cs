// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Text.RegularExpressions;
using AwesomeAssertions;

namespace UnitTests.ArchitectureTests;

public partial class AssertionStyleTests
{
    // keep-comment: in a?.B.Should() a null a skips the whole assertion, so the test passes without checking anything
    [GeneratedRegex(@"\?\.\w+(\.\w+)*\.Should\(\)")]
    private static partial Regex SkippableAssertion();

    [Fact]
    public void Tests_ShouldNeverPutAnAssertionBehindANullConditional()
    {
        var testsDirectory = Path.Combine(BackendSource.Directory(), "Tests");
        var separator = Path.DirectorySeparatorChar;

        var offenders = System.IO.Directory.EnumerateFiles(testsDirectory, "*.cs", SearchOption.AllDirectories)
            .Where(file => !file.Contains($"{separator}bin{separator}", StringComparison.Ordinal)
                && !file.Contains($"{separator}obj{separator}", StringComparison.Ordinal))
            .SelectMany(file => File.ReadLines(file)
                .Select((line, index) => (line, number: index + 1))
                .Where(entry => !entry.line.TrimStart().StartsWith("//", StringComparison.Ordinal) && SkippableAssertion().IsMatch(entry.line))
                .Select(entry => $"{Path.GetRelativePath(testsDirectory, file)}:{entry.number}"))
            .ToList();

        string.Join(", ", offenders).Should().BeEmpty(
            "write x.Should().NotBeNull(); and then use x, or put the chain in parentheses: (a?.B).Should()");
    }
}
