# Agent notes

Durable, project-specific notes for working in this repo — what a session had to learn the
hard way and would otherwise re-derive. One file per note; keep each to a single
fact/topic. **This directory is the memory:** record new project knowledge here, and add
its line below, rather than leaving it in a transcript.

The summary on each line is what matching runs on, so make it specific: a bare title is a
note nothing will ever recall. `node .claude/hooks/plan-eval.mjs --check-notes` fails if a
file is listed nowhere, if a line points at nothing, or if a summary is too thin to match.

Search it before re-deriving anything:

```sh
node .claude/hooks/plan-eval.mjs --match "what you are about to do"
```

Referenced from [CLAUDE.md](../../CLAUDE.md), and matched automatically against every prompt
and any plan you get approved.

- [The API contract is a one-way pipeline, and the file in the middle is not committed](openapi-contract-snapshot.md) —
  Controllers/WebDataContracts to `web/openapi.json` to `web/src/api/generated` flows one
  way only. `web/openapi.json` is **gitignored** and the **StigviddAPI build exports it**
  (the `--export-openapi` switch in Program.cs, driven by scripts/generate-openapi.mjs), so
  `dotnet build` is what produces it. It used to be a test that wrote the file and failed
  once, which fired on Jenkins over a leftover snapshot while nothing was actually wrong.
  NSwag's own CLI cannot replace it: HostFactoryResolver runs Main past Build() into the
  migration loop. Jenkins produces the document in Preflight (the web stage runs in parallel
  with the backend one, so it cannot wait for it) and alone runs
  `git diff --exit-code -- src/api/generated`. A description-only change still rewrites all
  **125** generated files.
- [Code generation runs on an ordinary build — and the four places it deliberately does not](codegen-runs-on-build-except-where-it-cannot.md) —
  a backend build refreshes `web/openapi.json` (also the VS Code build task and F5); in web/,
  the dev server and the production build refresh the document and the client through
  `web/scripts/codegen.mjs`. Four environments must not: both Dockerfiles are excluded
  **structurally** (the files are not in the build context), while GitHub CI's web job and
  Jenkins' web stage need `STIGVIDD_SKIP_API_CODEGEN` — the GitHub one because it has a full
  checkout but **no .NET SDK**, so the structural check passes and `dotnet` is then missing.
  Also: why `DesignTimeBuild` is in the MSBuild condition, why the script always rewrites the
  file, and why the csproj comment cannot contain a double dash.
- [A `Produces("text/html")` attribute does not keep an endpoint out of the typed client — only `ApiExplorerSettings(IgnoreApi = true)` does](produces-html-does-not-keep-an-endpoint-out-of-the-generated-client.md) —
  adding any endpoint that serves a page to a browser rather than JSON (a mail link, a form
  post, an HTML landing page): `[Produces("text/html")]` reads like it declares the action out
  of the contract and does not. Measured: `verify-email` has carried it all along and is still
  in `web/openapi.json` as `application/octet-stream` / `format: binary`, because NSwag maps a
  non-generic `ActionResult` to a file download — so orval generated a `Promise<Blob>` fetcher
  and a full set of `useQuery` hooks nothing calls. `[ApiExplorerSettings(IgnoreApi = true)]` is
  the lever that works, and it does NOT hide the route from `EndpointDataSource`, so
  `EndpointAuthorizationTests` still pins it. Matters most for a
  `[Consumes("application/x-www-form-urlencoded")]` POST, whose generated client can fail
  `tsc -b` in `web/` — a package the change never touched, caught only by the Jenkins-only gate.
- [Applying migrations to a hand-started PostGIS fails in a 2026-05 migration unless you match the pinned major](verifying-a-migration-outside-compose-needs-the-pinned-postgis-major.md) —
  No test applies a migration, so checking one means a real PostgreSQL; when the stack is not
  available (no `.env`, or podman-compose) that is one container plus
  `dotnet ef database update --project Infrastructure --connection "..."` — `--connection`
  rather than a user secret, which `StigViddDbContextFactory` reads and the integration
  suite inherits. The tag must be the pinned `postgis/postgis:17-3.5`: any other major dies
  inside `20260523120007_PostGIS` with `42601: syntax error at or near "COLUMNS"`, naming a
  months-old migration you did not touch. Also here: a `migrationBuilder.Sql` **backfill is
  invisible** unless you stop at the PREVIOUS migration id and seed rows the way production's
  already look, because a fresh database has none of the rows it targets and it reports
  success having updated zero; the `psql` checks for whether `IS NULL` spares a row and
  `lower()` folds case, which SQLite cannot settle; and that `pg_isready` goes true before
  `POSTGRES_DB` exists, so wait on a real `SELECT 1` instead.
