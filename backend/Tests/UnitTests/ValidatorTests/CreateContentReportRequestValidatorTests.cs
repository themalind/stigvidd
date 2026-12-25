// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Validators.Reporting;
using WebDataContracts.RequestModels.ContentReport;

namespace UnitTests.ValidatorTests;

public class CreateContentReportRequestValidatorTests
{
    [Theory]
    [InlineData("Review", "Spam", true)]
    [InlineData("EventImage", "Other", true)]
    [InlineData("Unknown", "Spam", false)]
    [InlineData("99", "Spam", false)]
    [InlineData("Review", "99", false)]
    [InlineData("Review", "Nonsense", false)]
    public void Validate_AcceptsOnlyTheNamesOfKnownTypesAndReasons(string contentType, string reason, bool expected)
    {
        // Arrange
        var request = new CreateContentReportRequest
        {
            ContentType = contentType,
            ContentIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c",
            Reason = reason,
        };

        // Act
        var result = new CreateContentReportRequestValidator().Validate(request);

        // Assert
        result.IsValid.Should().Be(expected);
    }
}
