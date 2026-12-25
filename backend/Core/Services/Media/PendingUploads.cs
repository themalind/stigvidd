// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Collections.Concurrent;
using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Core.Services.Media;

// Files uploaded for rows that are not saved yet. Disposing deletes them, unless Keep was called after the save.
public sealed class PendingUploads : IAsyncDisposable
{
    private readonly IMediaUploadService _mediaUploadService;
    private readonly IWebDavService _webDavService;
    private readonly ILogger _logger;
    private readonly string _context;
    private readonly string _operation;
    private readonly ConcurrentQueue<string> _paths = new();
    private bool _kept;

    public PendingUploads(
        IMediaUploadService mediaUploadService,
        IWebDavService webDavService,
        ILogger logger,
        string context,
        [CallerMemberName] string operation = "")
    {
        _mediaUploadService = mediaUploadService;
        _webDavService = webDavService;
        _logger = logger;
        _context = context;
        _operation = operation;
    }

    // Returns null when an upload is refused. Without options only the metadata (EXIF/GPS) is stripped.
    public async Task<IReadOnlyList<UploadedMedia>?> AddAsync(
        IEnumerable<IFormFile>? images, string subDirectory, ImageProcessingOptions? options = null)
    {
        var uploaded = new List<UploadedMedia>();

        foreach (var image in images ?? [])
        {
            await using var stream = image.OpenReadStream();

            if (await AddAsync(stream, subDirectory, options) is not UploadedMedia media)
                return null;

            uploaded.Add(media);
        }

        return uploaded;
    }

    public async Task<UploadedMedia?> AddAsync(Stream stream, string subDirectory, ImageProcessingOptions? options = null)
    {
        var result = await _mediaUploadService.ProcessAndUploadAsync(
            stream, subDirectory, options ?? ImageProcessingOptions.StripMetadataOnly);

        if (result.IsFailure || result.Value is null)
            return null;

        _paths.Enqueue(result.Value.Path);
        return result.Value;
    }

    public void Keep()
    {
        _kept = true;
    }

    public async ValueTask DisposeAsync()
    {
        if (!_kept)
            await MediaFiles.DeleteAsync(_webDavService, _logger, _paths, $"Rollback, the upload was not saved. {_context}", _operation);
    }
}
