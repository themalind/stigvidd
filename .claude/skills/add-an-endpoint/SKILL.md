---
name: add-an-endpoint
description: Add or change a backend HTTP endpoint, DTO, or the service/repository behind one. Use BEFORE writing the action, and when an endpoint 500s, is missing from the web client, or its validator never runs.
---

# Adding an endpoint

Two things make this more than "write a controller action": one registration point that
fails at **runtime** rather than at compile time, and a generated client that goes stale
without saying so.

## The shape

```
StigviddAPI/Controllers/XsController.cs     [ApiController], [Route("api/v1/[controller]")], : StigViddController
WebDataContracts/RequestModels/X/           the request DTO
WebDataContracts/ResponseModels/X/          the response DTO — this is the WIRE CONTRACT
Core/Interfaces/Services/<Domain>/IXService.cs        (its records/enums in Models/ beside it)
Core/Services/<Domain>/XService.cs                    returns Result<T> / RepositoryResult<T>
Core/Interfaces/Repositories/<Domain>/IXRepository.cs (its projections in Models/ beside it)
Core/Repositories/<Domain>/XRepository.cs             EF queries; ordering and scoring live HERE
Core/Factories/<Domain>/XResponseFactory.cs           entity -> response
Core/Validators/<Domain>/XRequestValidator.cs         FluentValidation
```

One type per file, namespace = folder, block-bodied methods: the build refuses anything else.
`Tests/UnitTests/ArchitectureTests` fails on a misplaced type, an unknown `<Domain>` or a layer
reaching past its neighbour. See [docs/conventions/backend.md](../../../docs/conventions/backend.md).

Conventions worth matching rather than reinventing: every async method takes
`CancellationToken ctoken` as its last parameter; controllers stay thin and map the
`Result` with the inherited `OkOr(result)` or `NoContentOr(result)` (any other answer:
`AnswerOr(result, value => Created(…, value))`); an action that
needs the signed-in user has `[RequireUser]` and reads `_currentUser.Identifier` (`ICurrentUser`),
and gets a row in `Tests/IntegrationTests/Authorization/UserWithoutAnAccountTests.cs`.

## Step 1 — the registration that fails at runtime

**Every service and repository must be added by hand to
[`Core/ServiceCollectionExtensions.cs`](../../../backend/Core/ServiceCollectionExtensions.cs):**

```csharp
services.AddTransient<IXRepository, XRepository>();
services.AddTransient<IXService, XService>();
```

Forget it and nothing fails to compile. The controller's constructor injection throws at
request time — or at `WebApplicationFactory` startup, which makes the *whole integration
suite* red with a DI message that names a type, not your omission. Transient is the default
here by convention (the comment in that file explains why: widening a lifetime later is
easier than narrowing one).

**Validators are the opposite** and this asymmetry is the trap. `Program.cs` calls
`AddValidatorsFromAssemblyContaining<AddToUserFavoriteValidator>()`, so a validator in
`Core/Validators/` is registered by *existing there* — and a validator placed in any other
assembly is silently never called. There is no error; the request simply is not validated.

## Step 2 — the contract chain, which you have now obliged

Any change to `Controllers/` or `WebDataContracts/` changes the OpenAPI document, and the
build now does most of this for you:

1. `cd backend && dotnet build`. The `GenerateOpenApiSpec` target exports the new document
   to `web/openapi.json`, which is **gitignored**. If the document moved, the build prints
   `generate-openapi : warning SV0001` telling you the client is now stale. It is a
   warning: the build stays green.
2. Read the file. This is the moment to notice that a DTO you thought was internal is now
   on the wire, or that a nullable slipped. (`git diff` will not show it — it is not
   tracked. Read the operation you added.)
3. `cd web && npm run generate:api`, then commit `web/src/api/generated` — the typed client
   is the only half of this that is committed. **Renamed or deleted a DTO?** orval never
   removes what it no longer generates (`orval.config.ts` has no `clean`, and it appends to
   existing index files): the old `model/<dto>.ts` stays, and so does its `export *` even
   after you delete the file. Delete the stale file, `git checkout -- src/api/generated/index.ts
   src/api/generated/model/index.ts`, then regenerate. Jenkins regenerates on a clean
   checkout, so a leftover export fails its diff gate.
