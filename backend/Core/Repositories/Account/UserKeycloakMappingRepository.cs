// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace Core.Repositories.Account;

// Returns the outcomes a caller can act on; any other exception goes on to the caller.
public class UserKeycloakMappingRepository : IUserKeycloakMappingRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public UserKeycloakMappingRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<IReadOnlyList<UserKeycloakMapping>> ListMappingsAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.UserKeycloakMappings
            .AsNoTracking()
            .OrderBy(m => m.PackageUserId)
            .ToListAsync(ctoken);
    }

    public async Task<IReadOnlyList<MappableUser>> ListUsersAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Users
            .AsNoTracking()
            .OrderBy(u => u.Id)
            .Select(u => new MappableUser(
                u.Id,
                u.NickName,
                u.Email,
                context.Hikes.Count(h => h.UserId == u.Id)))
            .ToListAsync(ctoken);
    }

    public async Task<RepositoryResult> SaveAsync(UserKeycloakMapping mapping, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var clash = await context.UserKeycloakMappings.AnyAsync(m =>
            m.PackageUserId != mapping.PackageUserId
            && (m.KeycloakSubjectId == mapping.KeycloakSubjectId || m.NickName == mapping.NickName), ctoken);
        if (clash)
            return RepositoryResult.Conflict();

        await using var transaction = await context.Database.BeginTransactionAsync(ctoken);

        var existing = await context.UserKeycloakMappings.FindAsync([mapping.PackageUserId], ctoken);
        if (existing is null)
        {
            context.UserKeycloakMappings.Add(mapping);
        }
        else
        {
            existing.KeycloakSubjectId = mapping.KeycloakSubjectId;
            existing.KeycloakUsername = mapping.KeycloakUsername;
            existing.NickName = mapping.NickName;
            existing.Email = mapping.Email;
        }

        await context.SaveChangesAsync(ctoken);
        await UserKeycloakMappingApplier.ApplyOneAsync(context, mapping, ctoken);
        await transaction.CommitAsync(ctoken);

        return RepositoryResult.Success();
    }

    public async Task<RepositoryResult> DeleteAsync(int packageUserId, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var deleted = await context.UserKeycloakMappings
            .Where(m => m.PackageUserId == packageUserId)
            .ExecuteDeleteAsync(ctoken);

        return deleted == 0 ? RepositoryResult.NotFound() : RepositoryResult.Success();
    }
}
