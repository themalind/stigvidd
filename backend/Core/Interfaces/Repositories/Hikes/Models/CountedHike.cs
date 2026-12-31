// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Hikes.Models;

public record CountedHike(DateOnly LocalDate, DateTime? StartedAt, DateTime? EndedAt, decimal CountedKm);
