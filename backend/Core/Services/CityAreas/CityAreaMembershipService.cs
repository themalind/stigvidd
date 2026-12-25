// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Microsoft.Extensions.Logging;

namespace Core.Services.CityAreas;

// Runs after the trail or facility is saved, so it cannot be cancelled and a failure is only logged.
public class CityAreaMembershipService : ICityAreaMembershipService
{
    private readonly ICityAreaRepository _cityAreaRepository;
    private readonly ILogger<CityAreaMembershipService> _logger;

    public CityAreaMembershipService(ICityAreaRepository cityAreaRepository, ILogger<CityAreaMembershipService> logger)
    {
        _cityAreaRepository = cityAreaRepository;
        _logger = logger;
    }

    public async Task TrailsMovedAsync(IReadOnlyCollection<int> trailIds)
    {
        if (trailIds.Count == 0)
            return;

        try
        {
            await _cityAreaRepository.RecalculateTrailsAsync(trailIds, CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "CityAreaMembershipService: Could not recalculate the areas of {Count} trail(s).", trailIds.Count);
        }
    }

    public async Task FacilitiesMovedAsync(IReadOnlyCollection<int> facilityIds)
    {
        if (facilityIds.Count == 0)
            return;

        try
        {
            await _cityAreaRepository.RecalculateFacilitiesAsync(facilityIds, CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "CityAreaMembershipService: Could not recalculate the areas of {Count} facilities.", facilityIds.Count);
        }
    }
}
