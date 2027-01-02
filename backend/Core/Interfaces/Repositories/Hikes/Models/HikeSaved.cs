// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Interfaces.Repositories.Hikes.Models;

// keep-comment: raised with the insert of a new hike, and again when a retried save replaces its route
// keep-comment: the Identifier, since the Id does not exist until the save the event commits with
[DomainEventName("hike.saved")]
// keep-comment: TrailIdentifier is the trail chosen to walk and SharedHikeIdentifier the shared hike, if any; events stored before they existed read them as null
public sealed record HikeSaved(string HikeIdentifier, int UserId, string? TrailIdentifier = null, string? SharedHikeIdentifier = null) : IDomainEvent;