4. Use it from `web/src/features/<domain>/api/<domain>.ts` (or `web/src/api/` when two
   features need it): wrap orval's `get…QueryOptions`/`get…SuspenseQueryOptions` and its
   `get…QueryKey` for invalidation, and put mutations there as `useX()` hooks. Components
   and `app/routes/` never import `@/api/generated/<tag>` or `@/api/mutator` — `npm run lint`
   refuses it (`no-restricted-imports` in `web/eslint.config.js`). Model types from
   `@/api/generated/model` are fine anywhere. A response DTO gets `required` on every
   property it always sends, or orval types the field as optional. The API writes every
   property (no `JsonIgnoreCondition`), so this is safe even for a DTO another service
   deserializes (`TrailResponse` in the link service), but that service's test fixtures must
   then send the field too: LinkTests builds a typed `TrailResponse`, so the compiler says so.

Steps 1 and 3 both happen automatically if you build the web app instead: `codegen.mjs`
runs as its `prebuild`. Either way the client ends up in `git status`, which is the point.

Skipping the regeneration leaves the typed client stale. GitHub Actions will not catch it —
only the Jenkinsfile `web` stage runs `git diff --exit-code -- src/api/generated`, and it
reports it as "the generated API client is stale", which reads like an infrastructure
problem. A merge or rebase of two branches that both regenerated it trips this too, even
when git merges cleanly: regenerate after merging
([merged-generated-client-is-not-a-regenerated-one](../../../docs/notes/merged-generated-client-is-not-a-regenerated-one.md)).
Full detail: [openapi-contract-snapshot](../../../docs/notes/openapi-contract-snapshot.md).

## Step 3 — authorization, deliberately

`[Authorize]` for "a signed-in user", and the `"Admin"` policy (registered in `Extensions/AuthExtensions.cs`
as `RequireRole(adminRole)`, with Keycloak realm roles mapped by
`Authorization/KeycloakRealmRolesTransformation.cs`) for admin-only. An endpoint with no
attribute is **anonymous** — decide that, do not default into it.

**An anonymous or admin endpoint also needs a line in an existing test.**
`Tests/IntegrationTests/Authorization/EndpointAuthorizationTests.cs` pins the complete list of
both, so a new one turns the suite red with a `BeEquivalentTo` diff that names that file and
not yours. Add `"<METHOD> /api/v1/<Controller>/<route>"` to `ApprovedAnonymousEndpoints` or
`ApprovedAdminEndpoints` — see
[docs/notes/new-endpoint-must-be-added-to-the-authorization-allowlist.md](../../../docs/notes/new-endpoint-must-be-added-to-the-authorization-allowlist.md).

## Step 4 — the test pair

- **Unit** (`Tests/UnitTests/ServiceTests`, `RepositoryTests`, `FactoryTests`,
  `ValidatorTests`) — EF InMemory, Moq for collaborators.
- **Integration** (`Tests/IntegrationTests/<Xs>Controller/`) — the real host over SQLite +
  SpatiaLite, which is what proves the route, the model binding, the validator and the
  authorization actually line up.
- **App client** — a new function in `app/src/api/` needs a row in
  `app/src/api/__tests__/endpoint-contract.test.ts` (method, path, auth, body), and that file's
  `toHaveLength(N)` raised by one per new function — one row per function, not per case.

Then run [prove-it-bites](../prove-it-bites/SKILL.md) on the new assertions. An integration
test that passed first try is equally consistent with the route never being hit.

## If the endpoint carries geometry

Read [srid-4326](../../../docs/notes/srid-4326.md) first. A `Point` built without
`.WithSRID(4326)` is SRID 0, the type system says nothing, and SpatiaLite and PostGIS
disagree about what happens next — so the same omission can be green in the test suite and
broken in production, or the reverse.
