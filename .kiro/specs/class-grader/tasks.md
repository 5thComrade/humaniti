# Tasks: Class Grader

## How to read this

- Each group is a vertical slice. It works end to end when done.
- Build one group at a time. Stop at its checkpoint for approval.
- "You" means the engineer. "Kiro" means the coding agent.
- Kiro never installs packages. Kiro gives the exact command, and you run it.
- Kiro reads the current docs before each task that uses a package or API (`workflow.md` section 5).
- Every UI task uses the impeccable skill and `.kiro/steering/ui.md`.
- Low memory: prefer `pnpm check` and single test files over full builds.

## Commands used in checks

| Command | Runs |
|---|---|
| `pnpm check` | `biome check .` and `tsc --noEmit` |
| `pnpm test` | `vitest run` |
| `pnpm calibrate` | `tsx scripts/calibrate.ts` |

## Time plan

| Group | Rough time |
|---|---|
| 0. Setup and first deploy | 30 min |
| 1. Grading core | 35 min |
| 2. Upload and file checks | 50 min |
| 3. Analysis | 50 min |
| 4. Result page and recent list | 60 min |
| 5. Direct links | 20 min |
| 6. Delete now and expiry | 15 min |
| 7. Calibration | 25 min |
| 8. Docs, export and polish | 30 min |

---

## Group 0. Setup and first deploy

Goal: an empty app deploys from `master` through Workers Builds.

- [x] **0.1 Scaffold the app** (Kiro gives commands, you run them)
  - Req: R16.5, R16.7
  - Blockers: none
  - Work: TanStack Start on Workers with `@cloudflare/vite-plugin`, Tailwind v4, pnpm. Kiro checks the current C3 and TanStack Start docs, then gives the exact scaffold command.
  - Done: `pnpm exec tsc --noEmit` passes on the scaffold. (`pnpm check` only exists after 0.3.)

- [x] **0.2 Repo hygiene** (Kiro)
  - Req: R13.5, R13.7, R15.5
  - Blockers: 0.1
  - Work: `git init` on branch `master`, then a feature branch. `.gitignore` covers `.dev.vars`, `*.mp4`, `*.mov`, `*.jsonl`, `.redact-names.txt`, `ai-history/raw/`, `.wrangler/`, `node_modules/`, `dist/`. Add `.dev.vars.example` with names only, no values.
  - Done: `git status` shows no secret or video file. `git check-ignore .dev.vars x.mp4` lists both.

- [x] **0.3 Tooling** (Kiro gives commands, you run them)
  - Req: R16.5, R16.6
  - Blockers: 0.1
  - Work: Biome config, Vitest config, `tsx`, and scripts `check`, `test`, `calibrate`. Pin `zod@^4.5`.
  - Install: `pnpm add zod@^4.5 aws4fetch motion @animateicons/react` and `pnpm add -D @biomejs/biome vitest tsx` (Kiro confirms names against the docs first).
  - Done: `pnpm check` and `pnpm test` pass (no tests yet is fine).

- [x] **0.4 Worker entry and bindings** (Kiro)
  - Req: R5.1, R4.1
  - Blockers: 0.1
  - Work: `src/server.ts` as the Worker entry. Empty `Limiter` and `GradeWorkflow` classes. `wrangler.jsonc` with `BUCKET`, `LIMITER`, `GRADE_WORKFLOW`, the env vars from design section 15, and the Durable Object migration. `src/server/env.ts` parses env with Zod.
  - Done: `pnpm check` passes. `wrangler types` gives an `Env` with all bindings.

