---
inclusion: always
---

# How we work

These rules apply to every engineer and every coding agent.
They depend on nothing outside this repo.

## 1. Spec first

Every feature gets a folder: `.kiro/specs/<feature>/`.

| Step | Output | Gate |
|---|---|---|
| 1 | Scope: what is in, what is out | Engineer agrees |
| 2 | Grill: one question at a time, each with a recommended answer | All questions answered |
| 3 | `requirements.md` | Engineer approves |
| 4 | `design.md` | Engineer approves |
| 5 | `tasks.md` | Engineer approves |

- Write ONE spec file per turn.
- Wait for explicit approval before writing the next file.
- No product code before `tasks.md` is approved.

## 2. requirements.md

- Number each requirement. Use "WHEN ... THE SYSTEM SHALL ..." acceptance criteria.
- List what is out of scope.
- Say if later work must not build on this feature yet, and give the safe order.
- End with an optional "Suggested next steps" section. It is advice the engineer may ignore.

## 3. tasks.md

- Checkbox tasks, grouped as vertical slices (each group works end to end).
- Each task cites its requirement numbers.
- Each task lists its blockers and a done check.
- Each group ends with a checkpoint.

## 4. Build one task group at a time

- Finish one group, then stop and wait for approval.
- Never install packages. Give the exact command, for example `pnpm add zod`.
- The engineer runs `pnpm install` and the checks, then reports back.
- Tick a task only when its done check passes.

## 5. Docs first

- Read the current docs before using any package or API.
  This covers Gemini, Cloudflare R2, Workflows, Durable Objects, Workers limits, TanStack Start, Avara UI and AnimateIcons.
- Do not code from memory. APIs change.
- If the docs contradict a spec or a prompt, say so before coding.

## 6. Tests

- Essential tests only. No bloat.
- Test the logic that decides results: grading math, schema parsing, file checks.
- Do not test third-party libraries or simple markup.

## 7. Writing

- Plain words. Short sentences. One idea per sentence.
- Use tables where they fit.
- This applies to docs, comments, commit messages and replies.

## 8. Low machine memory

- Do not start heavy local processes (full builds, many tests, dev servers) without asking.
- Prefer the lightest check that proves the point.
