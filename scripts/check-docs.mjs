#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Every file that docs/, a README or CLAUDE.md names must exist: `node scripts/check-docs.mjs`
 *
 * Checks relative links and `backticked` file names against `git ls-files`. docs/notes/ is
 * left out: a note is dated and may name a file that has moved since. A gitignored file
 * (`app/.env`, `web/openapi.json`) counts as existing.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE_NAME = /^[\w.()@[\]/-]*[\w\])-]\.(cs|tsx?|m?js|json|ya?ml|sh|sql|md|swift|kt|conf)$/;
const CHECKED = /^(docs\/(?!notes\/).*\.md|(.*\/)?README\.md|CLAUDE\.md)$/;

const git = (...args) =>
  spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true }).stdout ?? "";

/** The names in one document that match no file, as `line: name`. */
export function missingNames(text, docPath, files) {
  const folders = new Set(files.flatMap((f) => f.split("/").map((_, i, parts) => parts.slice(0, i).join("/"))));
  const exists = (name) => files.some((f) => f === name || f.endsWith(`/${name}`));
  const missing = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const [, target] of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^([a-z]+:|#)/.test(target)) continue;
      const resolved = path.posix.join(path.posix.dirname(docPath), target.split("#")[0]).replace(/\/$/, "");
      if (!files.includes(resolved) && !folders.has(resolved)) missing.push({ line: i + 1, name: target, resolved });
    }
    for (const [, code] of line.matchAll(/`([^`\s]+)`/g)) {
      const name = code.replace(/:\d+(-\d+)?$/, "").replace(/^(\.\/|@\/)/, "");
      if (FILE_NAME.test(name) && !exists(name)) missing.push({ line: i + 1, name, resolved: name });
    }
  });
  return missing;
}

export function checkDocs() {
  const files = git("ls-files", "--cached", "--others", "--exclude-standard").trim().split("\n");
  const problems = [];
  for (const doc of files.filter((f) => CHECKED.test(f))) {
    let text;
    try {
      text = readFileSync(path.join(ROOT, doc), "utf8");
    } catch {
      continue;
    }
    for (const { line, name, resolved } of missingNames(text, doc, files)) {
      if (git("check-ignore", resolved, path.posix.join(path.posix.dirname(doc), name)).trim()) continue;
      problems.push(`${doc}:${line} names ${name}, which does not exist`);
    }
  }
  return problems;
}

function selfTest() {
  const files = ["docs/a.md", "app/src/x/map.tsx", "README.md"];
  const names = (text) => missingNames(text, "docs/a.md", files).map((m) => m.name);
  const cases = [
    ["see `map.tsx` and `src/x/map.tsx:12`", []],
    ["see `mapp.tsx`", ["mapp.tsx"]],
    ["[r](../README.md#top) [f](../app/src/) [w](https://x.se/a.md)", []],
    ["[gone](gone.md)", ["gone.md"]],
    ["`npm test` and `*.test.ts` and `.cs`", []],
  ];
  for (const [text, expected] of cases)
    if (JSON.stringify(names(text)) !== JSON.stringify(expected)) {
      process.stderr.write(`self-test: ${text} gave ${JSON.stringify(names(text))}\n`);
      process.exit(1);
    }
  process.stdout.write("check-docs self-test: ok\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--self-test")) selfTest();
  else {
    const problems = checkDocs();
    for (const p of problems) process.stderr.write(`${p}\n`);
    process.stdout.write(problems.length ? `check-docs: ${problems.length} missing\n` : "check-docs: ok\n");
    process.exit(problems.length ? 1 : 0);
  }
}
