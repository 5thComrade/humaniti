# Design: Class Grader

This design covers every requirement in `requirements.md` (R1 to R19).
Facts marked "Docs" were checked on 2026-12-02. Sources are at the end.

## 1. Findings from the docs

These change or sharpen the plan.

| # | Finding | Effect on design |
|---|---|---|
| F1 | Workers Free gives 10 ms CPU per Workflow step and 50 subrequests. | The account needs **Workers Paid** ($5 a month). |
| F2 | The rate limit binding counts only over 10 or 60 s, per location. | Limits live in one Durable Object (R4). |
| F3 | Newest stable Flash model is `gemini-3.8-flash`. | Model id. Set as an env var. |
| F4 | Its price is $0.75 in and $3.75 out per 1M tokens until 2026-12-31, then $1.50 and $7.50. | Price table in code has dates (R11.9). |
| F5 | Video parts take `mediaProcessing`: `STATIC` or `AGENTIC`. Default is "model-specific". `fps` applies to static processing. | We set `STATIC` on purpose, so `fps` and cost stay fixed. |
| F6 | `mediaResolution: MEDIA_RESOLUTION_LOW` is 64 tokens per frame. `fps` range is (0, 24]. | `fps: 0.2`, low resolution. |
| F7 | `responseJsonSchema` is deprecated. Use `generationConfig.responseFormat.text` with `mimeType: APPLICATION_JSON` and `schema`. | Structured output uses `responseFormat`. |
| F8 | Files API uploads are resumable: start, then chunks with `X-Goog-Upload-Offset`, last chunk adds `finalize`. The official SDK uses 8 MiB chunks. | One Workflow step per 8 MiB chunk. |
| F9 | A Workflow step result is at most 1 MiB. Step wall time is unlimited. CPU is 30 s by default, up to 5 min. | Steps return small values. Large data stays in R2. |
| F10 | Workers have 128 MB memory per isolate. Docs say use Zod 4.5.0 or later on Workers, since older versions use far more memory. | Stream or chunk all video data. Pin `zod@^4.5`. |
| F11 | R2 presigned URLs support GET, HEAD, PUT, DELETE. Not POST. Multipart parts are 5 MiB to 5 GiB. | Browser PUTs parts with presigned URLs. The server creates and completes the upload. |
| F12 | TanStack Start on Workers uses `@cloudflare/vite-plugin`. A custom server entry exports Durable Objects and Workflows. | `src/server.ts` is the Worker entry. |
| F13 | Avara UI parts pull in `lucide-react` or Avara's own animated icons, which breaks the AnimateIcons-only rule. | No component library. Our own components, with ideas taken from Avara. |
| F14 | A Google Cloud budget only sends alerts. | The daily job limit is the real stop. |

## 2. Cost per class