- [The OpenAPI document's line endings were a Windows trap twice, and are now pinned to LF](openapi-snapshot-fails-on-windows-line-endings.md) —
  RESOLVED, and kept for the diagnosis. While `web/openapi.json` was committed, `.gitattributes`
  held it at LF while the served document is CRLF on Windows, so an ordinal comparison failed on
  every clean checkout with zero content difference. Untracking the file and then deleting the
  test removed both halves, and the export now normalises CRLF to LF itself — Newtonsoft indents
  with `Environment.NewLine`, and the CLIENT generated from the document IS committed. The
  technique survives: against any byte-exact comparison of a file git may normalise, strip CR
  from both sides and diff before hunting for a change that is not there.
- [In a linked worktree `.git` is a FILE, and code that tests for a directory walks past it](git-worktree-repo-root.md) —
  `Directory.Exists(".git")` is false at a worktree root, which made the old
  `OpenApiContractTests.FindRepositoryRoot` run off the top of the filesystem and throw,
  so the whole integration suite was unrunnable in the checkout the work happens in. Use an
  exists-either-kind test — or resolve the root from the script's own location, which is
  what scripts/generate-openapi.mjs does. Also: `.codegraph/` is per-checkout and uncommitted, so a fresh
  worktree has no index and codegraph silently knows nothing about the tree.
- [`dotnet test` needs ConnectionStrings\_\_StigVidd, or every integration test fails at startup](dotnet-test-connection-string.md) —
  `Program.cs` throws on the missing connection string before any code under test runs, and
  the output never names the variable. `DataSource=:memory:` satisfies the null-check;
  WebApplicationFactory swaps in SQLite regardless. The bash, PowerShell and cmd forms all
  differ, the separator is a **double** underscore, and shell state does not persist between
  Bash tool calls. Also: under the Microsoft.Testing.Platform runner that `global.json`
  selects, `dotnet test <path.csproj>` is refused — one project needs `--project`, while
  `dotnet build --project <path.csproj>` is refused by MSBuild in the other direction (it
  takes the path positionally) with only "Switch: --project" to say so — and the
  `dotnet test --no-build` that follows then runs the **stale DLL**, so a mutation or a fix
  reports the previous binary's result.
- [The integration tests inherit StigviddAPI's appsettings.json _and_ your user secrets, so a config deletion is green locally and 337 red on CI](integration-tests-inherit-api-config.md) —
  `StigViddWebApplicationFactory` boots the real `Program.Main` and substitutes the database,
  WebDAV and `IKeycloakAdminRepository` but **no configuration**, so the host reads
  `backend/StigviddAPI/appsettings.json`, `appsettings.Development.json` and — because the
  factory runs as `Development` and StigviddAPI has a `UserSecretsId` — the developer's
  `~/.microsoft/usersecrets` too. Deleting the Keycloak client secrets from `appsettings.json`
  (commit `ab97fb3`) failed **337 of 1441** tests on Jenkins with
  `OptionsValidationException : Keycloak Admin HTTP client requires a valid absolute URI for
'AuthServerUrl'` from `AddKeycloakAdminHttpClient`'s `ValidateOnStart`, while staying green
  on any box holding those values in user secrets — so a local `dotnet test` is **not**
  evidence about a configuration change. Fixed with `KeycloakConfigPreload.cs`, a
  `[ModuleInitializer]` setting environment variables, because
  `builder.ConfigureAppConfiguration` in `ConfigureWebHost` runs too late on the
  `DeferredHostBuilder` path and still fails 337/337. Has the per-key mutation table, and the
  half no test sees: `docker-compose.yml` overrode only `auth-server-url`, so the deployed API
  had no `KeycloakAdminClient` client secret at all and every Keycloak Admin call — register,
  forgot-password, admin provisioning — was broken with nothing reporting it.
- [xUnit1051 only flags a token you left OFF, so 792 `CancellationToken.None` calls sat behind a 0-warning build](xunit1051-misses-an-explicit-cancellationtoken-none.md) —
  the `xunit.analyzers` rule that asks for `TestContext.Current.CancellationToken` fires **only**
  on an omitted optional parameter. An explicit `CancellationToken.None`, `new CancellationToken()`,
  `default(CancellationToken)`, or any of those inside a non-`[Fact]` helper, reads as clean — so
  `dotnet build` said 0 Warning(s) while `backend/Tests` held 792 of them across 37 files. Swept to
  `TestContext.Current.CancellationToken` (1720 tests still green); a blanket `sed` was safe because
  none sat in a Moq `Setup`/`Verify` expression tree or a fixture — the `=>` a first grep turns up are
  selector lambdas. Now enforced by two instruments: `.editorconfig` raises
  `dotnet_diagnostic.xUnit1051.severity = error` for `[backend/Tests/**.cs]` (verified: the build FAILs),
  and `guard-test-cancellation-token.mjs` denies the explicit forms the analyzer cannot see. Carries the
  MSBuild trap: scoping this with a `backend/Tests/Directory.Build.props` would silently drop the parent's
  `WarningsAsErrors=nullable`, because the nearest one wins and walking stops.
- [On Debian without libsqlite3-dev the integration suite runs zero tests, and dotnet test still prints failed: 0](integration-suite-aborts-without-libsqlite3-dev.md) —
  `IntegrationTests` dies in `SqliteProvider.Init` with `DllNotFoundException: Unable to load
  shared library 'sqlite3'`, exit code 134, `Zero tests ran`, because the system provider needs
  the unversioned `libsqlite3.so` from `libsqlite3-dev`, not just `libsqlite3-0`. The run summary
  says `failed: 0` over the unit tests only. Includes a no-root workaround: symlink plus
  `apt-get download` of `libsqlite3-mod-spatialite` and its deps, and `LD_LIBRARY_PATH`.
- [SpatiaLite in the integration tests is set up differently on Windows and on Linux](spatialite-per-os.md) —
  the csproj already splits on `$(OS)`: Windows uses the bundled `e_sqlite3`, Linux binds
  the **system** libsqlite3 via a `[ModuleInitializer]` because the bundle would shadow the
  one mod_spatialite is linked against. So a Linux box needs the distro package —
  `libsqlite3-mod-spatialite` on Debian 13, `dev-db/spatialite` on Gentoo — or the geometry
  tests fail on extension load rather than on anything you changed.
- [`AlterColumn(nullable: false)` without `oldNullable: true` emits nothing at all](altercolumn-nullable-needs-oldnullable.md) —
  `MigrationBuilder.AlterColumn` describes the column before _and_ after, and `oldNullable`
  defaults to `false` — so `nullable: false` alone reads as "no change" and the `SET NOT NULL`
  never reaches the SQL. Measured: `20260630173510_HikePath` scaffolded exactly that, so
  `dbo."Hikes"."GeoPath"` is **nullable in every deployed database** while the model snapshot
  and `Hike.GeoPath`'s `required LineString` both say otherwise, and EF materialises the NULL
  into it regardless — a NullReferenceException in code the compiler called safe.
  `dotnet ef migrations has-pending-model-changes` cannot see it, because it compares the model
  to the **snapshot**, not to a database. `dotnet ef migrations script <from> <to>
--project Infrastructure` is what shows you what will actually run, and needs no connection.
- [PostGIS treats SRID 0 as assignable, so the typmod normalises instead of rejecting](postgis-srid-coercion.md) —
  measured on PostGIS 3.5: writing an SRID-0 geometry into a `geometry(...,4326)` column, and
  `ALTER COLUMN ... TYPE geometry(...,4326)` over a column full of SRID-0 rows, both **silently
  retag** to 4326 — so EF's bare scaffold needs no `USING` and no data statement — while a
  **foreign** SRID is refused (`Geometry SRID (3006) does not match column SRID (4326)`). Which
  makes the obvious `UPDATE ... ST_SetSRID(..., 4326) WHERE ST_SRID(...) <> 4326` harmful, not
  cautious: it relabels projected SWEREF99 metres as degrees and reports success. SpatiaLite
  is the mirror image — it **rejects** a mismatched write (so a missed write site does fail the
  integration tests) but computes `ST_Distance` across mismatched SRIDs without complaint where
  PostGIS raises, so a mixed-SRID **query** is invisible to every suite. Plus how to verify a
  geometry migration on a throwaway PostGIS when `.env` is absent and compose refuses.
- [Build every geometry through GeoPointFactory — a raw NTS factory gives you SRID 0](srid-4326.md) —
  `Core/Spatial/GeoPointFactory.cs` is the only place the SRID and the (X = longitude,
  Y = latitude) order live, and `Geometry.DefaultFactory.WithSRID(...)` appears exactly once
  in the backend, inside it; a second occurrence in a diff is the finding. NetTopologySuite's
  default factory yields SRID 0 and nothing in the type system objects. PostGIS refuses or
  mis-measures a mixed-SRID operation while SpatiaLite enforces the column's SRID on insert,
  so the same omission can be green on one path and red on the other. `Facility.Coordinates`
  and `TrailObstacle.IncidentLocation` are nullable points and lat/long travel as a pair —
  the validators reject a half pair. Since `PathGeometrySrid4326` this covers **paths** too:
  `FromLonLatPath` builds `Trail.GeoPath`, `Hike.GeoPath` and
  `TrailImportProposal.FeatureGeometry`, and the only site that must keep the raw NTS factory
  is `LocalMetricProjection.Project`, whose coordinates are metres rather than degrees.
- [A new named volume in docker-compose.yml is a change to scripts/migrate.sh as well](compose-volume-needs-migrate-sh.md) —
  `migrate.sh`'s `VOLUMES=(...)` is hand-maintained and nothing enforces that it matches
  compose. An **omitted** volume produces no output at all, because `mount_args()` only warns
  about volumes it was told to look for: the backup succeeds, the migration reports success,
  and the loss surfaces on the target. `trail_imports` was missed this way and is the worked
  example — measured, 0 entries in the tarball with the old list. Extending the list is
  backward-compatible both ways (a volume a host lacks is skipped with a warning; an older
  tarball restores fine), so the only way to get it wrong is to forget it. No CI runs this
  script.
- [In backend/, a nullable warning is a build ERROR](nullable-warnings-are-errors.md) —
  `Directory.Build.props` sets `WarningsAsErrors=nullable`, so CS8602/CS8618 and friends
  fail the build rather than warning. The feedback loop is otherwise the next `dotnet test`
  minutes away, which is why a per-edit project build exists. MSBuild also prints every
  diagnostic twice, so anything parsing that output must deduplicate.
- [No .gitattributes + a generated-file diff gate = a red build that is only line endings](line-endings-and-generated-files.md) —
  Git for Windows defaults `core.autocrlf=true`, so a Windows checkout of a repo without
  `.gitattributes` gets CRLF, orval writes LF, and Jenkins' `git diff --exit-code --
src/api/generated` then fails with "the generated API client is stale" for reasons that
  have nothing to do with the API. Four migration files were committed CRLF+BOM. Fixed with
  `* text=auto eol=lf`; keep content comparisons newline-agnostic regardless.
- [`npx tsc --noEmit` in app/ has no fixed baseline — the count depends on a gitignored generated file](app-typecheck-baseline.md) —
  nothing type-checks app/: CI runs prettier, expo lint and jest, and jest-expo transpiles
  via Babel without type-checking, so a type error in app production code is caught by
  nothing. But do NOT treat the error count as a repo constant: expo-router's typed-route
  union comes from `.expo/types/router.d.ts`, which the Expo CLI generates and `.gitignore`
  ignores, so a stale copy makes `tsc` reject routes that exist and are committed. Measured
  2026-09-05: **2 errors, exit 2**, both `hike-follow` routes added six weeks after the local
  router.d.ts was written — TS2820/TS2322, and TypeScript's "Did you mean `follow/`?" hint is
  wrong, `follow/` and `hike-follow/` are different screens. Regenerate by starting the dev
  server (background it) before believing any number. This note has recorded 19, then 0, then 2. The old 19 was `tsconfig.json`'s `"types": ["jest","geojson"]` dropping `@types/node`;
  that is resolved — `expo-env.d.ts` reaches `expo/types/global.d.ts`, so don't add `"node"`.
- [A popular-trails ranking test competes with the standard seed: six verified GeoPath trails at one location](seeded-trails-compete-in-ranking-tests.md) —
  writing a test for popular-trail ranking, proximity, distance or user location: `TestBase.CreateSeededFactory()`'s
  `extraSeed` is **additive**, and `Utilities.InitializeDbForTests` already supplies six
  `IsVerified` trails carrying a `GeoPath`, all starting at `(12.80, 57.62)`, with review
  averages up to 4.75. So a `GetPopularTrailOverviewsAsync` test that stands the user on that
  coordinate — the `VerifiedGeoTrail` default — hands all six the full 5.0 proximity boost, up
  to 9.75, and any `.First()` assertion is silently competing with trails it never mentions.
  Put the user location somewhere the seed cannot rank, and say so in the test.
- [A repository method using ExecuteDeleteAsync cannot be unit-tested here, because Tests/UnitTests is EF InMemory](executedelete-cannot-be-unit-tested-here.md) —
  `ExecuteDeleteAsync` and `ExecuteUpdateAsync` are relational-only and throw on the EF
  InMemory provider (which is also why a row lock / `FOR UPDATE` / lost-update race on a counter goes through
  `EventCounts.LockAsync`, a no-op `ExecuteUpdate` skipped when not relational), which is what `Tests/UnitTests/TestBase.cs` builds every context with
  (`UseInMemoryDatabase`) — there is no SQLite under `Tests/UnitTests` at all. So a bulk
  delete in a repository cannot have a unit test beside its neighbours in `RepositoryTests/`,
  and that is why `TrailImportRepository.DeleteSessionAsync` has none. Do not switch the unit
  suite to SQLite to fix it. Extract the eligibility rule as a static
  `Expression<Func<T, bool>>` (see `MailOutboxRepository.Purgeable`), unit-test it with
  `AsQueryable().Where(...)` over a hand-built array, and prove the delete itself in the
  SQLite integration suite — the predicate is where an irreversible purge deleting the wrong
  rows would actually come from.
- [SQLite enforces no foreign key unless the pragma is on, and Linux and Windows disagree](sqlite-foreign-keys-off-on-linux.md) —
  SQLite ignores every `FOREIGN KEY` clause, `ON DELETE CASCADE` included, unless
  per-connection `PRAGMA foreign_keys` is on. Windows' bundled `e_sqlite3` defaults it to 1,
  the system libsqlite3 Linux binds defaults to 0, so a database-level cascade is inert on
  Linux and fine on Windows. Bites any repository deleting a principal with
  `ExecuteDelete`/`ExecuteUpdate`, which bypasses EF's change tracker and makes the cascade
  the database's job — it is what made
  `DeleteSessionAsync_ShouldTakeTheProposalsWithItAndLeaveTheTrailsAlone` a known failure.
  Fixed by `Foreign Keys=True` in WebApplicationFactory's connection string; the pragma is a
  silent no-op inside a transaction, so it has to go there.
- [Driving `codegraph` from a hook: the bundle's own node, and why the query must be exact](codegraph-from-a-hook.md) —
  `guard-symbol-search.mjs` denies a Grep/Glob/`grep -rn` for a symbol the CodeGraph index
  provably holds, so it has to spawn `codegraph query --json` from a hook: `codegraph` on PATH
  is an sh script and a Windows shim, and the only shim-free route is the bundle's **own node**
  plus `lib/dist/bin/codegraph.js` (`--print` says which launcher resolved; the Windows bundle
  layout is the one thing unverifiable from Linux, and it fails open). `codegraph query`
  is **fuzzy** — `GeoPoint` returns 10 rows and no symbol of that name — so the match must be
  exact, and kind must agree with file-vs-symbol. But an exact match is **not a unique** one
  either: this tree has two `Utilities.cs`, two `Program`, 40+ `Create`, so the denial lists
  every hit instead of asserting one path "IS the answer", and the query limit is part of the
  message. Holding a symbol is still not being able to answer a **search** for it: the index has
  790 files and **zero markdown**, so a search scoped to `docs/`, `*.md` or to a directory
  holding only the callers must pass — gate 4 keys that on the rows already fetched rather than
  on a list of prose extensions. A **count** — `-rc`, `--count`, `| wc -l`, `output_mode=count`
  — is rejected at gate 1 before any query. A negative fixture of `[]` cannot test the
  exact-name rule at all; **thirteen** mutations are known to go red. Because a `deny` cannot be
  retried it denies **once** and lets the identical search through — for **every** identifier on
  the line, or a two-symbol command needs three attempts. Costs 40 ms on a non-candidate, 190 ms
  when the index is consulted; the budget is per **event**, not per identifier, and forgetting
  that measured 32 s against the `"timeout": 15` it is registered with. Verified silent all four
  ways CodeGraph can be missing.
- [The rules that keep a hook working on Windows, Gentoo and Debian at once](agent-harness-hooks.md) —
  hooks are Node `.mjs` because `python3` does not exist on Windows; registered in **exec
  form** because Claude Code expands `${CLAUDE_PROJECT_DIR}` itself and Windows may fall
  back to PowerShell; never spawn a `.cmd` shim or a shell; normalise `\` to `/` before
  matching and lowercase fixed repo paths unconditionally (`fold()` is a no-op off win32 and
  left half a guard dead); `path.resolve` cannot parse a Windows root on Linux; command
  guards must strip bash, cmd and PowerShell prefix runs. Plus the exit-code contract and
  why `scripts/check-hooks.mjs` exists, and three ways the command guards surprise you: they
  match a command SHAPE not a project, so a console tool that merely exits is still denied as
  "the API host" (run the built binary instead of loosening the pattern); a rule with TWO conditions can take its head from one command and its trigger word
  from an unrelated one later in the same line, so `docker compose ps || echo "not up yet"` is
  denied over the word `up` in English prose while the reversed order passes and a quoted
  `docker compose up` passes too (this note claimed the opposite until it was measured) — but a
  heredoc body line _beginning_ with a guarded command IS denied, because `commandsIn()` splits
  on newlines. Worse, inside a heredoc **backticks are command substitution**, so Markdown/JSDoc
  inline code around a guarded name is a command at head position: a `cat > file.ts <<EOF` whose
  body merely mentions `` `vitest.config.ts` `` or `` `docker compose up` `` in a COMMENT is
  denied and the file is never written, while the same sentence without backticks passes — write
  file content with the Write tool. And the hooks `process.exit()` at module scope, so
  `import`-ing one to test its `decide()` kills the importer — spawn it with the event on stdin
  instead. Also: the gate does NOT check that the ADVICE a hook prints is still true — plan-eval told every session touching `web/` that "there are NO web tests" while `web/src` held 26 of them and CI had a web job, with all 27 self-tests green. Stale guidance fails open and is indistinguishable from correct guidance at every gate. Third shape of the same failure: `guard-new-comments.mjs` anchors its Arrange/Act/Assert
  exemption at `^//` and tests the RAW line, so an **indented** `// Arrange` — i.e. every real
  C# test — never matches it; it survives only because the guard also skips comments already
  present in `oldText`, which is the whole file for `Write` but only `old_string` for `Edit`.
  So the same test methods are allowed via Write and denied via Edit (measured: 32 A/A/A lines
  refused in one edit), and CLAUDE.md's "silent on Arrange/Act/Assert" is true by accident on
  one tool and false on the other. All 22 self-tests pass because every fixture is flush-left:
  when a rule mentions position, a fixture must carry the whitespace real code has.
- [When the defence is an allowlist, a test asserting "this obfuscated attack is rejected" cannot fail](allowlist-defences-make-obfuscation-tests-tautological.md) —
  Writing a validator or sanitiser that blocks unsafe URLs and markup: `MailHtmlPolicy` and
  `isSafeMailUrl` HTML-decode and strip control characters before checking a `javascript:` /
  `data:` scheme against an allowlist, and two security tests named for that decoding passed
  with both lines deleted — measured, `failed: 0`. Any normalise/decode step in front of an
  allowlist can only move a value TOWARDS being accepted, so no rejection test can ever cover
  it; the test that bites asserts an obfuscated LEGITIMATE value is still accepted. Same trap
  for the tag/attribute allowlist and for `ApprovedAnonymousEndpoints` /
  `ApprovedAdminEndpoints`. Before trusting any new security assertion, ask which line of
  production code you would delete to make it fail — see the prove-it-bites skill.
- [A WYSIWYG over HTML somebody else wrote rewrites it by default, and three TipTap defaults are how](wysiwyg-over-operator-authored-html.md) —
  Editing operator-authored `MailTemplates` HTML in TipTap: "has this changed" must come from
  edit EVENTS, never from comparing strings, or merely opening the mail-template editor
  rewrites every row. `Link` injects `rel`/`target` and `HTMLAttributes: {}` does NOT clear
  them; `setContent`'s `emitUpdate` defaults to **true**; unknown attributes like the inline
  `style` on the verification button are dropped unless a passthrough extension keeps them.
  ProseMirror writes `style.cssText`, so `#3f6b43` becomes `rgb(63, 107, 67)` — measured as the
  editor's doing, not jsdom's. Compare for LOSS (`detectLoss`), not equality. `@tiptap/pm`
  cannot be a `manualChunks` id; jsdom cannot type into a contenteditable but a headless
  `new Editor` + `getHTML()` makes round-trip fidelity testable.
- [`userEvent.type` reads `{{` as an escape, so a test that types a `{{Placeholder}}` never types one](userevent-type-eats-double-braces.md) —
  In `web/` tests, `userEvent.type(field, "{{NickName}}")` types no placeholder at all —
  `{`/`[` open keyboard descriptors and `{{` is the escape for a literal brace — so mail
  template placeholder assertions fail with something plausible like *Unable to find an
  element with the text*, while the code is correct. Use `userEvent.paste`. Also: Radix Tabs
  label the panel by its trigger, so `getByLabelText` can match two elements, and a message
  split by an interpolated expression needs a function matcher on `textContent`.
- [The web test environment substitutes two things quietly: Blobs and `.env`](web-vitest-environment.md) —
  `web/` now has a Vitest + jsdom suite (`npm test` = `vitest run`, config in
  **`web/vitest.config.ts`, not `vite.config.ts`**), and two of the environment defaults hand
  the code something a browser would not. `fake-indexeddb` clones through the global
  `structuredClone`, which under jsdom is **Node's**: it does not recognise a jsdom `Blob` and
  returns `{}` instead of raising, so `staged-media.ts`'s `blob instanceof Blob` filtered every
  staged file out while the code was correct — `staged-media.test.ts` installs Node's
  `Blob`/`File` over jsdom's, deliberately in that one file and **not** in `setup.ts`, because
  jsdom's `FormData` appends a Node `File` as the string `"[object File]"` and would silently
  turn every multipart upload under test into fields. And Vitest otherwise loads the
  developer's real `web/.env`, whose `VITE_OIDC_*` `keycloak-auth.ts` captures at **module
  load**, pointing the token tests at a live Keycloak —
  `test.env` in the config is what overrides it, and module-scope token caching is why those
  tests `vi.resetModules()` per case. Plus: `vitest` watches by default (`vitest run` exits, and
  `guard-long-running.mjs` now denies the watch forms, and `setup.ts` installs the pointer-capture,
  ResizeObserver and object-URL stubs jsdom lacks — without them Radix's Select fails **silently**,
  naming the option it could not find rather than the TypeError that stopped the click). The suite
  is 336 tests over 17 files, mutation-proved 14/15, 21/21, 32/32, 69/71 and 28/29 with all four
  survivors equivalent (the note says why each is, and what the two second rounds found).
  It covers the **surfaces that can change the database most** and the gate
  in front of each: the trail-import review (which selections may be batch-decided, whether
  'select all' really means all, the apply button that stays out of reach until the diff is
  read, and — in `proposal-detail` — the role that decides which feature carries a trail's
  route); the migration page, whose import replaces the database, the media and the Keycloak
  realm and is armed only by typing the host's own name; and the trail editor, where a failed
  load used to leave a live Save button over an empty form. Plus the auth provider and
  `ProtectedRoute`. Four `src/lib/` modules exist only so a large component's arithmetic can
  be tested without rendering it — `trail-import-review.ts`, `geometry-preview.ts`,
  `media-upload.ts`, `staged-media.ts`; the note has the split, what each is worth, and why the
  media upload keeps a component test on top (what is left there is effect **ordering**). It
  deliberately duplicates none of the import semantics `backend/Core/TrailImport/` already
  tests.

- [The licence is per-area, not repo-wide: `app/` is MPL-2.0 while the rest is AGPL](licence-is-per-area-not-repo-wide.md) —
  the root `LICENSE` is the AGPL but only `backend/` and `web/` are under it; `app/` is
  MPL-2.0 because Apple's App Store terms conflict with GPLv3/AGPLv3 section 6, and its
  Exhibit B is deliberately omitted so GPL/AGPL stay available as Secondary Licenses. Every
  file carries an `SPDX-License-Identifier`; generated code, EF migrations and binaries are
  declared in `REUSE.toml` instead because `guard-generated-files.mjs` denies the edit.
  `reuse lint` is the `licensing` CI job. Warns that 196 `.cs` files have a UTF-8 BOM a
  header must go after.
- [`reuse lint` needs no local install — the CI job is a container, and the tag is `5`, not `v5`](reuse-lint-needs-no-install-it-runs-as-a-container.md) —
  the `licensing` job's `fsfe/reuse-action@v5` wraps the `fsfe/reuse` Docker image, so no
  Python, pipx or venv is needed to run the same check locally. `v5` is an Actions ref and
  not an image tag: `docker run fsfe/reuse:v5` exits 125 with `not found`, and the published
  tags are `5`, `5.1.1`, `6`, `6.2.0`, `latest`. Pass `safe.directory` as
  `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_0` / `GIT_CONFIG_VALUE_0` or git refuses the
  bind-mounted checkout and reuse walks `node_modules`, `bin/` and `obj/` instead of asking
  git. It lints the working tree, uncommitted files included. Do not hardcode the file
  count: CLAUDE.md said 1011, the tree measured 1252 on 2026-09-12, and `Missing licenses: 0`
  is the actual check.
- [reuse lint says "not compliant" on an indexed checkout, and licensing is not the reason](reuse-lint-reports-non-compliant-because-of-the-codegraph-socket.md) —
  the container form lints the whole working tree, which on a CodeGraph-indexed checkout
  includes `.codegraph/daemon.sock`. A unix socket cannot be read, `reuse` counts a read error
  as non-compliance, and the run ends in "Unfortunately, your project is not compliant" with
  `Bad licenses: 0`, `Missing licenses: 0` and every file covered. `.codegraph/` is gitignored,
  so GitHub's `licensing` job never sees it and is green — the red is local only. Read the
  `Read errors:` and `Missing licenses:` counters, not the verdict, and to get a real answer
  lint a copy built from `git ls-files` plus `git ls-files --others --exclude-standard`, which
  is exactly the set CI checks out.
- [FluentAssertions 8.x is not free software, and nothing in the build says so](fluentassertions-8-is-not-free-software.md) —
  version 8.0.0 onward is the Xceed Community License, non-commercial only and revocable;
  7.2.0 was the last Apache-2.0 release. `dotnet build` and `dotnet test` say nothing about
  licences: the tell is `<license type="file">` rather than an SPDX expression in the
  package's `.nuspec`. Replaced here by `AwesomeAssertions` (Apache-2.0), which renames the
  namespace in the 96 files that had `using FluentAssertions;`.
- [On Node 26 the whole `web/` test suite fails, and the error names `clear`](node-26-shadows-jsdom-localstorage.md) —
  all 383 tests fail with `Cannot read properties of undefined (reading 'clear')` because
  Node 26 defines a global `localStorage` that is undefined without `--localstorage-file`
  and shadows jsdom's, so `src/test/setup.ts`'s `afterEach` throws for every test. The repo
  pins Node 24 in `web/Dockerfile` and CI. Do not work around it with `--localstorage-file`:
  that store is shared across test files and pollutes `media-upload.test.tsx`. Run it on
  Node 24 instead, with `docker run ... node:24 npm test` or, without docker,
  `npx -y node@24 node_modules/vitest/vitest.mjs run`.
- [Prettier run with no workspace config reads the root .editorconfig and reindents whole files to 4 spaces](prettier-outside-a-workspace-reads-editorconfig.md) —
  `npx prettier --write` or `npx -y prettier` in a place with no `.prettierrc` above it falls
  back to the root `.editorconfig`, whose `indent_size = 4` is meant for C#, and reindents every
  line. `--no-editorconfig` still rewraps at printWidth 80. app/, web/ and site/ now each have
  prettier 3.6.2, a `.prettierrc`, a `.prettierignore` and `npm run format:check` in CI.
  Run the workspace's own `node_modules/prettier`, as `.claude/hooks/format-prettier.mjs`
  does, and keep prettier's output.
- [`git diff --exit-code -- <path>` exits 0 when the path matches NOTHING, so the staleness gate fails open](diff-exit-code-pathspec-fails-open.md) —
  the pathspec is relative to the cwd and git does not complain about one that matches
  nothing, so `git diff --exit-code -- web/src/api/generated` run from inside `web/` passes
  unconditionally while `src/api/generated` reports the real 88-file difference. It fails
  OPEN, so a wrong `cd` turns the generated-client gate into a no-op that reports success.
- [A clean git merge of two client regenerations is not a regenerated client](merged-generated-client-is-not-a-regenerated-one.md) —
  adb0e716 (dashboard) and 70a175a3 (export/import) each regenerated web/src/api/generated. Git merged
  model/index.ts without a conflict but put `adminExportParams` out of orval's alphabetical order, so Jenkins
  failed "the generated API client is stale" while GitHub, build and tests were green. After a merge, rebase or
  cherry-pick that touches generated files, run dotnet build and npm run generate:api, then commit.
  Locally, assert orval is idempotent (regenerate and `diff -rq` against a snapshot) instead
  of diffing against HEAD, which cannot tell "regenerated" from "not yet committed".
- [Docker's `json-file` driver has no time-based retention, so `max-size` never means "7 days"](json-file-has-no-time-retention.md) —
  `max-size`/`max-file` on the `x-logging` anchor in `docker-compose.yml` bound disk, not age:
  a quiet service keeps its oldest line forever under any size cap, and with no `logging:` key
  at all the file grows unbounded. The privacy policy's published "Serverloggar: 7 dagar" (§5,
  both languages) is held by `scripts/container-log-retention.sh` on a daily systemd timer
  (`DEPLOYMENT.md` Part 1 step 9), not by compose — and it fails silently twice over: an
  uninstalled timer deletes nothing while everything looks healthy, and log options are fixed
  at container _create_ time, so `docker compose restart` never applies the caps. Distinct
  from `OBSERVATORY_RETENTION_DAYS`, which is OpenObserve's genuinely time-based retention.
- [A metric attribute called trail_name is flagged as personal data, and so is mail_status](metric-attribute-names-trip-the-retention-guard.md) —
  the GDPR guard at the end of `scripts/observatory-retention.sh` tokenises every metrics stream
  schema field name on `[^a-z0-9]+` and looks each token up in one flat identifier set. `name`,
  `mail` and `subject` are in it, so `trail_name`, `area_name`, `template_name`, `mail_status`,
  `import_session_status` and `user_agent` all warn despite carrying no personal data, while
  `hostname` and `service_name` pass. Do not widen the guard — rename (`delivery_status`,
  `template_key`) or carry no dimension. `MetricAttributeVocabularyTests` reproduces the same
  tokenisation over `Core/Telemetry/MetricTags.Keys` so it fails the build instead of warning on
  the host after deploy; its token set is copied from the script and must be changed in both.
  The same trap bites an OpenTelemetry Collector harder and with nothing checking it at all:
  the stock `host_metrics`/`docker_stats` attributes `device`, `device_major`, `device_minor`,
  `container.name`, `container.image.name` and `host.name` produced 39 flagged fields until
  `observability/otel-hostmetrics.yaml` renamed them to `dev`, `container`, `container_image`
  and a literal `hostname`. Renaming only works for names we own: ~120 fields from the OTel SDK
  and its instrumentation (`telemetry_sdk_name`, `db_system_name`, `network_protocol_name`,
  `dns_question_name`, `db_client_connection_pool_name`, `aspnetcore_user_is_authenticated`)
  warn on the production host with nothing of ours to rename, and the build-time test cannot
  see them because it only reads `MetricTags.Keys`. The `telemetry_sdk_*` ones (82 of 114) are
  now in the script's `INTERNAL` allowlist, which exempts one named field each and is NOT the
  same as widening `IDENT_TOKENS`, which would exempt every field containing the token;
  `INTERNAL` is not duplicated in the test. 32 instrumentation warnings are left standing on
  purpose. Editing the guard needs `bash -n` — it is Python inside a single-quoted
  `python3 -c` block, where one apostrophe in a comment breaks the whole script.
- [OpenObserve OSS has no RBAC, so the ingestion token is the only thing a public credential may be](openobserve-oss-has-no-rbac.md) —
  the `Member` role DEPLOYMENT.md told you to give the ingest account is rejected outright
  ("Custom roles not allowed"), `service_account` is accepted and silently stored as `admin`,
  and Service Accounts are Enterprise-only — every OSS account is a full admin. The only real
  boundary is an account's per-user **passcode** (the "ingestion token" on the Ingestion page,
  already base64 of `user:passcode`) versus its **login password**: measured on v0.92.2 the
  passcode ingests via `_json` and OTLP `v1/logs` but answers 401 on `/_search` and `/users`,
  while the same account's password reads every stream and creates admin users. So
  `EXPO_PUBLIC_OO_LOGS_TOKEN`, `VITE_OO_LOGS_TOKEN` and `OTLP_TOKEN` must all be ingestion
  tokens — a password in a public bundle is full control of the observatory. Passcodes do not
  work on stream-settings routes, which is why `scripts/observatory-retention.sh` needs
  `OBSERVATORY_OPS_*`. Reproducing it: `localhost:5080` fails on rootless podman (IPv4 only,
  use `127.0.0.1`), and `_search` wants microsecond times or returns `invalid time range`.
- [The OpenObserve MCP wants the org id from its URL, not default, and answers 401 when given default](openobserve-mcp-org-is-not-default.md) —
  `mcp__openobserve__StreamList` / `SearchSQL` with `org_id: "default"` return
  `401 Unauthorized Access`, which reads as a bad credential. The MCP URL in `~/.claude.json`
  (`observatory.stigvidd.se/api/3Igh0Ez9tpaLNBgzzVouYA1NyT5/mcp`) fixes the org, so pass
  `org_id: "3Igh0Ez9tpaLNBgzzVouYA1NyT5"`. `OBSERVATORY_ORG=default` is the ingest org, not
  this id. Also: how to investigate mobile app 401s / access denied from logs and traces.
  AUTH_HEADER_REJECTED at session start is the credential: the MCP page prints a passcode
  (`o2oi_…`) that 401s on reads; use the login password, then `/mcp` reconnect. Incident
  timelines: curl `_search?type=traces` on stream `"default"` by `url_path`.
  Staging logs: second MCP server `openobserve-staging`, org `3KeRfxpDWf9Hf2CiVsulKJpHWTL`;
  a staging-only 401 means `mcp@stigvidd.se` is not a member of the staging org.
  A user's hike recording or GPS track went wrong (few points, holes, permission, battery saver):
  `stigvidd_app_events` `hike.recording_*`, then app logs `Hike recording …`, user via trace `enduser_id`.
  `output_format: "csv"` returned empty hits, so use JSON. `okhttp/4.12.0` is the Android app,
  and spans carry no user id. Rule out a restart via `service_service_instance_id` and
  container `start_time`. JwtBearer 401 reasons show only because of the `Information` level
  in appsettings.json.
- [Deleting an OpenObserve stream does not reset it — later ingest never recreates it, and the producer reports success](deleting-an-openobserve-stream-stops-it-being-recreated.md) —
  a metrics stream is created on first ingest, so deleting one reads as reversible. It is not:
  measured on v0.92.2, `DELETE /api/{org}/streams/{name}?type=metrics` returned 200 and the
  name never came back, while the OpenTelemetry Collector still pushing it on a 60s interval
  logged nothing at all and its other 33 streams kept ingesting. Deleting streams to get a
  clean verification run therefore looks exactly like a broken exporter or a bad config —
  recreate the container and its data volume instead. Compounding it, a collector's first
  scrape lands one full `collection_interval` after start, so an empty stream list twenty
  seconds in is normal. Also makes `scripts/observatory-retention.sh` unable to restore what
  was deleted, since it cannot pre-create a stream.
- [An EAS build never sees `app/.env`, and `eas.json` does not say which variables it does see](eas-env-vars-are-not-your-dotenv.md) —
  EAS Build uploads the working tree — uncommitted and untracked files included, since
  `requireCommit` defaults to false — but drops what `.gitignore` drops, and `app/.env` is
  git-ignored, so a cloud build reads only the variables held on EAS
  (`eas env:list --environment preview`); rename an `EXPO_PUBLIC_*` in `app/src/api/` and the
  build silently inlines `undefined` rather than failing. The profiles in `app/eas.json` declare
  no `environment`, so eas-cli infers it — store distribution to `production`, a
  `developmentClient` profile to `development`, everything else to `preview`. `eas update` is
  the real trap: without `--environment` it bundles from your **local `.env`** and pushes a
  laptop's LAN address over the air, and it prompts only from SDK 55 up. Locally `.env.local`
  beats `.env`, and a variable marked SENSITIVE on EAS is still inlined into the APK/IPA.
- [Moving the admin off the apex touches four couplings, and only two are in this repo](moving-the-admin-off-the-apex.md) —
  the public site (`site/`) owns `${SITE_DOMAIN}` (the apex) and the admin (`web/`) moved to
  `${WEB_DOMAIN}` = `admin.stigvidd.se`. What breaks is not the split but the hostname: the
  API's CORS `WithOrigins` list in `CorsExtensions.cs` is literal and **no test covers it** (the
  integration suite boots as Development, which reflects any origin, so the production branch
  runs nowhere); Keycloak's `stigvidd-admin` **Web Origins** exist only in the running
  Keycloak, since `keycloak/` has no realm export — and it is Web Origins, NOT redirect URIs,
  because the admin logs in with the Direct Access Grant (a cross-origin `fetch` POST to the
  token endpoint, no redirect flow at all), so a stale one is a CORS error and a login that
  never completes, never `invalid_redirect_uri`; the three legal-page URLs are compiled
  into the app (`app/src/constants/constants.ts`), which is why the SITE takes the apex; and
  both `proxy/Caddyfile` and `proxy/Caddyfile.app` need the block, with `${SITE_DOMAIN:?}`
  required because an empty Caddy site address makes Caddy refuse its whole config. DNS, then
  Keycloak, then deploy.
