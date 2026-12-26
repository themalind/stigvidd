# A hosted service running in the integration test host races SeedDatabase, and the failures land on unrelated tests

`StigViddWebApplicationFactory.SeedDatabase()` (`Tests/IntegrationTests/WebApplicationFactory.cs`)
calls `EnsureDeleted()` then `EnsureCreated()` on the one in-memory SQLite connection its host
shares. A background service that queries at the same moment finds a table missing, or stops the
tables from being recreated. Which test fails is a race, so the set differs from run to run.

`WebApplicationFactory` therefore removes every hosted service whose class lives in the API
assembly. `WebApplicationFactoryTests` fails if one still runs, for example one registered through a
factory lambda, which has no `ImplementationType` to match on.

## How it shows

- 45–59 failing tests, a different set each run, with `no such table: MediaReprocessItems` in the log:
  `MediaReprocessDispatcher` and `MediaReprocessRetentionService` query as soon as the host starts.
- 6 `FriendsControllerTests` failing with `no such table: CityAreas` on a slow Jenkins machine, green
  everywhere else: `PushDispatcher` does nothing at startup, but sends the pushes a test queued after
  that test has ended. The log also had `ExpoPushService` failing with `database is locked`.

Look in the log for a failing query that no request made. A single green run proves nothing here.

## What this means for tests

No background work runs by itself in an integration test. Call the service that does the work, such as
`IDomainEventProcessor.ProcessDueAsync`, or unit test the hosted service.

Related: [[in-memory-queue-in-front-of-a-database-journal]], on why a dispatcher sweeps at startup.
