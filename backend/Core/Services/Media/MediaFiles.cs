// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Runtime.CompilerServices;
using Microsoft.Extensions.Logging;

namespace Core.Services.Media;

public static class MediaFiles
{
    // keep-comment: best effort; a leftover file is only findable through this log line, so the caller passes a traceable context
    public static async Task DeleteAsync(
        IWebDavService webDavService,
        ILogger logger,
        IEnumerable<string> urls,
        string context,
        [CallerMemberName] string operation = "")
    {
        foreach (var url in urls)
        {
            try
            {
                var result = await webDavService.DeleteFileAsync(url);

                if (result.IsFailure)
                    logger.LogError("{Operation}: WebDAV refused to delete image {Url}. {Context}", operation, url, context);
            }
            catch (Exception ex)
            {
                logger.LogWarning(ex, "{Operation}: Failed to delete image {Url}. {Context}", operation, url, context);
            }
        }
    }
}