- [x] **0.5 Cloudflare and Google setup** (you, with Kiro's steps)
  - Req: R4.12, R13.1, R13.3, R13.5, R16.7
  - Blockers: 0.4
  - Work: Workers Paid plan. Private R2 bucket. Lifecycle rules from design section 4. R2 API token for this bucket only. Gemini key from a paid-tier project, with a budget alert. Local `.dev.vars` with `GEMINI_API_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `IP_HASH_SALT`. Empty GitHub repo.
  - Done: you confirm each item. Kiro never sees the values.
  - Note: Workers Builds, Cloudflare secrets and CORS move to 0.6. They need the Worker and its URL, which exist only after the first deploy.

- [x] **0.6 First deploy** (you)
  - Req: R16.7
  - Blockers: 0.2 to 0.5
  - Work: push the branch, open a PR, merge to `master`. Import the repo in Workers Builds (build: `pnpm check && pnpm test && pnpm build`, deploy: `npx wrangler deploy`). Then set the 4 Cloudflare secrets and the CORS rule from `infra/r2-cors.json`.
  - Done: the `workers.dev` URL shows the scaffold page.

**Checkpoint 0:** the live URL loads. `pnpm check` passes. No secrets in git.

---

## Group 1. Grading core

Goal: the rules that turn AI output into a grade, tested and fixed in code.

- [x] **1.1 Rubric module** (Kiro)
  - Req: R6.1, R8.7, R17.2, R19.2
  - Blockers: Group 0
  - Work: `src/grading/rubric.ts`: `RUBRIC_VERSION`, the 12 items (id, label, weight, may be N/A, flag label, what 1, 3 and 5 look like), bands, caps.
  - Done: `pnpm check` passes. Weights add up to 100.

- [x] **1.2 Time helpers** (Kiro)
  - Req: R6.5, R6.10
  - Blockers: 1.1
  - Work: `src/grading/time.ts`: parse `mm:ss` and `h:mm:ss` to seconds, format seconds back.
  - Done: covered by 1.5 tests.

- [x] **1.3 AI output schema and prompt** (Kiro)
  - Req: R5.5, R5.6, R6, R7, R9.1
  - Blockers: 1.1
  - Work: `src/grading/ai-schema.ts` (Zod, plus JSON Schema with `z.toJSONSchema`). `src/grading/prompt.ts` with `PROMPT_VERSION`, the rubric anchors, the R7 context rules, the evidence rules and the N/A rules.
  - Done: `pnpm check` passes. The JSON Schema uses only the keywords the Gemini docs list.

- [x] **1.4 Clean, grade, flag, price** (Kiro)
  - Req: R6.2, R6.9, R6.10, R7.9, R8, R9.1, R9.2, R11.9, R17
  - Blockers: 1.2, 1.3
  - Work: `sanitize.ts`, `grade.ts`, `flags.ts`, `pricing.ts` as in design section 12. Timeline points.
  - Done: covered by 1.5 tests.

- [x] **1.5 Essential tests** (Kiro writes, you run)
  - Req: R16.6
  - Blockers: 1.4
  - Work: `tests/grade.test.ts` and `tests/sanitize.test.ts` as in design section 19.
  - Done: `pnpm test` passes.

**Checkpoint 1:** `pnpm check` and `pnpm test` pass. You read `rubric.ts` and `prompt.ts`.

---

## Group 2. Upload and file checks

Goal: drop a file on the home page, it lands in R2, the server checks it, and the result page shows "Checked" or a clear rejection.

- [x] **2.1 Design context** (Kiro, impeccable)
  - Req: R16.8, R19
  - Blockers: Group 1
  - Work: run impeccable setup. Write `PRODUCT.md` and `DESIGN.md`: Operate surface, light theme, tokens, type, spacing, motion rules from `ui.md`.
  - Install: none. Components are our own (Tailwind, AnimateIcons, Motion). Fonts are installed in 2.6.
  - Done: you approve the look direction in `DESIGN.md`.

- [x] **2.2 Limiter: reserve and give back** (Kiro)
  - Req: R4.1 to R4.4, R4.6, R4.7, R4.11
  - Blockers: Group 0
  - Work: SQLite tables, `reserve`, `giveBack`, salted IP hash, `retryAfterSec`.
  - Done: `pnpm check` passes. Manual check in 2.7.

- [x] **2.3 R2 helpers** (Kiro)
  - Req: R1.6, R1.7, R1.10, R11.3
  - Blockers: Group 0
  - Work: `src/server/r2.ts` with `aws4fetch`: create, presign part, complete and abort multipart. Presigned GET. `job.json` read and write in `src/server/jobs.ts`. Token maker.
  - Done: `pnpm check` passes.

- [x] **2.4 Upload API** (Kiro)
  - Req: R1.3 to R1.7, R1.10, R4.2, R10.1, R10.2
  - Blockers: 2.2, 2.3
  - Work: `POST /api/uploads`, `/complete`, `/abort`, `GET /api/jobs/:token`. Zod on every body. Kiro checks the TanStack Start server route docs first.
  - Done: `pnpm check` passes.

- [x] **2.5 MP4/MOV reader and check step** (Kiro)
  - Req: R3
  - Blockers: 2.3
  - Work: `src/server/mp4.ts`. Workflow step `check-file`, which sets `rejected` with a clear message and deletes the file, or `checking` done.
  - Done: `tests/mp4.test.ts` passes.

- [x] **2.6 Home page with upload card** (Kiro, impeccable)
  - Req: R1, R19, R16.8
  - Blockers: 2.1, 2.4
  - Work: `UploadCard` with drag and drop, picker, browser checks, 3 parallel parts with retries, percent, Cancel. "How grading works" and the rubric from `rubric.ts`. Loading text "Uploading recording...".
  - Done: you see the page at the right sizes (desktop, phone width).

- [x] **2.7 Result page shell** (Kiro, impeccable)
  - Req: R10.3, R10.4, R10.6, R13.4
  - Blockers: 2.4, 2.6
  - Work: `/r/$token` with `ProgressSteps`, polling hook, rejection and 404 states.
  - Done (you, on the deployed app): a real MP4 reaches "Checked". A PDF renamed to `.mp4` is rejected with the right message. A 6th upload in an hour is refused.

**Checkpoint 2:** the three live checks in 2.7 pass. Nothing is sent to Gemini yet.

---

## Group 3. Analysis

Goal: a checked file is queued, sent to Gemini, graded, and saved. The result page shows the grade and the rubric table.

- [x] **3.1 Queue and slots** (Kiro)
  - Req: R4.5 to R4.10
  - Blockers: Group 2
  - Work: Limiter `enqueue`, `acquire`, `release`, `alarm`. Workflow loop `acquire-n` with `sleep 15 s`, queue place in `job.json`, 30-min timeout with `giveBack`.
  - Done: `pnpm check` passes. Manual check in 3.5.

- [x] **3.2 Gemini client** (Kiro)
  - Req: R5.2 to R5.4, R5.8, R5.9, R4.12
  - Blockers: Group 1
  - Work: `src/server/gemini.ts` by REST: resumable start, chunk with offset, query on retry, finalize, get file, delete file, `generateContent` with the fields in design section 11. Kiro checks the model page for thinking and temperature defaults first.
  - Done: `pnpm check` passes.

- [x] **3.3 Workflow steps 4 to 9** (Kiro)
  - Req: R5.1, R5.6, R5.7, R5.8, R9.1 to R9.3
  - Blockers: 3.1, 3.2
  - Work: `gemini-start`, `gemini-chunk-n` (8 MiB), `gemini-wait-n`, `analyse`, `grade-and-save`, `cleanup` in `try/finally`. User-safe error messages.
  - Done: `pnpm check` passes.

- [x] **3.4 Basic result view** (Kiro, impeccable)
  - Req: R11.1, R11.2, R11.7
  - Blockers: 3.3
  - Work: grade card and rubric table, so the pipeline can be checked. Group 4 finishes the page. `publicJob` adds `grade` and `score` for done jobs (needed by 4.5).
  - Done: renders a saved `result.json`.

- [x] **3.5 First real run** (you)
  - Req: R5, R6, R8
  - Blockers: 3.4
  - Work: upload B558 (the shortest sample) on the live app.
  - Done: a grade shows with timestamped evidence. The Gemini file is gone afterwards. Kiro checks the real token counts against design section 2 and updates the cost table if needed.

**Checkpoint 3:** one sample is graded end to end. The real cost is known.

---

## Group 4. Result page

Goal: the full result page from R11, R12 and R17.

- [x] **4.1 Player and timestamps** (Kiro, impeccable)
  - Req: R11.3 to R11.6
  - Blockers: Group 3
  - Work: `GET /api/jobs/:token/video-url`. `VideoPlayer` with URL refresh and the can't-play note. `Timestamp` buttons seek through a context.
  - Done: clicking a time jumps the video there.

- [x] **4.2 Graphs** (Kiro, impeccable)
  - Req: R12
  - Blockers: 4.1
  - Work: `GradeGauge`, `ItemBars`, `ClassTimeline` in SVG, with labels, values, keyboard focus and text alternatives.
  - Done: you check that the grade and the reasons can be read in a few seconds, and that the charts make sense without color.

- [x] **4.3 Flags, strengths and fixes, footer** (Kiro, impeccable)
  - Req: R11.8 to R11.10, R17
  - Blockers: 4.1
  - Work: `QualityFlags`, strengths and fixes, footer with model, rubric version, cost and delete date, Copy link.
  - Done: renders on the B558 result.

- [x] **4.4 Ungradable and failed states** (Kiro, impeccable)
  - Req: R9
  - Blockers: 4.3
  - Work: "Can't grade", "Not enough evidence" with found items, "Analysis failed" with Try again.
  - Done: each state renders from a hand-made `result.json` or `job.json`.

- [x] **4.5 Recent on this device** (Kiro, impeccable)
  - Req: R20, R13.2
  - Blockers: 3.4 (the job API returns `grade` and `score` when done)
  - Work: `src/lib/recent.ts` (read, add, remove, Zod, 7-day and 10-entry limits, safe when storage is missing). `UploadCard` calls `addRecent` after `/complete`. `RecentUploads` under the upload card, as in design section 14.1: browser-only render, one status call per row, 10 s refresh for running rows, state badge or grade chip, Remove button, footnote.
  - Done (you, live): upload 2 files, go home, both rows show with their state. A done row shows its grade. Remove drops a row and the result link still works. In a private window the list does not show and uploads still work.

**Checkpoint 4:** the B558 result page is complete. The recent list works. You review both pages on desktop and phone width.

---

## Group 5. Direct links

Goal: paste an `https` link to an MP4 or MOV and get the same result.

- [x] **5.1 Link guard** (Kiro)
  - Req: R2.1 to R2.3, R2.8
  - Blockers: Group 3
  - Work: `src/server/link-guard.ts`: IP ranges, DNS over HTTPS, manual redirects.
  - Done: `tests/link-guard.test.ts` passes.

- [x] **5.2 Link API and download step** (Kiro)
  - Req: R2.4 to R2.7, R2.9, R4.2
  - Blockers: 5.1
  - Work: `POST /api/links`. Workflow step `download` streams into R2 multipart and stops past the max size.
  - Done: `pnpm check` passes.

- [x] **5.3 Link tab** (Kiro, impeccable)
  - Req: R2, R16.8
  - Blockers: 5.2
  - Work: `LinkForm` tab in the upload card. Loading text "Checking link...".
  - Done (you, live): a direct video link reaches "Checked". A web page link gets the page-link message. `https://127.0.0.1/x.mp4` is refused.

**Checkpoint 5:** the three live link checks pass.

---

## Group 6. Delete now and expiry

- [x] **6.1 Delete API** (Kiro)
  - Req: R18.3, R18.4, R18.6
  - Blockers: Group 4
  - Work: `DELETE /api/jobs/:token`: `markDeleted`, terminate the Workflow, delete the Gemini file, delete R2 objects, `release`.
  - Done: `pnpm check` passes.

- [x] **6.2 Delete dialog and states** (Kiro, impeccable)
  - Req: R18.1, R18.2, R18.5, R13.4, R20.8
  - Blockers: 6.1
  - Work: `DeleteDialog` with confirm. "Deleted" state with a link home. Calls `removeRecent` after a delete (R20.8).
  - Done (you, live): deleting a finished job and a running job both leave no R2 objects. The old link shows "expired or does not exist".

**Checkpoint 6:** both live delete checks pass.

---

## Group 7. Calibration

- [x] **7.1 Calibration scripts** (Kiro)
  - Req: R14.3 to R14.5
  - Blockers: Group 3
  - Work: `scripts/calibration-add.ts` keeps only batch, expected grade and item scores. `scripts/calibrate.ts` prints the table.
  - Done: `pnpm calibrate` runs on one saved file.

- [ ] **7.2 Calibration runs** (you, Kiro guides)
  - Req: R14.1 to R14.4
  - Blockers: 7.1
  - Work: raise `PER_IP_PER_HOUR`. Run B491, B558 and B392 up to 2 times each. Save each run. Set the limit back.
  - Done: up to 6 files in `calibration/`. Kiro checks that none holds evidence text or names.

- [ ] **7.3 Tune and record** (Kiro)
  - Req: R8.8, R14.5, R14.6
  - Blockers: 7.2
  - Work: adjust weights or bands only if the samples miss. Bump `RUBRIC_VERSION`. Add a test case if a band edge moved.
  - Done: `pnpm calibrate` and `pnpm test` pass. You approve the final table.

**Checkpoint 7:** the calibration table is approved.

---

## Group 8. Docs, export and polish

- [ ] **8.1 Chat export script** (Kiro)
  - Req: R15
  - Blockers: none
  - Work: `scripts/export-chat.ts`. Kiro reads a real transcript to learn the JSONL shape first.
  - Done: you review the output Markdown. Only then does it go into the repo.

- [x] **8.2 README and WRITEUP** (Kiro)
  - Req: R16.1 to R16.4
  - Blockers: Group 7
  - Work: README (what it is, how to run, how grading works, calibration table, sample gap, mandatory skills: impeccable, paid-tier note). `WRITEUP.md` at most 300 words.
  - Done: the word count is at most 300. You approve both.

- [x] **8.3 UI polish pass** (Kiro, impeccable `audit` then `polish`)
  - Req: R16.8, R12.5, R12.6
  - Blockers: Groups 4 to 6
  - Work: fix what the audit finds: focus, contrast, cursor, centered button text, icon hover rules, reduced motion.
  - Done: you sign off on both pages.

- [ ] **8.4 Final checks and release** (you)
  - Req: R16.5 to R16.7, R13.7
  - Blockers: 8.1 to 8.3
  - Work: `pnpm check`, `pnpm test`, merge to `master`, Workers Builds deploys. Search the repo for videos, names and secrets.
  - Done: the live link works with a fresh upload. The repo holds no confidential data.

**Checkpoint 8:** ready to submit: live link, repo, chat history, WRITEUP.