- [Anything in a `public/` folder is already live — an HTML comment never gated it](web-public-is-already-live.md) —
  the bundler copies `publicDir` verbatim into `dist/`, that project's `Dockerfile` copies `dist/`
  into nginx and Jenkins pushes it, so a draft parked in `site/public/` or `web/public/` is
  published by the next merge to
  `main` with no route, no config and nothing excluding it — the `FÅR INTE DEPLOYAS FÖRRÄN`
  comments on the legal pages gated nothing and shipped inside the served HTML. Do not go looking
  in `.dockerignore`, the build config, the `Jenkinsfile` or `proxy/Caddyfile` for the thing
  holding a public/ page back; there isn't one. They are files, not routes: link them with a plain
  `<a>` (react-router `<Link>` renders `NotFoundPage`), the trailing slash matters because they
  are directories, and nginx's default `absolute_redirect on` made that 301 downgrade TLS
  visitors to http until both `site/nginx.conf` and `web/nginx.conf` set `absolute_redirect off`.
  The three legal pages now live in `site/public/`, served by the apex domain; the admin links
  them as absolute URLs.
- [Loading mod_spatialite puts the system libjpeg 8 under Magick.NET, and only a full round-trip preload pins it](magick-jpeg-collides-with-mod-spatialite.md) —
  on Linux `sqlite3_load_extension` dlopens `mod_spatialite` with **RTLD_GLOBAL**, pulling
  libgeotiff -> libtiff -> `libjpeg.so.8` into the global namespace, where it interposes the
  JPEG symbols `Magick.Native-Q8-x64.dll.so` exports but links statically — so the integration
  suite dies as `Wrong JPEG library version: library is 80, caller expects 62`, as
  `JPEG parameter struct mismatch: library thinks size is 101, caller expects 0`, or as a
  `double free or corruption (fasttop)` SIGABRT (exit 134) reporting 0 failed tests (that
  abort has a second, racy cause — see mod-spatialite-unload-race). The JPEG collision is not
  a race; it reproduces deterministically in `mcr.microsoft.com/dotnet/sdk:10.0`. The fix is
  `Tests/IntegrationTests/MagickPreload.cs`, a `[ModuleInitializer]` that binds the symbols
  before any `SqliteConnection` opens — but binding is lazy and **per-symbol**, so an
  encode-only preload silently fixes only part of it (8 failures -> 5) and it must round-trip
  encode -> EXIF APP1 marker (`jpeg_write_marker`, via `TestImages.JpegWithGps`) -> decode
  (`ImageProcessingService.Process`, which is why an imageless AddTrail test 500s). Production
  on PostGIS/Npgsql never loads the extension and is unaffected.
