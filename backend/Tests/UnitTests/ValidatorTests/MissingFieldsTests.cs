// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Validators.Hikes;
using FluentValidation;
using System.Runtime.CompilerServices;

namespace UnitTests.ValidatorTests;

public class MissingFieldsTests
{
    public static TheoryData<Type> Validators()
    {
        return [.. typeof(CreateHikeRequestValidator).Assembly.GetTypes()
            .Where(type => type.IsClass && !type.IsAbstract && !type.IsGenericTypeDefinition && typeof(IValidator).IsAssignableFrom(type))];
    }

    // keep-comment: a client can send null for any field; a rule that throws on it answers 500 instead of 400
    [Theory]
    [MemberData(nameof(Validators))]
    public void Validate_WithEveryFieldNull_DoesNotThrow(Type validatorType)
    {
        // Arrange
        var validator = Activator.CreateInstance(validatorType).Should().BeAssignableTo<IValidator>().Subject;
        var requestType = validatorType.GetInterfaces()
            .Single(i => i.IsGenericType && i.GetGenericTypeDefinition() == typeof(IValidator<>))
            .GetGenericArguments()[0];
        var request = RuntimeHelpers.GetUninitializedObject(requestType);

        // Act
        var validate = () => validator.Validate(new ValidationContext<object>(request));

        // Assert
        validate.Should().NotThrow();
    }
}
