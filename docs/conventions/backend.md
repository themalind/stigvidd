<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Backend conventions

The structure of `backend/` is locked by the build and by tests. This page says what each rule
is, why it exists and what enforces it. A rule that is wrong is changed here **and** in its
enforcer in the same change. Do not quietly add an exception.

## Projects

```text
WebDataContracts  <-  Infrastructure  <-  Core  <-  StigviddAPI
WebDataContracts  <-  StigviddLinks
```

The project references enforce this direction: a project cannot use what it does not reference.
`WebDataContracts` holds the DTOs, and they are the contract the web client is generated from.

## Where things go in Core

```text
Core/Interfaces/Repositories/<Domain>/          repository interfaces only
Core/Interfaces/Repositories/<Domain>/Models/   their records, enums, filters, projections
Core/Interfaces/Services/<Domain>/              service interfaces only
Core/Interfaces/Services/<Domain>/Models/       their records, enums, results
Core/Repositories/<Domain>/                     EF queries, incl. ordering/scoring
Core/Services/<Domain>/                         logic, returns Result / RepositoryResult
Core/Factories/<Domain>/                        entity -> response
Core/Validators/<Domain>/                       FluentValidation, registered by assembly scan
Core/DomainEvents/                              the outbox mechanism, cross-cutting
Core/TrailImport/                               own namespaces, not in GlobalUsings
```

A record or enum always goes in a `Models/` folder, never under `Core/Services/` or
`Core/Repositories/`. The one exception is a `private` record or enum nested in the class that alone
uses it, such as `CityAreaRepository.FoundArea`. A helper class with logic used by one implementation stays beside it, for example
`FacilityImportPlanner` in `Core/Services/Facilities/`. `EventMembership` and `LoadedEvent` are records
that hold the event permission rules, so they stay in `Core/Services/Events/`; the test lists them.
A few cross-cutting files sit at a folder root on purpose:
`IMaintenanceGate`, `MaintenanceGate`, `ConfigurationReader`, `EnumParser`, `UtcDates`, `StockholmTime`, `Slug`, `SwedishCollation`, `ContractEnum` and
`UniqueViolation` (used by repositories in several domains).

Limits and checks that a validator shares with a service go in a `*Rules` or `*Limits` class beside
the validator (`FacilityRules`, `HikeSubmissionLimits`, `EventRequestRules`, `MailHtmlPolicy`), never on the validator itself.

### Domains

Every layer uses the same domain names:

`Account`, `Achievements`, `CityAreas`, `DataTransfer`, `DomainEvents`, `Events`, `Facilities`, `Friends`,
`Hikes`, `HikeShares`, `Mail`, `Media`, `Municipalities`, `Push`, `Reporting`, `TrailImport`, `Trails`.

To add a domain, add its name to `Domains` in
`Tests/UnitTests/ArchitectureTests/CoreStructureTests.cs` and to the list above, and add its
namespaces to `GlobalUsings.cs` in Core, both test projects and (for its service interface) StigviddAPI. A folder name
that is not in the list fails the test, so a typo such as `Trail/` next to `Trails/` cannot slip in.
`GlobalUsingsTests` fails when a domain namespace is missing from any of those four files.

## Rules and what enforces them

### Compiler (build error, `.editorconfig` + `Directory.Build.props`)

| Rule | Diagnostic | Why |
| --- | --- | --- |
| The namespace matches the folder | IDE0130 | A file's namespace tells you where it is |
| File-scoped `namespace X;` | IDE0161 | One indentation level less, one style |
| Methods have a `{ }` body with `return`, never `=>` | IDE0022 | One style, easy to add a line to. Lambdas passed as arguments are fine |
| One top-level type per file, named after the type | MA0048 (Meziantou) | You find a type by its file name |
| Nullable warnings are errors, and `!` is never used | `WarningsAsErrors=nullable` | A null is handled, not silenced |

MA0048 applies to production projects only. Test projects may keep a test's helper types in the
test file. EF-generated migrations are exempt from all four style rules.

`Meziantou.Analyzer` runs with `MeziantouAnalysisMode=None`, so only the rules turned on in
`.editorconfig` are active. Turn on another rule there, one at a time.

### Architecture tests (`Tests/UnitTests/ArchitectureTests/`)

`CoreStructureTests` (reflection over Core):

- `Core/Interfaces/**` holds only interfaces outside `Models/`, and `Models/` holds no interfaces.
- Domain folders use only the names in `Domains`.
- No record or enum lives under `Core/Services/` or `Core/Repositories/`, except one nested `private`
  in its class; they go in `Models/`.
- A class named `*Repository` lives in `Core/Repositories/<Domain>/`, a `*Service` in
  `Core/Services/<Domain>/`, a `*ResponseFactory` in `Core/Factories/<Domain>/`, and an
  `AbstractValidator<T>` in `Core/Validators/<Domain>/`.

`LayerDependencyTests` (ArchUnitNET over all four production assemblies):

| Layer | Must not depend on | Why |
| --- | --- | --- |
| StigviddAPI, except `BackgroundServices/` and `HealthChecks/` | repositories, `Infrastructure.Data` | The API is thin and calls services |
| Repositories | service interfaces | Data access does not call back up into logic |
| Factories | repositories, services, `StigViddDbContext` | A factory maps what it is given and reads nothing |
| Validators | repositories, services (interfaces and `Core.Services.<Domain>`), `StigViddDbContext` | A validator checks the request's shape |
| Services | `StigViddDbContext` | Services reach data through repositories |
| Services, repositories | a `*Validator` class | Shared limits go in a `*Rules`/`*Limits` class |

