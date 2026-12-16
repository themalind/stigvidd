// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Core.Services.Media;

public static class MediaFiles
{
    // keep-comment: the upload service strips EXIF/GPS; each path is added as it lands so the caller can roll back a partial upload
    public static Task<bool> UploadAsync(
        IMediaUploadService mediaUploadService,
        IEnumerable<IFormFile>? images,
        string subDirectory,
        List<string> uploadedUrls)
    {
        return UploadAsync(
            mediaUploadService, images, subDirectory, ImageProcessingOptions.StripMetadataOnly, media => uploadedUrls.Add(media.Path));
    }

    public static async Task<bool> UploadAsync(
        IMediaUploadService mediaUploadService,
        IEnumerable<IFormFile>? images,
        string subDirectory,
        ImageProcessingOptions options,
        Action<UploadedMedia> onUploaded)
    {
        if (images == null)
            return true;

        foreach (var image in images)
        {
            await using var stream = image.OpenReadStream();
            var result = await mediaUploadService.ProcessAndUploadAsync(stream, subDirectory, options);

            if (result.IsFailure || result.Value == null)
                return false;

            onUploaded(result.Value);
        }

        return true;
    }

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
