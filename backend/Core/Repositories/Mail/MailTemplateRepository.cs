// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Mail;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class MailTemplateRepository : IMailTemplateRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public MailTemplateRepository(
        IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<RepositoryResult<MailTemplate>> GetByKeyAsync(
        string key, string language, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var template = await context.MailTemplates
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Key == key && t.Language == language, ctoken);

        return template is null
            ? RepositoryResult<MailTemplate>.NotFound()
            : RepositoryResult<MailTemplate>.Success(template);
    }

    public async Task<List<MailTemplate>> GetAllAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // Key then Language, so the languages of one template stay together in the list
        // the operator reads.
        return await context.MailTemplates
            .AsNoTracking()
            .OrderBy(t => t.Key)
            .ThenBy(t => t.Language)
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult<MailTemplate>> GetByIdentifierAsync(
        string identifier, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var template = await context.MailTemplates
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Identifier == identifier, ctoken);

        return template is null
            ? RepositoryResult<MailTemplate>.NotFound()
            : RepositoryResult<MailTemplate>.Success(template);
    }

    public async Task<RepositoryResult<MailTemplate>> UpdateAsync(
        string identifier,
        string subject,
        string bodyHtml,
        string bodyText,
        string? description,
        CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        // Deliberately NOT AsNoTracking, unlike every read above: an untracked entity is
        // not in the change tracker, so SaveChangesAsync would write nothing and report
        // success.
        var template = await context.MailTemplates
            .FirstOrDefaultAsync(t => t.Identifier == identifier, ctoken);

        if (template is null)
            return RepositoryResult<MailTemplate>.NotFound();

        // Key and Language are not editable. They are what the calling C# passes to
        // EnqueueAsync, so changing either orphans the call site and the mail stops.
        template.Subject = subject;
        template.BodyHtml = bodyHtml;
        template.BodyText = bodyText;
        template.Description = description;
        template.LastUpdatedAt = DateTime.UtcNow;

        await context.SaveChangesAsync(ctoken);

        return RepositoryResult<MailTemplate>.Success(template);
    }
}
