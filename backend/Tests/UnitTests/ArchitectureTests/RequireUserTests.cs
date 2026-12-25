// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Reflection;
using System.Runtime.CompilerServices;
using AwesomeAssertions;
using Microsoft.AspNetCore.Mvc;
using StigviddAPI.Authorization;
using StigviddAPI.Controllers;

namespace UnitTests.ArchitectureTests;

public class RequireUserTests
{
    private static readonly MethodInfo[] ReadersOfTheUser =
    [
        .. typeof(StigViddController).Assembly.GetTypes()
            .Where(t => t.IsAssignableTo(typeof(ControllerBase)))
            .SelectMany(t => t.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly))
            .Where(ReadsTheIdentifier),
    ];

    [Fact]
    public void ActionsThatReadTheCurrentUser_ShouldRequireOne()
    {
        ReadersOfTheUser
            .Where(m => m.GetCustomAttribute<RequireUserAttribute>() is null
                && m.DeclaringType?.GetCustomAttribute<RequireUserAttribute>() is null)
            .Select(m => $"{m.DeclaringType?.Name}.{m.Name}")
            .Should().BeEmpty("ICurrentUser.Identifier throws without [RequireUser]");
    }

    [Fact]
    public void TheScan_ShouldFindTheActions()
    {
        ReadersOfTheUser.Should().Contain(m => m.Name == nameof(ReviewsController.CreateReview));
    }

    // Searches the compiled code for a call to the property; an async method's code is in its state machine.
    private static bool ReadsTheIdentifier(MethodInfo method)
    {
        var getter = typeof(ICurrentUser).GetProperty(nameof(ICurrentUser.Identifier))?.GetMethod;
        getter.Should().NotBeNull();

        var stateMachine = method.GetCustomAttribute<AsyncStateMachineAttribute>()?.StateMachineType;
        var body = (stateMachine?.GetMethod("MoveNext", BindingFlags.Instance | BindingFlags.NonPublic) ?? method).GetMethodBody();

        return body?.GetILAsByteArray().AsSpan().IndexOf(BitConverter.GetBytes(getter.MetadataToken)) >= 0;
    }
}
