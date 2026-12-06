// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace UnitTests.ArchitectureTests;

internal static class BackendSource
{
    // keep-comment: the tests run from bin/, so walk up to the folder that holds backend.sln
    public static string Directory()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
        {
            if (File.Exists(Path.Combine(directory.FullName, "backend.sln")))
            {
                return directory.FullName;
            }
        }

        throw new InvalidOperationException("backend.sln was not found above " + AppContext.BaseDirectory);
    }
}
