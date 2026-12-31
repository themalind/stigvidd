<!--
SPDX-FileCopyrightText: 2026 The Stigvidd Authors
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# The React Compiler caches a method call on a memoized object by the object's identity

**Measured 2026-12-06**, issue 20 (Gå leden), `app/src/hooks/trail/useTrailWalkCoverage.ts`.

## What happened

`WalkCoverage` is an incremental cache: each new GPS point updates only the trail pieces
around it. The hook made one instance per trail with `useMemo`, then, in a second `useMemo`
keyed on `walk`, called `coverage.update(walk)` and read `coverage.covered()` and
`coverage.offTrail()`.

Uncompiled, that works. Compiled, the percent and the walked line froze at the first reading.
The compiled output (`babel-plugin-react-compiler` over the file) shows why:

```js
coverage.update(walk);              // runs every render
if ($[8] !== coverage || $[9] !== pieces || $[10] !== stored) {
  t4 = pieces.result(new Set([...stored, ...coverage.covered()]));
```

The compiler treats a memoized value as immutable, so it keys `covered()` on `coverage`'s
identity and never on `walk`. Mutation during render is outside React's rules, so this
is not a compiler bug.

## Why the wrong thing looks right

- The class's own tests (`walk-coverage.test.ts`) are green. They call the class directly,
  with no compiler involved.
- Tests compile `src/` but not test files (`app/jest.transformer.js`). So only a test that
  renders the hook, with a walk that grows between renders, sees it.
- The hook test `useTrailWalkCoverage.test.tsx` › "follows the walk as it grows" caught it.
  Adding `"use no memo"` turned it green, which proved the cause.

## The fix

Make the cache return its reading as a fresh value, `measure(walk): WalkReading`, and derive
render output from that value:

```ts
const reading = useMemo(() => coverage?.measure(walk) ?? null, [coverage, walk]);
```

The compiler now keys on `walk`. The instance still mutates inside, but that is an idempotent
cache: the same walk gives the same reading. Do not opt out with `"use no memo"`; the app has
no such opt-outs.

## The same caching can hide a broken version from a test

`useCheer` picks a random word once with `useState`. With the `useState` taken away, its test "keeps to it"
stayed green, since the compiler cached the `Math.random()` pick between renders. To prove that such a test
bites, add `"use no memo"` to the broken version, only while proving it.

Related: the existing CLAUDE.md line on compiled children skipping re-renders with equal props.
