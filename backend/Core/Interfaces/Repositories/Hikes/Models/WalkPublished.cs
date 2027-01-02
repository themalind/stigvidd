// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Interfaces.Repositories.Hikes.Models;

// keep-comment: raised when a user's submitted walk is approved and published
[DomainEventName("walk.published")]
public sealed record WalkPublished(int AuthorId) : IDomainEvent;
