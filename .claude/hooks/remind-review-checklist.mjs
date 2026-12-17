#!/usr/bin/env node
// SPDX-FileCopyrightText: The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// PostToolUse(Skill) and UserPromptSubmit: whenever the code-review skill runs, puts the
// user's review checklist in front of Claude, to be checked off item by item in the report
// once the review is back. Silent on every other skill and prompt.
//
// Self-test: `node .claude/hooks/remind-review-checklist.mjs --self-test`
// Print:     `node .claude/hooks/remind-review-checklist.mjs --print`
import process from "node:process";
import { readEvent, inject, checker } from "./lib.mjs";

export const CHECKLIST = [
  "The code follows the project's standard (docs/conventions/<area>.md).",
  "The code follows the rules in CLAUDE.md / AGENTS.md.",
  "The code is well written, with no shortcuts or hacks.",
  "The code does not duplicate existing code.",
  "The code reuses existing code where something fitting exists.",
  "The code follows best practices, code standards and recommendations as far as possible.",
  "Documentation was checked where needed instead of guessing.",
  "Comments hold no history lessons: short, describing only what the code does now.",
  "Each test's name says what the test really checks, and the tests duplicate neither code nor each other.",
];

export const EVIDENCE_RULES = [
  "Every ✅ names its evidence from this review: the file read, the search run, the command and",
  "its result, or the documentation page. A search names what was searched for.",
  "No evidence means ❓ not checked, never ✅. Do the check, or say why it was not done.",
  "Code changed after an item was checked makes that item ❓ again.",
];

export function reminder() {
  return [
    "Code review checklist (the user's standing rule): once the code-review result is back,",
    "go through the changed code against EVERY item below yourself, and report each one as",
    "checked off (✅) or not (❌ + what you fixed or what remains). Fix what fails before reporting.",
    ...EVIDENCE_RULES,
    ...CHECKLIST.map((item, i) => `${i + 1}. ${item}`),
  ].join("\n");
}

export function isCodeReviewSkill(name) {
  const s = String(name ?? "")
    .trim()
    .replace(/^\//, "");
  return s === "code-review" || s.endsWith(":code-review");
}

export function isCodeReviewPrompt(prompt) {
  return /^\s*\/code-review(\s|$)/.test(String(prompt ?? ""));
}

export function decide(ev) {
  const event = String(ev.hook_event_name ?? "");
  if (event === "UserPromptSubmit") return isCodeReviewPrompt(ev.prompt) ? "UserPromptSubmit" : null;
  if (event === "PostToolUse" && ev.tool_name === "Skill") {
    return isCodeReviewSkill(ev.tool_input?.skill) ? "PostToolUse" : null;
  }
  return null;
}

function main() {
  if (process.argv.includes("--self-test")) return selfTest();
  if (process.argv.includes("--print")) {
    process.stdout.write(reminder() + "\n");
    return 0;
  }
  try {
    const event = decide(readEvent());
    return event ? inject(reminder(), event) : 0;
  } catch {
    return 0;
  }
}

function selfTest() {
  const { ok, done } = checker("remind-review-checklist");
  const post = (skill) => ({ hook_event_name: "PostToolUse", tool_name: "Skill", tool_input: { skill } });
  const prompt = (p) => ({ hook_event_name: "UserPromptSubmit", prompt: p });

  const cases = [
    [post("code-review"), "PostToolUse"],
    [post("plugin:code-review"), "PostToolUse"],
    [post("/code-review"), "PostToolUse"],
    [prompt("/code-review high"), "UserPromptSubmit"],
    [prompt("/code-review"), "UserPromptSubmit"],
    [prompt("  /code-review --fix"), "UserPromptSubmit"],
    [post("simplify"), null],
    [post("prove-it-bites"), null],
    [post("code-reviewer"), null],
    [post(undefined), null],
    [{ hook_event_name: "PostToolUse", tool_name: "Bash", tool_input: { command: "code-review" } }, null],
    [prompt("gör en code review av ändringen"), null],
    [prompt("vad gör /code-review?"), null],
    [prompt("/code-reviewer"), null],
    [prompt(undefined), null],
    [{}, null],
  ];
  for (const [ev, want] of cases) ok(decide(ev) === want, `${JSON.stringify(ev)} -> want ${want}`);

  const text = reminder();
  ok(
    CHECKLIST.every((item) => text.includes(item)),
    "reminder carries every checklist item",
  );
  ok(
    EVIDENCE_RULES.length > 0 && EVIDENCE_RULES.every((rule) => text.includes(rule)),
    "reminder asks for evidence behind every ✅",
  );
  return done(cases.length + 2);
}

process.exitCode = main();