Docs: low resolution is 64 tokens per frame. Audio is about 32 tokens per second (Google's video docs, via a secondary source; check on the first real run).

| Class length | Frame tokens (0.2 fps) | Audio tokens | Input total | Cost now | Cost from 2027-01-01 |
|---|---|---|---|---|---|
| 46 min | 35k | 88k | ~125k | ~$0.15 | ~$0.30 |
| 60 min | 46k | 115k | ~165k | ~$0.18 | ~$0.36 |
| 90 min (max) | 69k | 173k | ~245k | ~$0.25 | ~$0.50 |

Output is about 15k tokens (answer plus thinking), included above.
The 30-job daily limit caps spend at about $8 a day now, $15 from January.
The result shows the real cost from the token counts Gemini returns.

## 3. Architecture

```mermaid
flowchart LR
  B[Browser] -->|1. POST /api/uploads| W[Worker: TanStack Start]
  W -->|reserve| L[(Limiter Durable Object)]
  W -->|presigned part URLs| B
  B -->|2. PUT parts| R2[(R2 private bucket)]
  B -->|3. POST complete| W
  W -->|start| F[GradeWorkflow]
  F -->|range reads| R2
  F -->|acquire slot| L
  F -->|chunks, then generateContent| G[Gemini API]
  F -->|result.json| R2
  B -->|4. poll GET /api/jobs/:token| W
```

| Part | Job |
|---|---|
| Worker (TanStack Start) | Pages, API routes, signing URLs |
| Limiter (Durable Object, SQLite) | Per-IP and daily counts, queue, running slots, deleted tokens |
| GradeWorkflow (Cloudflare Workflow) | Download, check, queue, send to Gemini, analyse, grade, save, clean up |
| R2 bucket | Video, `job.json` (status), `result.json` |
| Gemini API | Watches and listens, returns rubric JSON |

No database. The Durable Object holds only counts and queue state.

## 4. Storage layout (R2)

| Key | Holds | Written by |
|---|---|---|
| `jobs/<token>/video` | The recording | Browser (parts) or Workflow (link) |
| `jobs/<token>/job.json` | State, step, queue place, size, length, Gemini file name, error | API and Workflow |
| `jobs/<token>/result.json` | Scores, evidence, grade, flags, cost | Workflow |

Bucket rules (set once, in the dashboard or with Wrangler):

| Rule | Value |
|---|---|
| Lifecycle | Delete objects under `jobs/` after 7 days |
| Lifecycle | Abort unfinished multipart uploads after 1 day |
| CORS origins | The app origin and `http://localhost:3000` |
| CORS methods | `PUT`, `GET`, `HEAD` |
| CORS allowed headers | `content-type` |
| CORS exposed headers | `ETag` (the browser needs it to finish the upload) |
| Public access | Off |

The R2 API token is scoped to this one bucket, object read and write only.

## 5. Job states

```mermaid
stateDiagram-v2
  [*] --> uploading
  uploading --> checking
  checking --> rejected
  checking --> queued
  queued --> failed: waited 30 min
  queued --> sending
  sending --> watching
  watching --> scoring
  scoring --> done
  scoring --> ungradable
  sending --> failed
  watching --> failed
  done --> [*]
```

Any state can go to `deleted` (R18).
`ungradable` has a reason: `not_a_class` or `not_enough_evidence` (R9).

| State | Progress step shown (R10.3) |
|---|---|
| `uploading` | Uploaded (in progress) |
| `checking` | Checked |
| `queued` | Waiting in line, with place |
| `sending` | Sent to AI |
| `watching` | Watching |
| `scoring` | Scoring |
| `done`, `ungradable` | Done |

## 6. API

All inputs pass a Zod schema. All errors return `{ code, message }` with a safe message. No stack traces.

| Method and path | Does | Req |
|---|---|---|
| `POST /api/uploads` | Body: `{ fileName, size, contentType, durationSec? }`. Checks type, size, length. Reserves limits. Creates a token and a multipart upload. Returns `{ token, uploadId, partSize, partUrls[] }`. | R1, R4 |
| `POST /api/uploads/:token/complete` | Body: `{ uploadId, parts: [{ partNumber, etag }] }`. Completes the upload. Starts the Workflow. | R1, R5 |
| `POST /api/uploads/:token/abort` | Aborts the multipart upload. Gives the counts back. | R1.10 |
| `POST /api/links` | Body: `{ url }`. Checks the URL shape. Reserves limits. Starts the Workflow, which downloads. Returns `{ token }`. | R2, R4 |
| `GET /api/jobs/:token` | Returns state, step, queue place, time left, and the result when done. | R10, R11 |
| `GET /api/jobs/:token/video-url` | Returns a presigned GET URL, valid 15 min. | R11.3, R11.4 |
| `DELETE /api/jobs/:token` | Stops the job and deletes everything. | R18 |

Details:
- The client IP comes from `CF-Connecting-IP`. The Limiter stores only a salted SHA-256 hash of it.
- The token is 16 random bytes, base64url (22 characters). It is also the Workflow instance id.
- Part size is 16 MiB. A 500 MB file has at most 30 parts.
- Part URLs last 1 hour. The browser uploads 3 parts at once and retries each part 3 times.
- Unknown or expired token: `404` with "This result has expired or does not exist" (R13.4).

## 7. Limiter (Durable Object)

One instance, named `global`. SQLite storage. Methods are RPC calls.

| Method | Does |
|---|---|
| `reserve(ipHash, token, now)` | Refuses if the IP has 5 jobs in the last hour, the UTC day has 30 jobs, or 10 jobs wait in line. Else records the job. Returns `{ ok }` or `{ ok: false, code, retryAfterSec }`. |
| `enqueue(token)` | Adds the job to the end of the line. |
| `acquire(token, now)` | Gives a running slot if fewer than 3 run and this job is first in line. Returns `{ acquired }` or `{ position }`. |
| `release(token)` | Frees the slot. |
| `giveBack(token)` | Removes the job from the counts (queue timeout, upload abort). |
| `markDeleted(token)` / `isDeleted(token)` | Stops a late Workflow step from writing after a delete. |
| `alarm()` | Every minute while jobs are active: frees slots held over 30 min. Removes rows older than 8 days. |

All limits come from env vars (R4.11).

## 8. GradeWorkflow

Payload: `{ token, source: "upload" | "link", url? }`.
Every step that writes checks `isDeleted(token)` first.

| # | Step | Does | Retries |
|---|---|---|---|
| 1 | `download` (link only) | Validates the URL (section 9). Streams the body into an R2 multipart upload in 16 MiB parts. Stops past the max size. | 2 |
| 2 | `check-file` | Reads the header with range reads (section 10). Rejects bad files and deletes them. Returns `{ durationSec, mimeType }`. | 2 |
| 3 | `enqueue`, then loop `acquire-n` with `sleep 15 s` | Waits for a slot. Updates the queue place in `job.json`. After 30 min: fail with "Waited too long", `giveBack`. | 3 each |
| 4 | `gemini-start` | Starts a resumable upload. Returns the upload URL. | 3 |
| 5 | `gemini-chunk-n` | Reads 8 MiB from R2 by range. Sends it with the right offset. On retry, asks Gemini how many bytes it has (`query`) and resumes. The last chunk finalizes and returns the file name and URI. | 5 |
| 6 | `gemini-wait-n` with `sleep 10 s` | Polls the file until `ACTIVE`. Fails on `FAILED` or after 15 min. | 3 each |
| 7 | `analyse` | One `generateContent` call (section 11). Returns the raw JSON text and token counts. | 3, only on 429 and 5xx |
| 8 | `grade-and-save` | Parses, cleans, grades (section 12). Writes `result.json`. Sets `done` or `ungradable`. | 2 |
| 9 | `cleanup` | Deletes the Gemini file. Calls `release`. Runs on success and on failure (`try/finally` in `run`). | 3 |

Config: `limits.cpu_ms` stays at the default 30 s. No step is CPU heavy.
A terminated instance skips `cleanup`, so `DELETE /api/jobs/:token` does that cleanup itself.

## 9. Link guard (R2)

| Check | Rule |
|---|---|
| Scheme | `https` only |
| Host | No IP literals in private, loopback, link-local or reserved ranges (IPv4 and IPv6) |
| DNS | Resolve A and AAAA with DNS over HTTPS (`cloudflare-dns.com`). Refuse if any answer is in those ranges. |
| Redirects | `redirect: "manual"`. At most 3. Each hop passes the same checks. |
| Type | `Content-Type` starts with `video/` or is `application/octet-stream` |
| First bytes | Must hold an `ftyp` box (same check as section 10) |
| Size | Refuse when `Content-Length` is over the max. Stop the stream past the max. |
| Page links | `text/html` answer: "This link is a web page. Use a direct video file link, or upload the file." |

## 10. File checks (R3)

A small MP4/MOV box reader in `src/server/mp4.ts`. No library.

| Check | How |
|---|---|
| Real file | First box is `ftyp`. Brand is a known MP4 or QuickTime brand (`isom`, `mp41`, `mp42`, `avc1`, `qt  ` and similar). A PDF starts with `%PDF` and fails. |
| Find `moov` | Walk top-level box headers with 16-byte range reads. `moov` may sit at the start or the end. |
| Read `moov` | One range read. Refuse if `moov` is over 32 MB. |
| Length | `mvhd` duration divided by timescale. Supports version 0 and 1. |
| Tracks | Each `trak` → `mdia` → `hdlr` type. Need one `vide` and one `soun`. |
| Size | Stored object size against the max. |

The browser also checks extension, size and length (from a hidden `<video>` element) for fast feedback. The server checks decide.

## 11. Gemini call (R5, R6, R7)

Request, by REST with `fetch` (no SDK):

| Field | Value |
|---|---|
| Model | `GEMINI_MODEL` env var, default `gemini-3.8-flash` |
| Video part | `fileData: { fileUri, mimeType }` |
| Video part options | `videoMetadata: { fps: 0.2 }`, `mediaProcessing: "STATIC"` |
| `generationConfig.mediaResolution` | `MEDIA_RESOLUTION_LOW` |
| `generationConfig.responseFormat.text` | `{ mimeType: "APPLICATION_JSON", schema }` |
| Thinking and temperature | Use the model's documented defaults. Check the model page during the build. |
| Prompt | System text from `src/grading/prompt.ts`, with its own version |

The prompt holds:
- The rubric items, each with what 1, 3 and 5 look like, drawn from the reviewer notes.
- The class context rules from R7, including the name-tile rules.
- Evidence rules: timestamp, tag (`said`, `translated`, `seen`), short text, English only.
- "Not applicable" is allowed only for the 4 items in R6.1.
- A missing item scores 1, with the moment it should have happened.
- A "not a class" check with evidence.

Output schema (Zod in `src/grading/ai-schema.ts`, turned into JSON Schema with `z.toJSONSchema`):

```ts
{
  isClass: boolean,
  notClassEvidence: Evidence | null,
  teacher: { identified: boolean, evidence: Evidence | null },
  summary: string,                       // one line
  items: Array<{
    id: ItemId,                          // enum from the rubric
    score: 1 | 2 | 3 | 4 | 5 | null,     // null = not applicable
    notApplicableReason: string | null,
    reason: string,                      // one line
    evidence: Evidence[],
  }>,
  strengths: Array<{ itemId: ItemId, evidence: Evidence }>, // up to 3
  fixes: Array<{ itemId: ItemId, evidence: Evidence }>,     // up to 3
}
Evidence = { time: "mm:ss" | "h:mm:ss", tag: "said" | "translated" | "seen", text: string }
```

## 12. Cleaning and grading (R6, R8, R9, R17)

Pure functions in `src/grading/`. Same input, same output.

Cleaning (`sanitize.ts`):

| Rule | Action |
|---|---|
| Output fails Zod | Job fails: "The AI answer was not valid" |
| An item is missing or repeated | Job fails |
| `null` score on an item that may not be N/A | Job fails (R6.2) |
| Teacher not identified | Force "Teacher camera" and "Face and light" to N/A (R7.9) |
| Evidence time past the video end | Drop that evidence (R6.10) |
| Scored item with no evidence left | Drop the score (R6.9) |
| Strength or fix with a bad time | Drop it |

Grading (`grade.ts`), with `RUBRIC_VERSION` in `rubric.ts`:

1. Keep items with a score. Others drop out.
2. If `isClass` is false: `ungradable`, `not_a_class`.
3. If fewer than 6 items are kept: `ungradable`, `not_enough_evidence`.
4. Weighted mean `m` = sum(weight × score) / sum(weight) over kept items.
5. Score = round((m − 1) / 4 × 100).
6. Band: under 45 Poor, 45 to 64 Average, 65 to 84 Good, 85 and up Excellent.
7. Caps: "Teacher camera" = 1 or "Rapport and intro" = 1 caps the grade at Average. The result names the cap.

Flags (`flags.ts`): an item from the R17 table that scores 2 or lower adds its flag, with its evidence times.

Timeline points: every evidence time, marked "good" if its item scored 4 or 5, "needs work" if 1 or 2, else "neutral".

Cost (`pricing.ts`): input tokens × input price + (output + thinking tokens) × output price, using the price row for the run date.

## 13. Result file

`result.json` holds:

| Field | Holds |
|---|---|
| `token`, `createdAt`, `deleteAt` | IDs and dates |
| `video` | Length, size, type |
| `outcome` | `graded` or `ungradable` with reason |
| `grade`, `score`, `cap` | Grade, 0 to 100, cap used or null |
| `summary` | One line |
| `items[]` | Id, label, weight, score or N/A, reason, evidence |
| `flags[]` | Flag, item, times |
| `strengths[]`, `fixes[]` | Item, evidence |
| `timeline[]` | Time, item, kind |
| `meta` | Model id, rubric version, prompt version, token counts, cost, price date |

## 14. UI

All UI work uses the impeccable skill and follows `.kiro/steering/ui.md`.
The first UI task runs impeccable's setup and writes `PRODUCT.md` and `DESIGN.md`.

| Route | Holds | Req |
|---|---|---|
| `/` | Upload card (File tab with drag and drop, Link tab), "How grading works" in 3 steps, rubric with weights from `rubric.ts` | R1, R2, R19 |
| `/r/$token` | Progress while running. Then grade card, flags, strengths and fixes, player, timeline, item bars, rubric table, footer, Copy link, Delete now. | R10 to R12, R17, R18 |

Components:

| Component | Notes |
|---|---|
| `UploadCard` | Drop zone plus file picker. Shows percent and Cancel. Loading button text: "Uploading recording...". |
| `LinkForm` | Loading text: "Checking link...". |
| `ProgressSteps` | Ticks per step. Queue place. Rough time left. |
| `GradeGauge` | SVG bar in 4 labeled bands. Marker at the score, with the number. |
| `ItemBars` | SVG bars: score out of 5 and share of the total, with text values. |
| `ClassTimeline` | SVG line for the class length. Dots are buttons with labels. Shapes differ for good and needs-work, not only color. |
| `QualityFlags` | List with times, or "No quality issues found". |
| `VideoPlayer` | `<video>` with a presigned URL. Gets a new URL on error or before expiry. Shows the fallback note if the browser can't play it. |
| `Timestamp` | Button that seeks the player through a small React context. |
| `RubricTable` | Score, weight, reason, evidence with tags. |
| `DeleteDialog` | Confirm step. Loading text: "Deleting recording...". |

Charts are hand-made SVG. No chart library. Each chart has a text alternative.
Polling uses a small hook: every 3 s while active, stops on a final state.
Components are our own in `src/components/ui/`, built with Tailwind, AnimateIcons and Motion. See `DESIGN.md`.

### 14.1 Recent on this device (R20)

The list lives only in the browser. The server gains no new endpoint.

**Storage** (`src/lib/recent.ts`):

| Part | Rule |
|---|---|
| Key | `class-grader:recent:v1` in `localStorage` |
| Entry | `{ token, fileName, createdAt }`. Parsed with Zod on read. A bad entry is dropped, not fixed. |
| `readRecent()` | Drops entries older than 7 days. Returns at most 10, newest first. |
| `addRecent(entry)` | Removes any old entry with the same token, puts the new one first, cuts the list to 10 |
| `removeRecent(token)` | Removes one entry |
| No storage | Every call is wrapped in `try/catch`. On error, read gives `[]` and writes do nothing (R20.10). |

**When it changes:**

| Event | Change |
|---|---|
| Upload complete (`/complete` answers) | `addRecent`, then go to the result page (R20.1) |
| A row's job answers 404 | `removeRecent` (R20.6) |
| "Remove" in a row | `removeRecent` (R20.7) |
| "Delete now" succeeds (task 6.2) | `removeRecent` (R20.8) |

**UI** (`src/components/upload/RecentUploads.tsx`, on `/` under the upload card):

- Renders only in the browser, after mount, because `localStorage` does not exist on the server. Before mount it renders nothing, so there is no hydration mismatch and no empty frame.
- Hidden when the list is empty (R20.3).
- On mount, fetches `GET /api/jobs/:token` for every row at once (at most 10). Rows not yet final are fetched again every 10 s while the page is open.
- Each row is one link to `/r/$token`: file name, upload date, and a state badge. The badge is a colored dot plus a label (Checking, Waiting in line, Watching, Rejected, Failed). When done, it is the grade chip with its shape and score (R20.4).
- The "Remove" button is a separate icon button beside the link, with the label "Remove <file name> from this list".
- A footnote says: "Saved only in this browser. Clearing your browser data removes this list." (R20.9).

**Job API change:** when a job is `done`, `publicJob` adds `grade` and `score` from `result.json`, so a row can show the grade with one call. This lands with Group 3.

## 15. Config

Env vars (`wrangler.jsonc` `vars`, parsed with Zod in `src/server/env.ts`):

| Name | Default |
|---|---|
| `MAX_FILE_MB` | 500 |
| `MAX_MINUTES` / `MIN_MINUTES` | 90 / 2 |
| `PER_IP_PER_HOUR` | 5 |
| `DAILY_JOBS` | 30 |
| `MAX_RUNNING` / `MAX_QUEUE` | 3 / 10 |
| `MAX_QUEUE_WAIT_MIN` | 30 |
| `VIDEO_URL_TTL_SEC` | 900 |
| `GEMINI_MODEL` | `gemini-3.8-flash` |
| `GEMINI_FPS` | 0.2 |
| `R2_ACCOUNT_ID`, `R2_BUCKET_NAME` | Set per account |

Secrets (Cloudflare secrets, and `.dev.vars` locally):
`GEMINI_API_KEY`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `IP_HASH_SALT`.

Bindings: `BUCKET` (R2), `LIMITER` (Durable Object), `GRADE_WORKFLOW` (Workflow).

## 16. Folder layout

```
src/
  server.ts               Worker entry: fetch, exports Limiter and GradeWorkflow
  routes/                 Pages and API routes (TanStack Start)
  server/                 env, r2 (binding + S3 signing), jobs, limiter, workflow,
                          gemini, mp4, link-guard, token, errors, log
  grading/                rubric, prompt, ai-schema, sanitize, grade, flags,
                          pricing, time  (pure, shared with the UI)
  components/             App components; components/ui/ for our base components
  lib/                    Browser upload client, polling hook, recent list, formatting
scripts/
  calibration-add.ts      Saves one run's item scores (no evidence text)
  calibrate.ts            Re-grades saved scores, prints the table
  export-chat.ts          Chat JSONL to clean Markdown
calibration/              One JSON per run: batch, expected grade, item scores
tests/                    Vitest
```

## 17. Calibration (R14)

1. Raise `PER_IP_PER_HOUR` in Cloudflare.
2. Upload each sample to the live app, up to 2 times.
3. Run `pnpm calibration:add <token> <batch> <expected>` for each run. It fetches the result and keeps only item ids and scores.
4. Run `pnpm calibrate`. It prints batch, expected, score, grade, match.
5. Adjust weights or bands in `rubric.ts` if needed. Bump `RUBRIC_VERSION`. Re-run step 4. No new AI calls.
6. Set `PER_IP_PER_HOUR` back to 5.

## 18. Chat export (R15)

`scripts/export-chat.ts <transcript.jsonl> <out.md>`:
- Keeps user messages and assistant reply text only.
- Drops tool calls, tool output, injected context blocks and system text.
- Redacts API key and token patterns, emails, Windows user paths, and every name in a git-ignored `.redact-names.txt`.
- The exact JSONL shape is read from a real transcript in that task.

## 19. Tests (essential only)

| File | Covers |
|---|---|
| `tests/grade.test.ts` | Weight rescaling with N/A, band edges (44/45, 64/65, 84/85), both caps, fewer than 6 items |
| `tests/sanitize.test.ts` | Bad N/A fails, evidence past the end dropped, no-evidence score dropped, teacher-unknown rule, time parsing |
| `tests/mp4.test.ts` | Tiny hand-built byte buffers: `%PDF` fails, `ftyp` passes, `mvhd` v0 and v1 length, missing audio track |
| `tests/link-guard.test.ts` | Private, loopback, link-local and IPv6 ranges refused, public allowed |

No real video in tests. No network in tests.

## 20. Security notes

| Risk | Guard |
|---|---|
| Spend abuse | Per-IP, daily and queue limits in the Limiter. Size and length checks before any AI call. |
| Fake files | Header checks on the server. |
| SSRF through links | Section 9. |
| Leaked recordings | Private bucket. 15-min signed GET. 7-day lifecycle. Delete now. Gemini file deleted after use. |
| Guessing tokens | 128 random bits. No server list page. |
| Shared computer sees recent uploads | The list is per browser, says so, and each row can be removed. It holds file names and tokens, no video. |
| Secrets in logs | The logger drops values of known secret names and never logs URLs with signatures or class quotes. |
| Free tier training | Paid tier key only. Noted in the README. |

## 21. Open checks for the build

| Check | When |
|---|---|
| Audio tokens per second | First real run, from `usageMetadata` |
| Thinking and temperature defaults for `gemini-3.8-flash` | Before the Gemini task |
| TanStack Start server route API | Before the first API task |
| AnimateIcons hover API (`useIconHover`) | Before the first UI task |
| Kiro transcript JSONL shape | Before the export task |

## Sources

- [Workflows limits](https://developers.cloudflare.com/workflows/reference/limits/)
- [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)
- [R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)
- [R2 multipart objects](https://developers.cloudflare.com/r2/objects/multipart-objects/)
- [TanStack Start on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/tanstack-start/)
- [Gemini API discovery document (v1beta)](https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta)
- [Gemini 3.8 Flash model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash)
- [Gemini changelog](https://ai.google.dev/gemini-api/docs/changelog)
- [Agent Platform pricing](https://cloud.google.com/model-garden/pricing)
- [Video understanding (Agent Platform)](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/capabilities/video-understanding)
- [js-genai resumable uploader](https://github.com/googleapis/js-genai/blob/main/src/cross/_cross_uploader.ts)
- [Avara UI](https://avaraui.com) (ideas only) and its [registry](https://avaraui.com/r/registry.json)
- [AnimateIcons](https://github.com/Avijit07x/animateicons)
