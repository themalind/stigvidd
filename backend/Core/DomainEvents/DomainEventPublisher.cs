// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.DomainEvents;

public class DomainEventPublisher(
    IDomainEventRepository repository,
    IDomainEventSignal signal) : IDomainEventPublisher
{
    public async Task<string> PublishAsync(IDomainEvent @event, CancellationToken ctoken, string? entityKey = null)
    {
        var record = DomainEventSerializer.ToRecord(@event, entityKey);
        await repository.AddAsync(record, ctoken);

        // Only now signal: the dispatcher must be able to read the committed row. keep-comment: write-then-signal
        signal.Poke();

        return record.Identifier;
    }
}