Types in a `Models/` folder are plain data, so every layer may use them. Two exceptions are written
in the tests with their reason:

- `MailTemplateResponseFactory` uses `IMailTemplateRenderer`, which only parses placeholders out of text.
- `Core/Services/DataTransfer/` uses the DbContext directly, because it moves whole tables between
  environments.

Run only these tests with:

```sh
cd backend && dotnet test --project Tests/UnitTests/UnitTests.csproj --filter-namespace UnitTests.ArchitectureTests
```

### By review (not checked automatically)

- A controller action is thin: it validates, calls one service and maps the `Result` with `OkOr(result)` or
  `NoContentOr(result)` from `StigViddController`. Any other answer, such as a 201, uses
  `AnswerOr(result, value => Created(…, value))`. `EmptyOkOr` is only for old actions whose empty 200 shipped apps
  know. Admin controllers live in `Controllers/Admin/` with `[Authorize(Policy = "AdminOnly")]`.
- An action that needs the signed-in user has `[RequireUser]` and reads `_currentUser.Identifier` (`ICurrentUser`); the
  attribute answers 401 when there is no account, and `RequireUserTests` fails if it is missing. Where signing in is
  optional, use `await _currentUser.FindIdentifierAsync(ctoken)`, which may be null. `ReviewsController` is the model.
- Every rule the app enforces in a form is also in the request's validator: anyone can call the API without the app.
- A client can send `null` for any field, `required` ones too. A rule whose `Must` reads the value starts with
  `.Cascade(CascadeMode.Stop)` and a `NotEmpty()` or `NotNull()`, otherwise it throws and answers 500 (`MissingFieldsTests`).
- Search typed text with `x.Name.ToLower().Contains(text)` (`text` lower-cased first) plus an ordered `Take`. Never
  `EF.Functions.ILike`: `%` and `_` in the text match everything, and it throws on SQLite, so no test can cover it.
- Services return `Result`, and repositories return `RepositoryResult`. Neither throws for an expected failure.
- A repository opens its own context (`await using var context = await _contextFactory.CreateDbContextAsync(ctoken);`)
  and catches only what it can name, such as `UniqueViolation.Is(ex)`. Any other exception goes on to the global
  exception handler, which logs it and answers 500 (a caller that hung up gets a 499 and no error log). `RepositoryResult` is for several expected outcomes
  (found, NotFound, Conflict); a method with one outcome returns the value, or `Task`.
- A service that uploads files uses `await using var uploads = new PendingUploads(…)` and calls `uploads.Keep()` right
  after the save; without it the files are deleted. Each such method has a test that the files are kept.
- A service catches only to undo its own work, then `throw;`. What it does after a save,
  or undoes when one throws, needs that save uncancellable: pass `CancellationToken.None`. The examples are
  `ReviewRepository` and `ReviewService`.
- The handler sees requests only. A background job catches and logs for itself, per item or step, so one
  failure does not stop the rest; so does work that must not fail the request, such as a push. A job on a timer
  inherits `PeriodicJob` (`StigviddAPI/BackgroundServices/`), which has the timer, the maintenance pause and the catch.
- A number from configuration that must be above zero is read with `configuration.ReadPositive(key, fallback)`. A page
  from a query string goes through `Paging.ClampPage` and `Paging.ClampPageSize` before it reaches a repository.
  An enum filter is read with `EnumParser.TryParseOptional`, and a value it refuses is a 400 with `EnumParser.Unknown`.
- A service finds the signed-in user with `ResolveUserIdAsync` (`Core/Services/Account/UserIdLookup.cs`)
  and passes its `Message` on. Never answer 404 for every failed lookup: a database error is a 500.
- A request `DateTime` goes through `UtcDates.ToUtc`. Geometry is built only through `GeoPointFactory.FromLonLat`.
- An error with a `Message.Code` becomes ProblemDetails with a `code`. Without one, it becomes a
  plain string, which shipped apps read.
- Tests use xunit.v3, AwesomeAssertions (never FluentAssertions) and Moq, and pass
  `TestContext.Current.CancellationToken`. An assertion is never behind `?.`: `a?.B.Should()` skips
  the check when `a` is null. Write `a.Should().NotBeNull();` and then `a.B`, or `(a?.B).Should()`
  (`AssertionStyleTests`).
- A unit test checks a failed `Result` with `ShouldFailWith(result, 404)` (`Tests/UnitTests/ResultAssertions.cs`). It
  returns the message, so a text or code check goes on the end: `ShouldFailWith(result, 409).Code.Should().Be(…)`.
- Comments are short and say what the code does.

## Adding a feature: the checklist

1. Choose the domain. If it is new, see [Domains](#domains).
2. Add the DTOs in `WebDataContracts/{RequestModels,ResponseModels}/<Domain>/`, one type per file.
3. Add the interfaces, with their data types in `Models/`.
4. Add the repository, the service, the factory and the validator in their `<Domain>/` folders.
   Register them in `Core/ServiceCollectionExtensions.cs`; validators are registered by the scan.
5. Add a thin controller.
6. Run `dotnet build`, regenerate the web client and commit `web/src/api/generated`.
   The `add-an-endpoint` skill has the details.
