// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Core.Repositories.Account;

public class UserKeycloakMappingRepository : RepositoryBase, IUserKeycloakMappingRepository
{
    public UserKeycloakMappingRepository(IDbContextFactory<StigViddDbContext> context, ILogger<UserKeycloakMappingRepository> logger)
        : base(context, logger)
    {
    }

    public Task<RepositoryResult<IReadOnlyList<UserKeycloakMapping>>> ListMappingsAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var mappings = await context.UserKeycloakMappings
                .AsNoTracking()
                .OrderBy(m => m.PackageUserId)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<UserKeycloakMapping>>.Success(mappings);
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyList<MappableUser>>> ListUsersAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var users = await context.Users
                .AsNoTracking()
                .OrderBy(u => u.Id)
                .Select(u => new MappableUser(
                    u.Id,
                    u.NickName,
                    u.Email,
                    context.Hikes.Count(h => h.UserId == u.Id)))
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyList<MappableUser>>.Success(users);
        }, ctoken);
    }

    public Task<RepositoryResult> SaveAsync(UserKeycloakMapping mapping, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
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
        }, ctoken);
    }

    public Task<RepositoryResult> DeleteAsync(int packageUserId, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var deleted = await context.UserKeycloakMappings
                .Where(m => m.PackageUserId == packageUserId)
                .ExecuteDeleteAsync(ctoken);

            return deleted == 0 ? RepositoryResult.NotFound() : RepositoryResult.Success();
        }, ctoken);
    }
}
