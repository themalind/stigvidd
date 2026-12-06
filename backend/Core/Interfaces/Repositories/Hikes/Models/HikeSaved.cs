// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Interfaces.Repositories.Hikes.Models;

// keep-comment: raised with the insert of a new hike, never for a retried save that found the first
// keep-comment: the Identifier, since the Id does not exist until the save the event commits with
[DomainEventName("hike.saved")]
// keep-comment: TrailIdentifier is the trail chosen to walk, if any; events stored before it existed read it as null
public sealed record HikeSaved(string HikeIdentifier, int UserId, string? TrailIdentifier = null) : IDomainEvent;