- [Closing the last SQLite connection unloads mod_spatialite, and a parallel test class loading it again aborts the process](mod-spatialite-unload-race.md) —
  on Linux the integration suite intermittently dies as `double free or corruption (fasttop)`,
  exit 134, 0 failed tests, a few seconds in. Every test class's `SeedDatabase()` calls
  `EnsureDeleted()`, which on in-memory SQLite closes and reopens the connection; the close's
  `sqlite3_close_v2` dlcloses mod_spatialite, and when the refcount hits zero it races another
  class's `sqlite3_load_extension` (both threads seen in a `dotnet-dump` of the crash). Fixed in
  `Tests/IntegrationTests/SqliteProvider.cs` by a never-freed `NativeLibrary.TryLoad("mod_spatialite.so")`
  that pins it for the process. 3/6 aborts before, 0/10 after, in `mcr.microsoft.com/dotnet/sdk:10.0`
  at 4 CPUs with solution-level `dotnet test --no-build`; the integration project alone rarely hits it.
  The pin only lowered the rate; the remaining cause is mod-spatialite-close-frees-libxml2.
- [mod_spatialite frees libxml2's global state on every connection close, so parallel SQLite closes abort the test host](mod-spatialite-close-frees-libxml2.md) —
  on Linux the integration suite still died as `double free or corruption (fasttop)`, exit 134,
  Zero tests ran, with the `SqliteProvider.cs` pin in place. gdb shows `sqlite3_close` ->
  `sqlite3LeaveMutexAndCloseZombie` -> mod_spatialite cleanup -> `xmlCleanupParser()` -> libxml2
  `free` -> abort, racing another test class's `EnsureDeleted()` close/open. Fixed by
  `Tests/IntegrationTests/SerializedSqliteConnection.cs`, a `SqliteConnection` whose `Open()`/`Close()`
  share one lock, and `WebApplicationFactory.cs` disposing every connection it made
  (`WithWebHostBuilder` reruns `ConfigureWebHost`). Also: `DOTNET_DbgEnableMiniDump` turns this
  abort into a hang (libproj atfork handler deadlocks the createdump fork); use `gdb -p` with
  `--cap-add SYS_PTRACE` instead.
- [Android fetch has no timeout, and a failed Keycloak refresh used to hand out the expired token, so the app showed Inte inloggad while the drawer said Logga ut](android-fetch-no-timeout-stale-token-401.md) —
  app logged out / session lost / 401 / spinner mid-hike on Android only. RN's `OkHttpClientProvider.kt`
  sets connect/read/writeTimeout(0), so a hung refresh stalled the shared `refreshPromise` in
  `app/src/services/keycloak-auth.ts`, and `getValidAccessToken` then returned the stale `accessToken`
  -> API 401 -> `ErrorView` "Inte inloggad" with `userAtom` still set. Fixed with `withTimeout`,
  `SessionUnavailableError`, `handleUnauthorized` + `SessionRecovery`, `withUnauthorizedRetry` on the
  hike save, and a "Logga in igen" button. "Stäng alla" does not kill a recording process; use
  `dumpsys activity exit-info` when logcat has rolled over. Follow-up: every app API call goes
  through `apiFetch` (30 s, uploads 120 s), and the web admin's identical stale-token bug is fixed.
- [The proxy publishes every `*_DOMAIN` as a network alias, so a stack pointed at another environment's service swallows its own request](proxy-aliases-shadow-public-hostnames.md) —
  deploying a partial/staging stack, or any compose stack that borrows another environment's
  Keycloak, OpenObserve or mail server: `docker-compose.yml`'s `proxy` service aliases
  `${WEB_DOMAIN}`, `${API_DOMAIN}`, `${MEDIA_DOMAIN}`, `${AUTH_DOMAIN}` and
  `${OBSERVATORY_DOMAIN}` onto itself on the `public` network, deliberately, so in-stack
  calls to `https://auth.<domain>` hit Caddy instead of hairpinning. The alias is
  unconditional, so setting `AUTH_DOMAIN=auth.stigvidd.se` on a stack that runs no
  `keycloak` makes THAT stack own production's hostname internally: the API's calls 502 or
  fail to connect while every value looks right, and `curl` from the host works because the
  host is not on the docker network. Test with
  `docker compose exec api getent hosts auth.stigvidd.se` — a `10.x` answer is the alias.
  `*_DOMAIN` means "names this proxy serves", never "names this stack talks to"; reach other
  environments through `KEYCLOAK_URL`/`OTLP_ENDPOINT`, which are not aliased. Paired with
  `proxy/Caddyfile.app` and `CADDYFILE=/etc/caddy/Caddyfile.app`, because Caddy has no
  conditionals and an empty site address makes it reject its entire config.
- [`docker compose up -d` cannot work on a fresh checkout, and the second blocker reports a certificate rather than a missing directory](compose-up-needs-two-hand-carried-things-that-are-not-in-the-repo.md) —
  before trying to verify anything with `docker compose up -d` / `/readyz`, or when `db`
  restart-loops on `could not load server certificate file "/etc/postgresql/certs/server.crt"`:
  the stack needs BOTH the gitignored `.env` (or `--env-file ci/build.env` for anything that
  only has to interpolate, which is enough to validate a compose edit and to `build api`) and
  the hand-carried `./db-certs` bind mount. A bind mount of a missing host path is silently
  empty, so `docker ps` shows `Up Less than a second (starting)` forever and nothing names
  `./db-certs`. Includes what to run instead for a migration: a bare `postgis/postgis` container
  plus `dotnet ef database update --connection …`, and a rollback/re-apply to exercise a
  backfill `migrationBuilder.Sql`, which no test reaches because the suites use `EnsureCreated`.
- [An Authorize policy name that `AddPolicy` never registered is a 500 at request time, not a startup error](authorize-policy-names-are-unchecked-strings.md) —
  Policy names are unchecked strings resolved per request, so `Authorize(Policy = "X")` naming a
  policy `Program.cs` never registered throws `InvalidOperationException` in
  `AuthorizationMiddleware` and returns **500 instead of 401/403**, with nothing failing at build
  or startup. Renaming a policy is a three-place edit: `AddPolicy`, every `Authorize` attribute,
  and the `data.Policy == "..."` literal in `EndpointAuthorizationTests` — which on a miss reports
  only "expected a collection with 37 item(s), but found an empty collection". Assert **403** for
  a signed-in non-admin, not merely "not 200": an unregistered policy fails to return 200 too.
  A test project that does not compile hides all of it.
- [Adding an anonymous or admin endpoint fails a test that names neither your endpoint nor your file](new-endpoint-must-be-added-to-the-authorization-allowlist.md) —
  adding a controller action with `[AllowAnonymous]` or the `"Admin"` policy, or debugging a
  red `EndpointAuthorizationTests` / `AnonymousEndpoints_ShouldBeExactlyTheApprovedOnes` /
  `BeEquivalentTo` collection diff: `Tests/IntegrationTests/Authorization/EndpointAuthorizationTests.cs`
  pins the COMPLETE anonymous and admin endpoint lists as `string[]` literals and compares them
  against the running host's endpoint data source, so a new route turns the suite red with a
  failure pointing at a file your change never touched. Add `"<METHOD> /api/v1/<Controller>/<route>"`
  to the right array, controller cased as the class. The `add-an-endpoint` skill's Step 3 and
  Step 4 do not mention this existing test needs editing.
- [The email-verification gate is one Keycloak flag, because the app's login never passes through this API](verification-gate-lives-in-keycloak-not-the-api.md) —
  adding, changing or debugging new-user registration, email verification, or why an
  unverified user can still log in: the app does the Keycloak Direct Access Grant straight
  against Keycloak's token endpoint, so no `[Authorize]`, middleware or controller in
  `backend/` is ever in the login path. The whole gate is `Enabled = false` in
  `KeycloakAdminRepository.CreateUserAsync`, lifted by `ActivateVerifiedUserAsync`;
  `User.EmailVerifiedAt` records it but enforces nothing. Keycloak's own `VERIFY_EMAIL`
  required action was rejected because the realm is not in this repo. Keycloak answers a
  disabled account with the SAME 400 `invalid_grant` as a wrong password, differing only in
  `error_description`, so `AccountNotVerifiedError` reads the body — and because it extends
  `InvalidCredentialsError`, a screen testing the broader class first swallows it with every
  test still green. Mail scanners follow the `GET` link before the human, so
  `AlreadyVerified` is a success.
- [A password reset does not end existing sessions, and the SDK gives you no way to make it](password-reset-does-not-end-existing-sessions.md) —
  implementing, reviewing or promising anything about password reset, session revocation or
  signing other devices out: `PasswordResetService.ResetAsync` changes the password in
  Keycloak but revokes nothing, so an already signed-in session survives it — and the app
  holds a long-lived **offline** refresh token (`offline_access`), which is deliberately not
  bound to the SSO session and so does not time out on its own. Checked against the shipped
  assembly: `IKeycloakUserClient` in Keycloak.AuthServices.Sdk 3.0.0 exposes no logout, no
  session, no consent member and no generic request seam, so none of the three Admin API
  routes that would work is reachable without a hand-rolled `HttpClient`. `/users/{id}/logout`
  alone does NOT kill offline sessions, and the admin service account may lack the
  `view-clients` role the full three-call form needs — so any attempt must be best-effort and
  never fatal to the reset itself.
- [The Keycloak realm came from appsettings.json, not compose — and one `Keycloak:realm` feeds both authentication and the admin client](keycloak-realm-lives-in-appsettings-not-compose.md) —
  changing the Keycloak realm, or pointing a second environment at the same Keycloak:
  `appsettings.json` pins `"realm": "stigvidd"` in BOTH the `Keycloak` and
  `KeycloakAdminClient` sections and compose overrode only `auth-server-url`, so the realm
  was the one Keycloak setting needing a committed-file edit. Now
  `Keycloak__realm`/`KeycloakAdminClient__realm` come from `${KEYCLOAK_REALM:-stigvidd}`.
  Set both: `AddKeycloakWebApiAuthentication` binds the `Keycloak` section for token
  validation, and `KeycloakAdminRepository.cs:26` reads `Keycloak:realm` too — that section,
  NOT `KeycloakAdminClient`'s — while minting its token against `KeycloakAdminClient`. Set
  one only and tokens validate against one realm while registration, forgot-password and
  admin provisioning hit another, with no startup error: a runtime 404/401 from the Admin
  API. Sign-in works but every `[Authorize]` call returns 401 means the SPA's
  `VITE_OIDC_REALM` (a build arg, baked into the bundle) drifted from the API's env. Because
  that value is already `stigvidd` in production and `stigvidd-staging` in staging, it also
  doubles as a free signal for a staging indicator/banner in the web admin UI — see
  `web/src/config/environment.ts`'s `isStagingRealm`, which needs no new `VITE_*` build arg.
- [A markdown backtick reads as shell command substitution, so _documenting_ a dev server trips `guard-long-running`](backticks-in-prose-trip-the-long-running-guard.md) —
  writing a note, a skill or any .claude/ or docs/ file that NAMES a guarded command: a
  heredoc whose body mentions a dev server in markdown inline code is DENIED by
  guard-long-running.mjs even though nothing is being run. `commandsIn()` in
  .claude/hooks/lib.mjs starts a new command segment at every backtick, newline, `(` and
  `{`, because a backtick is real command substitution — and it sees one flat string with no
  concept of a heredoc, so the body is scanned like code. The tell is that the quoted
  "command" in the denial contains prose. Quoting does not help the way the hook's own
  self-test (`echo 'do not docker compose up here'` is allowed) suggests: that passes only
  because quoted spans are consumed first, and `<<'EOF'` quotes the body for bash, not for
  the splitter. Write the file with the Write tool instead of a heredoc. Not only
  guard-long-running: `commandsIn` is shared library code, so every Bash guard sees the same
  segments — measured, a plan file whose prose named `dotnet ef migrations remove` in inline
  code was denied by guard-build-commands.mjs for `dotnet ef` without `--project`, and
  `dotnet test` without ConnectionStrings__StigVidd is deniable from prose the same way. That
  denial is harder to spot, because it reads as helpful advice about a command you never ran.
- [A jotai-tanstack-query atom builds its own QueryClient unless `queryClientAtom` is seeded](jotai-query-atom-builds-its-own-queryclient.md) —
  a jest suite in `app/` that mounts anything reading `stigviddUserAtom` (via `ShareHikeModal`,
  `HikeDetails`) passes and then refuses to exit: "Jest did not exit one second after the test
  run has completed", for 300 s, with `--detectOpenHandles` reporting nothing. `atomWithQuery`
  falls back to a `new QueryClient()` of its own when `queryClientAtom` is unset, and that
  default five-minute `gcTime` timer holds Node's event loop open. `src/app/_layout.tsx` seeds
  the atom; `src/test/render.tsx` now does too. Running the whole suite hides it as
  "A worker process has failed to exit gracefully". A component with its own client, as `RootLayout`, is handed to
  `rememberQueryClient` by its test (`_layout.test.tsx`).
- [React Query notifies only about result fields read during render, so a test probe reads stale `data`](react-query-tracked-props.md) —
  a `useQuery` result is a Proxy (`trackResult` in `@tanstack/query-core`) and the observer
  re-renders only for fields read _during_ render. A test probe that assigns the whole result
  and reads `.data`, `isSuccess` or `staleTime` in the assertions afterwards never re-renders
  on a data-only change — `queryClient.getQueryData` holds the new value while the probe holds
  the old one, with no error and no failing `act`, so a `waitFor` on it just times out.
  Reading _nothing_ is safe and reading one field is not, and the first `pending -> success`
  transition always lands, so it only bites on a later `setQueryData` or refetch.
  `renderWithProviders` sets `notifyOnChangeProps: "all"` to switch the whole optimisation off
  in tests; never set it on the hook.
- [react-native-svg redraws the whole drawing for each frame in which one part of it moves](react-native-svg-redraws-the-whole-drawing-per-animated-frame.md) —
  A janky or stuttering SVG animation in the app: animating a Circle or Path inside an Svg with useAnimatedProps and
  withRepeat invalidates the full bitmap every frame. An endless pulse stayed jerky even as an Animated.View over the
  drawing, so own-trail/walking-dot.tsx has none.
- [In app/ jest tests style is assertable and geometry is not: `onLayout` never fires](app-component-testing-what-layout-can-be-asserted.md) —
  testing design, layout or position in `app/`: `jest-expo` runs no Yoga, so `onLayout` and
  `measure()` give nothing; px position, size and overlap come from `measureLayout` in `app/src/test/layout.ts` (yoga-layout) —
  but `toHaveStyle` over `flex`, `gap`, `maxWidth`, `borderRadius` tokens, `numberOfLines` and
  theme colours (pass `theme: AppDarkTheme` to `renderWithProviders`) catches the rules those
  bugs actually live in. Also: react-native-paper puts your `style` on derived testIDs —
  `<Button testID="x">` layout on `x-container-outer-layer`, colour on `x-container`,
  `<Dialog testID="x">` on `x-surface` — and `@expo/vector-icons` is mocked as `icon-<name>`.
  Also covers driving the tree: press and type with `userEvent`, wait with `findBy*` (about 1 ms, the
  old 900 ms figure is gone), `settle()` and `drainTimers()` for the rest; `Platform.OS` is
  `"ios"` under jest-expo, so an Android branch (SelectInput rows vs the iOS Picker) needs an
  override; and an ESM-only package missing from `transformIgnorePatterns` fails as
  `SyntaxError: Cannot use import statement outside a module` pointing at your test file.
  And a component that measures itself renders nothing: `measureInWindow` never calls back, so
  a popover positioned off an anchor never opens — `src/test/measure.tsx` stubs it, while an
  `onLayout` handler can just be fired with `fireEvent(el, "layout", ...)`.
  Two blind spots and their fixes: a raw string under a non-`Text` host (what
  `{list.length && <X/>}` renders when the list is empty) is a red box on a device and invisible
  to `queryByText` — `jest.after-env.js` now fails any test whose tree contains one; and a
  dismissed Paper `Dialog` lingers through its 220 ms exit animation, so `renderWithProviders`
  scales Paper's animations to zero and a `waitFor` makes "the dialog closed" assertable.
  Plus: react-hook-form's `field.onChange` returns a promise, so a _synchronous_ `act()` around a
  hand-called `onChange` drops the update — it needs `await act(async () => {...})`.
  Plus: an _empty_ `<Text />` is the mirror case the guard misses — invisible to every query,
  but still a `gap` slot on the device; and Paper's own `<Icon source="x">` is hidden from
  accessibility, so `queryByTestId("icon-x")` needs `{ includeHiddenElements: true }` or an
  "icon is absent" assertion passes whether it renders or not.
  And two ways a _passing_ suite hangs the run: a hook whose own `gcTime` beats the client's
  `gcTime: 0` (`useTrails` asks for 24 h — `jest.after-env.js` now disposes every client), and
  a fetch left in flight, which clearing the client does not dispose — resolve the promise
  before the test returns.
  Plus two more the environment settles for you: a `Platform.select` inside a
  `StyleSheet.create` resolves at import, so flipping `Platform.OS` later cannot reach it; and
  `getByTestId(x).parent` is a composite fiber, which `toHaveStyle` refuses — give the wrapper
  its own `testID`.
- [A retention clock must not be a column that everything writes, or redaction resets it](a-retention-clock-must-not-be-a-column-everything-writes.md) —
  `MailOutboxRetentionService` clears a settled row's body after 24 hours and deletes the row
  after 30 days, and both rules need "when did this settle". `LastUpdatedAt` is the wrong
  answer in a way nothing reports: seven methods in `MailOutboxRepository` already write it,
  so a redaction keyed on it pushes that row's own delete date out by the full retention
  period every time it fires — redacted on schedule, then never deleted, the two rules
  fighting over one column. Hence `SettledAt`, with three obligations that are each a
  separate bug: stamp it only on `MarkFailedAsync`'s parking branch and never the transient
  one, null it in `RequeueAsync` beside `SentAt` or a re-failed row is deleted early, and
  **backfill it in the migration** or every row that already existed matches nothing and
  lives forever — which no test catches, because no suite applies a migration. Generally: a
  timestamp that is a retention clock must be written by exactly the transition it names.
- [An in-memory queue is safe in front of a database journal only if you write-then-signal, re-signal on boot, and claim in the database](in-memory-queue-in-front-of-a-database-journal.md) —
  The mail outbox triggers on a `Channel<int>` but keeps `OutboxEmails` as the truth, so a
  lost signal costs latency and never a mail. Three rules make that safe and each has a
  mutation-checked test: commit the row **before** putting its id on the channel; on every
  start move `Sending` rows back to `Pending` and re-signal **every** `Pending` id, including
  ones whose backoff has not expired (filtering that sweep by `NextAttemptAt <= now` is the
  easy mistake and strands them until the next restart); and claim by a `Pending` -> `Sending`
  transition in the database so a duplicate signal is a no-op rather than a second send. The
  retry `Task.Delay` is deliberately best-effort — killing the API mid-backoff must still
  deliver, which is the test that separates this from a polling loop. Unlike
  `TrailImportAnalysisQueue`, whose work may legitimately be lost on restart.
- [Seed an operator-editable table with `InsertData`, never `HasData`](mail-templates-seeded-with-insertdata.md) —
  `HasData` does not mean "insert once": it declares the rows as part of the EF model, so a
  later unrelated migration scaffolds `UpdateData` that silently reverts an operator's edit to
  a `MailTemplates` row — months after the seed, which is what makes it hard to attribute. Use
  hand-written `migrationBuilder.InsertData` in the scaffolded migration body (only
  `*ModelSnapshot.cs` and `*.Designer.cs` are denied; a migration body is merely warned), and
  **omit the `Id`** so the identity sequence stays ahead of the data. Cost: no test applies a
  migration, so fixtures seed their own templates — which is better test hygiene anyway.
  `HasData` stays right for lookup tables nobody edits.
- [A guard denies the whole Bash call, so a file written earlier in that same call never exists](a-denied-bash-call-runs-nothing-including-the-file-write.md) —
  A PreToolUse deny rejects the **tool call**, not the offending segment, so a heredoc writing
  a file in the same call silently does not run — and the denial message mentions only the
  command it objected to. Measured: a new unit-test file was lost this way and the suite then
  reported 1104 passed, green about a project missing the ten tests just "written", because a
  missing test file fails nothing. Caught only by filtering to the class and seeing
  `Zero tests ran`. So never combine a file write with a command a guard might refuse, and
  after adding tests check that the **total moved** (1104 -> 1114) rather than trusting
  "Passed!". Also generalises [[backticks-in-prose-trip-the-long-running-guard]] to every
  guard, not just the dev-server one: prose describing a guarded command trips it too.
- [A global query filter DOES reach `t.Reviews!.Average(...)`, and `IgnoreQueryFilters` takes a list](query-filter-reaches-navigation-aggregates.md) —
  Measured before the moderation work leaned on it: a global filter on `Review` reaches
  inside the navigation even though the eight trail-rating averages are built by the caller
  as an `Expression` and the repository only plugs them into its `Select`. Holds on EF
  InMemory and SQLite, and in both shapes — the selector-only ones and the popularity
  ranking's `let` that an `orderby` reads. So one filter covers all eight and a later
  projection inherits it. Two traps: EF 10.0.9 has the named `HasQueryFilter("Name", ...)`
  overload but dropping it takes a **collection**, `IgnoreQueryFilters(["Moderation"])`; and
  `IgnoreQueryFilters` applies to a **query**, not an entity, which matters where
  `ReviewRepository.UserReviews` is a subquery feeding `Contains` against `ReviewImages` —
  miss it and account deletion silently stops cleaning hidden reviews' files off WebDAV.
- [The app type check is green locally only because the gitignored expo-env.d.ts pulls in Node's types](app-typecheck-green-locally-because-of-expo-env.md) —
  `app/tsconfig.json` includes `expo-env.d.ts` and `.expo/types`, which Expo generates and git
  ignores; `expo/types` brings Node's typings, so `npm run typecheck` / `tsc --noEmit` passes on a
  dev box and fails on CI's fresh checkout with `TS2304: Cannot find name 'global'` and a `TS2345`
  on `setImmediate(resolve)` in `logger.test.ts`. Fixed by adding `"node"` to `compilerOptions.types`;
  to reproduce CI, type-check without those two gitignored files.
- [A hosted service running in the integration test host races SeedDatabase, and the failures land on unrelated tests](background-service-races-seeddatabase.md) —
  Integration tests failing with `SQLite Error 1: 'no such table: …'` or `database is locked`, a
  **different set each run** or only on a slow Jenkins machine: a `BackgroundService` queries the
  shared in-memory SQLite connection while `StigViddWebApplicationFactory.SeedDatabase()` drops and
  recreates the tables. `WebApplicationFactory` removes every hosted service of the API assembly and
  `WebApplicationFactoryTests` guards it, so no background work runs by itself in an integration test.
- [A ban is read-only and global; a block is one-way and silent. Two features, one word](ban-is-read-only-block-is-per-viewer.md) —
  A **ban** is a moderator's: an unlifted `UserBan` row **is** the
  gate (one row per ban, so the history survives; a second active ban is a 409), Keycloak is deliberately untouched (disabling the user bars sign-in, and is what
  Keycloak also answers for an unverified account, so the app would send a banned user to the
  verify-email dead end). It is enforced by one global filter, `BannedUserWriteFilter`, which
  refuses every non-GET unless the endpoint carries `[AllowWhenBanned]` — the default is
  refusal, so a new write endpoint fails closed, and `BannedUserWriteTests` pins the marked
  list. A **block** is a user's, and it is **one-way and silent**: `UserBlock` hides the blocked
  person from the blocker only, nothing is refused and nothing is deleted — the friendship and
  the shared walks stay, because removing them is what the blocked person would notice. A
  one-way block with a visible refusal would tell them outright, so silence is forced, not
  decorative. It is applied in seven of the blocker's reads (trail reviews, trail obstacles,
  solved votes, friend search, friends list, incoming and outgoing requests, shared walks — the
  share filter checks the **sharer** only, so a mutual friend's reshare of a blocked owner's walk
  still arrives, matching its push) plus one chokepoint: `SendToUserAsync` takes `fromUserIdentifier` and `ExpoPushService`
  drops the push when the recipient blocked that sender, failing open on a lookup error.
  `GetHiddenUserIdsForReadAsync` is the single source, empty for a signed-out reader
  and empty on failure. Rating averages deliberately do not move and solved votes still count
  towards the three that close a report. The trap: `[AllowAnonymous]` still authenticates when a
  token is sent, so `getReviewsByTrailIdentifier` and `getTrailObstaclesByTrailIdentifier` in
  `app/src/api/` must send one or the filter silently does nothing; `endpoint-contract.test.ts`
  pins that with a third auth kind, `"optional"`.
- [EF cannot Concat, OrderBy or aggregate through a constructor projection, and EF InMemory hides all three](ef-cannot-filter-or-order-through-a-constructor-projection.md) —
  Projecting three sources into one shared record and then filtering/paging that record fails
  on real SQL in three separate ways, each hidden behind the previous one's fix: `Concat` gives
  `Unable to translate set operation after client projection has been applied`, `Sum` and
  `OrderBy` over a projected member do not translate (EF does **not** simplify
  `new Record(...).SizeBytes` to the column), and `Where` translates for `m.Width >= 800` but
  **not** for `m.ImageUrl.ToLower().EndsWith(x)` — so a dimension filter works and the format
  filter beside it does not. `Tests/UnitTests` is EF InMemory and passes all six forms, and the
  repository's own catch turns the failure into a 500 with an empty `Value`, so 13 green unit
  tests sat on an endpoint that could not serve one filtered request. Fix: filter the **entity**
  through a shared `IMediaImage` interface (a generic `Expression<Func<T,bool>>` over it does
  translate), project afterwards, merge/order/page in memory. Also here: why `format=jpeg` must
  match both `.jpeg` and `.jpg`, and why adding `[ProducesResponseType(400)]` silently deletes
  the 200 response — and its schemas — from the OpenAPI document.
  Re-measured since: moving one OrderBy onto the projection leaves **1491 unit tests green and
  30 integration tests red**. Also records why the SQL-side rewrite was declined (3 round trips
  become 8; needs a Page cap and a Postgres `SUM(bigint) -> numeric` check first), and two
  filters of the same shape — an OwnerType validated `OrdinalIgnoreCase` but consumed
  case-sensitively (200 with an empty library), and an unbounded `Page` whose `int` arithmetic
  wraps so every page number serves page 1 with `hasMore` true.
- [Attaching a child validator to a nullable property has no clean form here, and the two obvious ones each fail differently](fluentvalidation-child-validator-on-a-nullable-property.md) —
  Sharing one FluentValidation ruleset between a `[FromQuery]` model and a nullable body
  property, the way `MediaFilterValidator` serves both `MediaLibraryQuery` and
  `CreateMediaReprocessJobRequest.Filter`. `Include` works across inheritance because
  `IValidator<in T>` is contravariant, but `SetValidator` on a `MediaFilter?` wants
  `IValidator<MediaFilter?>` and fails with **CS8620 ... due to differences in the nullability
  of reference types**. All three obvious fixes are closed: the null-forgiving operator is
  banned by CLAUDE.md, `AbstractValidator<MediaFilter?>` trips `WarningsAsErrors=nullable`, and
  `Transform` gives **CS0103: The name 'Transform' does not exist** because it was removed in
  FluentValidation 12 (Core.csproj pins 12.1.1) while most guidance online still recommends it.
  What works is forwarding the child's failures from a `Custom` rule with `context.AddFailure`.
  Also why the ruleset is shared at all: `format=wepb` used to be a precise 400 on GET
  /api/v1/admin/media and "No images match that filter." on POST /api/v1/admin/media/reprocess.
- [A media file is shared by many image rows, so deleting the old file of one row breaks the others](media-files-are-shared-by-many-image-rows.md) —
  ImageUrl is not unique: mock/*.jpg placeholders are shared by ~110 TrailImages rows each, real
  photos by a few, and HikeImages/ReviewImages/CityAreas/TrailSymbolImage may point at the same
  path, sometimes with a leading slash. The batch media reprocess (MediaReprocessDispatcher,
  MarkSucceededAsync, DeleteFileAsync) repointed one row and deleted the shared file:
  DownloadFileAsync 404, ~700 failed, and broken images on media.stigvidd.se. Check references before
  any WebDAV delete. A reprocessed placeholder must stay under mock/, or isMockImage drops the
  "Example image" badge (TargetDirectory).
- [vi.useFakeTimers() leaves a web component stuck on its first render, so drive polls by capturing setInterval](fake-timers-stall-react-state-in-web-tests.md) —
  Vitest fake timers plus advanceTimersByTimeAsync left media-reprocess-jobs.tsx on "Loading…"
  after its mocked getMediaReprocessJobs promise resolved; it looks like mockResolvedValueOnce /
  mockReturnValue ordering, but it is not. Use vi.spyOn(globalThis, "setInterval") to capture the
  poll callback and call it by hand after screen.findByText. Also: a negative queryByText
  assertion after resolving a deferred promise passes vacuously without act(), so race tests
  need act.
- [Keycloak's syslog handler resolves the collector once — absent at start or restarted later, it gets nothing until Keycloak restarts](keycloak-syslog-resolves-the-collector-once.md) —
  KC_LOG_SYSLOG_ENDPOINT by name (authevents:5140) is resolved when the JBoss LogManager SyslogHandler
  is built. Keycloak 26.1 started without the authevents collector logs "LogManager error of
  type OPEN_FAILURE: Failed to create syslog handler" / UnknownHostException and sends nothing
  for the life of the container; a collector restart or recreate comes back on a new IP and
  delivery to keycloak_events stops silently. Sign-in is unaffected, so the only symptom is an
  empty stream. Fixed by an IP literal: the authlog network (internal, /29 from
  AUTH_EVENTS_NET_PREFIX, default 10.213.47) pins keycloak at .2 and the collector at .3, so
  Keycloak reconnects by itself and a collector recreate loses only ~2 events; the receiver
  binds that address only. Cost: a fixed subnet on every host, keycloak's up fails on overlap.
- [Keycloak 26.1 syslog puts a BOM before the JSON, the logger name in MSGID, and has no octet-counting option](keycloak-26-1-syslog-wire-format.md) —
  measured `log-syslog-*` option names for the pinned quay.io/keycloak/keycloak:26.1 (26.1.5):
  endpoint, protocol, output json, level, type, max-length (2048 default), no counting-framing,
  so the OTel syslog receiver keeps enable_octet_counting false. MSGID carries the logger
  org.keycloak.events (attributes msg_id); a UTF-8 BOM before the JSON makes OTTL ParseJSON fail
  with "invalid character 'ï'"; ParseKeyValue honours Keycloak's escaped quotes in username;
  userId is the string "null" for user_not_found; unset handler prints a harmless UNAVAILABLE
  WARNING; jboss-logging listener keys success-level / error-level via KC_SPI_EVENTS_LISTENER_*.
- [The @stigvidd.se catch-all also takes real mailboxes' mail unless each has an alias to itself](mail-catch-all-swallows-real-mailboxes.md) —
  docker-mailserver (`mailserver` in docker-compose.yml) has a catch-all alias `@stigvidd.se
  info@stigvidd.se` in the host's git-ignored `mail-config/postfix-virtual.cf`. Postfix applies
  `virtual_alias_maps` before mailbox delivery, so a new mailbox added with `setup email add`
  quietly sends its mail to info@ unless you also run `setup alias add X X` (a self-alias, as
  `no-reply@` has). Shows in `setup debug show-mail-logs` as `to=<info@…>, orig_to=<X>`.
  DEPLOYMENT.md Part 1 step 6; also affects SPOOF_PROTECTION sender ownership.
- [A best-effort mail is silently absent in the integration tests, so an assertion that it was not sent passes whatever the code does](best-effort-mail-is-silently-absent-in-integration-tests.md) —
  Mail templates (welcome, verify-email, reset-password) arrive by migration InsertData, but the
  IntegrationTests schema is EnsureCreated, so no template exists unless the test seeds one.
  EnqueueAsync then fails with an unknown key, and a best-effort sender (WelcomeMailService) logs it
  and swallows it, so no OutboxEmails row is ever written and "not sent" / SingleOrDefault assertions
  are vacuous. Seed the template; assert 0 before and 1 after; plant the send in the wrong place
  (prove-it-bites) to see it bite.
- [On iOS the image picker hands back HEIC, so a JPEG-only check rejects nearly every iPhone photo](ios-image-picker-returns-heic-not-jpeg.md) —
  expo-image-picker launchImageLibraryAsync returns mimeType image/heic on iPhone; a check for image/jpeg in
  add-review-images.tsx showed "Endast JPG-bilder är tillåtna" / "Only JPG images are allowed" (jpgOnly) and
  blocked review image upload on iOS only. resizeImage (expo-image-manipulator, SaveFormat.JPEG) already
  re-encodes every pick, so check the uploaded output, never the source format.
- [Umeå kommun's trail export is not shaped like Borås's, and one MultiLineString used to fail the whole import](umea-trail-export-differs-from-boras.md) —
  vandringsleder.geojson has MultiLineString geometry, no id, length in langd (integer metres, 0 = unmeasured) instead of
  sparlangd. SourceFeatureReader threw InvalidOperationException on a MultiLineString and TrailImportAnalysisService marked
  the session Failed; parts never meet exactly, so it chains within 25 m (not LineMerger) and splits the rest. Upload with
  source umea-kommun, because the default is boras-stad.
- [Naturvårdsverket's trail exports are SWEREF99 TM (EPSG:3006), not WGS84](naturvardsverket-trail-export-is-sweref99-tm.md) —
  coordinates like [392726, 7001832] read as (lon, lat) with no CRS check, so every match silently became garbage
  (Unmatched everywhere) instead of failing loudly. SourceFeatureReader now reprojects when the FeatureCollection's crs
  names EPSG:3006 (Sweref99TmProjection), before Chain's Haversine joining sees the points. Also different field names:
  LEDNAMN/STATLIGLEDNAMN, LED_ID/OBJECTID, LEDLANGD. RUFS2050_Regional_vandringsled.geojson is already CRS84.
- [Restoring a pg_dump into a database the postgis image created fails on schema tiger already exists](postgis-image-schemas-break-a-dump-restore.md) —
  the postgis/postgis image installs postgis_tiger_geocoder, postgis_topology and fuzzystrmatch into POSTGRES_DB, so pg_dump
  emits CREATE SCHEMA tiger / tiger_data / topology and a restore (admin import, DataTransferService, pg_restore, psql) into
  prod or staging fails; a hand-made createdb test database lacks them and hides it. The restore drops every dumped schema
  first, in one psql transaction; EF __EFMigrationsHistory lives in public, not dbo.
- [The api image's postgresql-client major must track the postgis/postgis tag, or admin export stops working](pg-client-must-match-the-postgis-server-major.md) —
  pg_dump aborts with "server version mismatch" against a newer server; backend/Dockerfile had postgresql-client-16 while
  docker-compose.yml ran postgis/postgis:17-3.5, so GET /api/v1/admin/export failed in production and no test noticed.
  Bump both together; verify-in-docker is the only check of the real export/import path.
- [An EF Core projection cannot materialize an IReadOnlyCollection navigation; declare it ICollection](ef-projection-needs-icollection-navigation.md) —
  a selector that passes a collection navigation (Hike.Images) to a client-side helper fails at runtime with ArgumentException
  "InitializeCollection ... violates the constraint of type TCollection", 500 on GET /hikes and /HikeShareRecipient, while
  unit tests with a mocked repository stay green. Include() hides it. Fix: ICollection<T> on the entity, no migration needed.
- [Raw SQL passes on the SQLite test provider and still needs one run against real PostgreSQL](raw-sql-needs-a-postgres-check-the-sqlite-tests-cannot-give.md) —
  HikeShareInsert's INSERT ... ON CONFLICT DO NOTHING (HikeShareRepository.ShareHikesAsync, HikeShareDistributor) is only
  tested on SQLite in-memory. Recipe: postgis/postgis:17-3.5 container on a spare port plus a dotnet run file app with
  PublishAot=false, migrate, call the repository. Why NULL goes in as a literal: EF has no store type for a raw DBNull.
- [A MapLibre container sized with Tailwind absolute inset-0 renders at height 0 in web/](maplibre-css-beats-tailwind-v4-layered-utilities.md) —
  Blank or black map in the admin (hike-submissions review, submission-map.tsx) while the legend still shows. maplibre-gl.css
  sets unlayered .maplibregl-map position: relative, which beats Tailwind v4 layered utilities (@layer), so absolute/inset-0
  collapse the container to 0 height. Fix: h-full w-full on the map container. Not the MapTiler key, OSM tiles or the style.
- [A Paper modal's pinned submit button hides behind the keyboard unless it uses useModalKeyboardLift](app-modal-submit-button-hides-behind-keyboard.md) —
  app/ form modals (obstacle, share hike, edit/publish hike, report, reset password): Skicka/Spara button disappears while the
  keyboard is up. Android is softwareKeyboardLayoutMode pan + edgeToEdgeEnabled, not resize; keyboardDidShow height excludes
  the nav bar. Fix: useModalKeyboardLift modalStyle + maxHeight, ScrollView, button pinned below. No dev build needed.
- [On Android a new app process does not mean the hike recording died, and its notification tap carries nothing](android-recording-survives-process-restart.md) —
  Tapping the recording notification "Spelar in vandring" (statusbaren, notisen) lands on a random screen or the start
  page (hamnar på olika ställen), the hike pauses by itself, or location popups (positionsrutor, Alltid) appear mid-recording.
  expo-location LocationTaskService contentIntent is a plain launcher intent (getLaunchIntentForPackage, SINGLE_TOP), so
  JS cannot tell it from the app icon; useOpenActiveRecording opens create-hike while isTracking. expo-task-manager
  restoreTasks and START_REDELIVER_INTENT restart the foreground service in every new process, headless in the same
  reactHost, so use-location-tracking recoverInterruptedHike keeps it (survivedRestart, RESTART_GRACE).
  requestBackgroundPermissionsAsync opens settings on Android 11+: only on a new hike, never on resume.
- [A router.push into a tab that has not mounted yet builds its stack with only the target screen](router-push-into-unmounted-tab-has-no-back.md) —
  app/ stuck (låst) on a profile screen (Mina delade promenader, vänner) after a push notification (notis) tap or overnight
  resume (bakgrunden, förgrunden): back (bakåt) goes to the start tab (startskärmen) and the profile tab (profilfliken)
  press does nothing (händer ingenting). expo-router NotificationHandler push needs withAnchor: true plus
  unstable_settings anchor profile-page. Android relaunch re-delivers an old notification tap (claimNotificationResponse,
  AsyncStorage, releaseNotificationResponse). dismissTo rejected: it unmounts live screens and POP_TO is not handled
  from another tab. Shared trail link (ledlänk, link.stigvidd.se/trail) maps to /trails/trail/<id>: the trails tab is a
  real path segment (trails/, not a (trails-tab) group) with anchor index; an index anchor in a group at / made the app
  start on trails. Local notification to test a tap in a dev build. Recipe for renderRouter tests
  (expo-router/testing-library, getPathname, GatedRoot, a link while the app runs via getActionFromState).
- [A `docker compose push` to lingonberg.se occasionally drops mid-blob with "write: broken pipe"](docker-push-to-the-registry-drops-mid-blob.md) —
  Jenkins "Build & Push images" stage fails on `docker compose --env-file ci/build.env push $IMAGES` (or the moving-tag
  `docker push`) with `writing blob: Patch "...": write tcp ...: write: broken pipe`, build/tests all green, Deploy skipped.
  Hit staging first, then main (#92, 2026-10-27) — same `buildAndPush` closure in Jenkinsfile, no retry existed. Fix:
  `push_with_retry` shell function (3 attempts, backoff) around both push calls; retries only the push, not the build.
- [A SaveChanges interceptor is the wrong place to poke the domain-event dispatcher, because the test host drops it and it fires before the commit](a-save-changes-interceptor-is-the-wrong-outbox-signal-here.md) —
  Domain event outbox (docs/events.md, IDomainEventSignal.Poke, DomainEventDispatcher): a SaveChangesInterceptor looks tidier but
  WebApplicationFactory.cs removes IDbContextOptionsConfiguration so it is silently absent in every integration test, and
  SavedChangesAsync fires before CommitAsync under BeginTransactionAsync (AccountDeletionRepository), breaking write-then-signal.
  Built instead: explicit Poke after the commit plus a PollIntervalSeconds tick.
- [ValidateOnBuild does not run constructors, so a registry that must reject bad input has to be built eagerly in AddStigVidd](validateonbuild-does-not-run-constructors-so-a-registry-must-scan-eagerly.md) —
  Program.cs ValidateOnBuild and ValidateScopes check descriptors, never instantiate, so a duplicate-name check in the constructor of
  DomainEventRegistry would only throw on first resolve in production. Fix: DomainEventRegistry.Scan inside AddStigVidd, registered as
  an instance; FromTypes for tests because Assembly.GetTypes returns nested broken fixtures.
- [DataAnonymizer.EmptiedTables only exempts a table from column classification; the delete is a separate line, and FriendNotes never got one](anonymizer-emptiedtables-is-only-an-exemption-the-delete-is-written-separately.md) —
  Adding a table to EmptiedTables satisfies ClassificationTests but deletes nothing: EmptyContactTablesAsync and NeutralizeOutboundAsync
  must each get the ExecuteDeleteAsync, with count assertions in DataAnonymizerIntegrationTests. Measured gap: FriendNotes is listed
  but never deleted, so friend notes survive an anonymised export. Add a migration table checklist.
- [Removing an observed query does not stop its refetch; exclude the deleted entity from the invalidation instead](removing-an-observed-query-does-not-stop-its-refetch.md) —
  Deleting an event from its own detail screen logged getEvent / getEventParticipants failed 404 in the dev build because onSuccess
  invalidated all of ["events"] while useQuery observers were still mounted. queryClient.removeQueries does not help: the observer
  rebuilds the query on re-render and fetches. Fix: invalidateQueries with predicate queryKey[2] !== identifier (useEventManage.ts deleteMutation, react-query cache, delete mutation, 404 after delete).
- [npm audit tells you to go back to ESLint 9: the minimatch override is why it does not](npm-audit-suggests-eslint-9-minimatch-override-instead.md) —
  ESLint 10 and typescript-eslint use minimatch 10.2.6, covered by GHSA-g3hv-75wg-m249, so npm audit in web/ and site/ reports moderate and offers eslint@9.39.5 as the fix.
  package.json overrides minimatch to ^11.0.5 instead; audit reports 0 and eslint.config.js no-restricted-imports feature boundaries still apply (measured). Remove the override once npm ls minimatch shows nothing below 11.0.1.
- [Whether develop's API still serves the shipped app is answered by diffing two exported OpenAPI specs](api-backward-compat-check-before-main.md) —
  Backward compatibility (bakåtkompatibel, bakåtkompatibilitet) check before merging develop into main / deploying the backend before an app rebuild: git worktree add origin/main, dotnet build writes its web/openapi.json,
  diff against develop's (removed endpoints/params, newly required request fields, removed or retyped or nullable response fields, enum values), and run it reversed to prove it bites.
  By hand: Message.Code ProblemDetails, moved validators, push data.type vs NOTIFICATION_ROUTES, migrations, staging.api.stigvidd.se cityareas data vs old app; i18next t() colon trap.
- [One phone's retries alone satisfy the app_events_areas_failures alert, and the app logs carry no device id](one-phone-trips-the-app-failures-alert.md) —
  An OpenObserve alert mail fired (app_events_areas_failures, app_unhandled_js_errors, app_login_failures), why, what happened, investigate: send() in app/src/api/core/request.ts logs every retry attempt (retryUnlessAuthFailure, MAX_RETRIES 3), so one failed getAreas or getEvents call is 3 to 4 rows in stigvidd_app_logs and one device reaches count >= 3.
  A 504 or 5xx with no API trace: ListAlerts detail full last_satisfied_at, rerun the predicate with SearchSQL, row spacing of 1 s then 2 s is React Query backoff, client_device_model is only in the trace stream, Caddy has no access log. Failure rows now carry status, server, via, elapsedMs. The "token carries no subject id" line is Debug.
- [Built with the iOS 27 SDK, the app-level status bar API does nothing, so StatusBar style needs UIViewControllerBasedStatusBarAppearance YES](ios-27-sdk-ignores-app-level-status-bar-style.md) —
  iOS status bar text black in dark mode, wrong color, expo-status-bar StatusBar style ignored on iOS only, Android fine: RCTStatusBarManager.mm RCTAppLevelStatusBarIsNoOp, Info.plist UIViewControllerBasedStatusBarAppearance false from prebuild.
  Fix in app.json ios.infoPlist plus a new EAS build (not OTA), AND root Stack screenOptions statusBarStyle: the plist alone still failed, because react-native-screens swizzles childViewControllerForStatusBarStyle and the top RNSScreen's auto style follows the system trait, not the app theme.
- [A reported review or obstacle that is Hidden cannot be edited or deleted by its owner, so its images survive until the decision](hidden-reported-content-is-frozen-for-its-owner.md) —
  ContentReportImage reuses the ReviewImage / TrailObstacleImage ImageUrl paths; owner update and delete lookups (ReviewRepository.UpdateReviewAsync, GetReviewByIdentifierAsync, TrailObstacleRepository.GetTrailObstacleByIdentifierAndUserIdAsync) go through the Moderation query filter, so a hidden report keeps its photos.
  Pending report photos still break only via WithheldReporterDismissed, ExpiredObstacles retention (IgnoreQueryFilters) and AccountDeletionRepository; ContentStillExists false; MediaFiles.DeleteAsync has no reference check.
- [Per-point hike times are stored, so the anti-cheat can be re-run; an anonymized copy has none](hike-track-times-are-stored-so-anti-cheat-can-be-rerun.md) —
  Achievements decision 2026-12-05: HikeTrackTimes (StartedAt, UtcOffsetMinutes, PointOffsetsSeconds, SegmentStarts) from the time and segment on each point of CreateHikeRequest.Coordinates, parsed by HikeTrackTimesParser, which drops untrustworthy timestamps instead of rejecting the save. Storing only CountedKm was rejected: the 25 km/h speed cap could never be recomputed.
  Removed when the owner deletes a shared hike or their account (HikeRepository.DeleteHikeAsync, AccountDeletionRepository); DataAnonymizer empties the table, so staging has no production times to tune the speed cap. Every hike gets HikeMetrics.
- [A duplicate hike is found by overlapping time, not by a similar route](a-duplicate-hike-is-found-by-overlapping-time-not-by-a-similar-route.md) —
  Achievements anti-cheat in HikeCountingRules: same user and timed hikes overlapping by DuplicateOverlapShare, or an identical PathFingerprint (GeometryFingerprint), gives CountedKm 0; a similar route or start is NOT a duplicate (same round twice a day, friends walking together).
  Daily cap DailyCapKm 100 per user and HikeMetrics.LocalDate, above the 42.2 km marathon badge, summed over existing HikeMetrics rather than a UserActionLog ledger; HikeMetricsLimits section HikeMetrics.
- [Trail coverage is measured on trail pieces, not by buffering GPS tracks](trail-coverage-is-measured-on-trail-pieces-not-by-buffering-gps-tracks.md) —
  Gå leden progress in TrailCoverage, TrailProgressService and TrailProgress.Covered: the trail is cut into 5 m pieces and a piece counts when a counted step (CountedSteps, WalkedDistance) passes within TrailProgress:ToleranceMetres 25 m, via NTS IndexedFacetDistance, with a flat-end rule; 90 % CompletePercent makes a CompletedTrail.
  Buffering the GPS tracks (Buffer, Intersection, Union of merged hikes) took 144-730 ms on the real Toarp loop versus ~42 ms; a parallel path inside a loop gets up to ~11 %, never 0; TrailProgressHike makes a retried HikeSaved idempotent.
- [The React Compiler caches a method call on a memoized object by the object's identity](react-compiler-caches-method-calls-by-object-identity.md) —
  An incremental cache mutated in render (WalkCoverage.update in useTrailWalkCoverage, then coverage.covered() and offTrail()) froze at its first reading under babel-plugin-react-compiler: the compiled $[8] !== coverage guard never re-reads after the walk grows, so percent and the walked line stop updating.
  Class tests stay green and app jest only compiles src/ (jest.transformer.js); fix is a method that returns a fresh value (measure(walk) returns WalkReading) keyed on walk, never "use no memo".
  Also: a mutated hook test that stays green because the compiler cached the broken value (Math.random without useState); prove it bites with "use no memo" in the mutant.
- [Achievements' success measures are read weekly, because app events live 7 days](achievements-success-measures-are-read-weekly.md) —
  How to tell whether achievements work: achievements.turned_on, achievements.turned_off (deleted) and achievements.page_opened in stigvidd_app_events, counted weekly in OpenObserve since the stream keeps 7 days and carries no user id, plus database measures from UserAchievementSettings.Enabled and HikeMetrics.LocalDate.
  The goal is fun for those who walk, not more walking, so there is no hikes-per-month measure; the admin dashboard card counts who has them on (FirstEnabledAt for new this week); turn-offs per turn-on is a ratio of counts, not per person.
