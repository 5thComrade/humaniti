# Requirements: Class Grader

## Summary

8x8 runs online chess classes for children and records them.
This app takes one class recording and grades it Poor, Average, Good or Excellent.
It explains the grade with specific, timestamped evidence.
The AI watches and listens to the real video.
Code, not the AI, turns the item scores into the grade.

## Words used here

| Word | Meaning |
|---|---|
| Recording | One class video file (MP4 or MOV) |
| Job | One analysis of one recording |
| Item | One rubric line, for example "Homework" |
| Evidence | A timestamp plus a quote or a short note of what was seen |
| Result | The JSON file that holds a job's scores, evidence and grade |
| Token | The random ID in a result link |

## Fixed limits

All limits are env vars with these defaults.

| Limit | Default |
|---|---|
| Max file size | 500 MB |
| Max length | 90 min |
| Min length | 2 min |
| Files per job | 1 |
| Jobs per IP | 5 per hour |
| Jobs for the whole app | 30 per day (UTC) |
| Jobs running at once | 3 |
| Jobs waiting in line | 10 |
| Max wait in line | 30 min |
| Signed video URL life | 15 min |
| Data kept | 7 days |

---

## R1. Upload a recording

**Story:** As a reviewer, I want to drop a recording on the page, so that I can grade it fast.

1. THE SYSTEM SHALL accept a file by drag and drop and by a normal file picker.
2. THE SYSTEM SHALL accept one file at a time.
3. WHEN the file is not `.mp4` or `.mov`, THE SYSTEM SHALL refuse it in the browser and say which types work.
4. WHEN the file is over the max size, THE SYSTEM SHALL refuse it in the browser and show the limit.
5. WHEN the browser can read the length and it is outside the min or max, THE SYSTEM SHALL refuse it and show the limits.
6. THE SYSTEM SHALL upload the file from the browser straight to R2 with signed multipart URLs.
7. THE SYSTEM SHALL never send the file body through a Worker request.
8. WHILE uploading, THE SYSTEM SHALL show percent done and a "Cancel" button.
9. WHEN an upload part fails, THE SYSTEM SHALL retry it up to 3 times, then show an error with "Try again".
10. WHEN the user cancels, THE SYSTEM SHALL abort the multipart upload so no part is left in R2.

## R2. Submit a direct link

**Story:** As a reviewer, I want to paste a link to a video file, so that I do not have to download it first.

1. THE SYSTEM SHALL accept only `https` links.
2. THE SYSTEM SHALL refuse links whose host resolves to a private, local or link-local address.
3. THE SYSTEM SHALL follow at most 3 redirects and check each target with the same rules.
4. WHEN the response type is not a video type, or the first bytes are not MP4 or MOV, THE SYSTEM SHALL stop and say "This link is not a direct video file".
5. WHEN the declared size is over the max, THE SYSTEM SHALL refuse the link before download.
6. WHILE downloading, THE SYSTEM SHALL stop as soon as the bytes pass the max size.
7. THE SYSTEM SHALL stream the download into R2. It SHALL NOT hold the whole file in memory.
8. WHEN the link is a page, such as a Zoom, Drive or Dropbox share page, THE SYSTEM SHALL say to use a direct file link or upload the file.
9. AFTER the download, THE SYSTEM SHALL treat the file the same as an upload (R3 onward).

## R3. Check the file on the server

**Story:** As the owner, I want every file checked on the server, so that fake or huge files never reach the AI.

1. THE SYSTEM SHALL read the file header from R2 and check for a valid MP4 or MOV `ftyp` box.
2. WHEN the header check fails, THE SYSTEM SHALL reject the job with "This file is not a real MP4 or MOV video", even if the name ends in `.mp4`.
3. THE SYSTEM SHALL check the stored size against the max size.
4. THE SYSTEM SHALL read the length from the file's own header (`mvhd`), wherever it sits in the file.
5. WHEN the length cannot be read, THE SYSTEM SHALL reject the job with a clear message.
6. WHEN the length is outside the min or max, THE SYSTEM SHALL reject the job and show the limits.
7. THE SYSTEM SHALL read the track list from the header and require one video track and one audio track.
8. WHEN there is no audio track, THE SYSTEM SHALL reject the job with "This file has no sound".
9. WHEN there is no video track, THE SYSTEM SHALL reject the job with "This file has no picture".
10. THE SYSTEM SHALL do all these checks before any AI call.
11. WHEN a job is rejected, THE SYSTEM SHALL delete the file from R2.

## R4. Limit abuse and spend

**Story:** As the owner, I want hard limits, so that a public link cannot drain the budget.

1. THE SYSTEM SHALL count jobs per IP and for the whole app in one Durable Object, with exact counts.
2. THE SYSTEM SHALL check the limits when a job is requested, before any upload or download starts.
3. WHEN the per-IP limit is hit, THE SYSTEM SHALL refuse with "Try again in N minutes".
4. WHEN the daily app limit is hit, THE SYSTEM SHALL refuse with "Daily limit reached, try again tomorrow".
5. WHEN 3 jobs are already running, THE SYSTEM SHALL put the new job in line and show its place, for example "Waiting in line, 2nd".
6. A job SHALL count against the per-IP and daily limits as soon as it is requested. WHEN the server check rejects the file (R3), THE SYSTEM SHALL give its counts back, because a rejected file never reaches the AI.
7. WHEN 10 jobs are already waiting, THE SYSTEM SHALL refuse with "The app is busy, try again in a few minutes".
8. WHEN a job waits in line for over 30 min, THE SYSTEM SHALL fail it with "Waited too long, try again" and give its counts back.
9. WHEN a job ends (success, failure, rejection or deletion), THE SYSTEM SHALL free its running slot and start the next job in line.
10. WHEN a running job is stuck for over 30 min, THE SYSTEM SHALL free its slot.
11. THE SYSTEM SHALL read all limits from env vars, so the owner can raise them without a code change.
12. THE SYSTEM SHALL use the Gemini paid tier only.

## R5. Analyse the recording

**Story:** As a reviewer, I want the AI to watch and listen to the whole class, so that the grade reflects what really happened.

1. THE SYSTEM SHALL run each job as a Cloudflare Workflow with these steps: upload to Gemini, wait until the file is active, analyse, grade, save.
2. THE SYSTEM SHALL stream the video from R2 to the Gemini Files API. It SHALL NOT hold the whole file in memory.
3. THE SYSTEM SHALL use the current Gemini Flash model. The exact model id is fixed in `design.md`.
4. THE SYSTEM SHALL use low media resolution, about 1 frame every 5 seconds, and the full audio.
5. THE SYSTEM SHALL make one structured-output call with a JSON schema for the rubric.
6. THE SYSTEM SHALL parse the AI output with Zod. A failed parse SHALL count as a failure, not a guess.
7. WHEN a step fails for a temporary reason, THE SYSTEM SHALL retry it with backoff, at most 3 times.
8. THE SYSTEM SHALL delete the Gemini file after the analysis, on success and on failure.
9. THE SYSTEM SHALL record the model id, rubric version and token counts in the result.

## R6. Score each rubric item with evidence

**Story:** As a reviewer, I want every score backed by a moment in the video, so that I can trust and check it.

1. THE SYSTEM SHALL score these items 1 to 5. Only the items marked "Yes" may be "not applicable":

| Item | Weight | May be not applicable |
|---|---|---|
| Energy and warmth | 18 | No |
| Rapport and intro | 16 | No |
| Clear conclusion | 8 | No |
| Self-intro time for new joiners | 8 | Yes |
| Homework | 8 | No |
| Calling kids by name | 8 | No |
| Including every child | 8 | No |
| Teacher camera | 8 | Yes |
| Face and light | 6 | Yes |
| Clean screen share and tools | 6 | Yes |
| Audio and video clarity | 4 | No |
| 8x8 background | 2 | No |

2. WHEN the AI marks any other item "not applicable", THE SYSTEM SHALL treat the output as invalid.
3. WHEN something is missing, such as no homework, THE SYSTEM SHALL score it 1. Its evidence SHALL be the moment it should have happened, for example "52:10, seen: class ends, no homework given".
4. Each scored item SHALL have at least one piece of evidence.
5. Each piece of evidence SHALL have a timestamp, a tag and a short text.
6. The tag SHALL be one of: "said" (an English quote), "translated" (a quote translated into English), "seen" (a note of what was seen).
7. THE SYSTEM SHALL accept recordings in any spoken language.
8. THE SYSTEM SHALL write all result text in English.
9. WHEN an item has no evidence, THE SYSTEM SHALL drop its score.
10. WHEN a timestamp is past the end of the video, THE SYSTEM SHALL drop that evidence.
11. Each item SHALL have a one-line reason in plain words.
12. THE SYSTEM SHALL return the top 3 strengths and top 3 fixes, each with a timestamp.
13. A "not applicable" item SHALL say why, for example "No new joiners in this class".

## R7. Apply the class context rules

**Story:** As a reviewer, I want the AI to know what is normal in these classes, so that the teacher is not marked down unfairly.

1. THE SYSTEM SHALL tell the AI that the teacher is the host who leads, shares the screen and speaks most.
2. THE SYSTEM SHALL ask the AI to name the teacher's tile once, with a timestamp.
3. THE SYSTEM SHALL tell the AI that name tiles with cameras off while people join are normal.
4. THE SYSTEM SHALL tell the AI that a small teacher tile during screen share counts as camera on.
5. THE SYSTEM SHALL tell the AI that a child's camera (a hand, a ceiling) is not the teacher's fault.
6. THE SYSTEM SHALL tell the AI that camera off counts only after the class starts, with timestamps.
7. THE SYSTEM SHALL tell the AI that a teacher tile showing only a name while teaching counts as camera off.
8. THE SYSTEM SHALL tell the AI to use the name tiles to check the names it hears and to see who is speaking.
9. WHEN the AI cannot tell who the teacher is, THE SYSTEM SHALL mark "Teacher camera" and "Face and light" as not applicable.

## R8. Turn scores into a grade

**Story:** As the owner, I want the grade to come from code, so that the same scores always give the same grade.

1. THE SYSTEM SHALL drop not-applicable and no-evidence items, then scale the other weights up to 100%.
2. THE SYSTEM SHALL turn the weighted 1-to-5 average into a score from 0 to 100, where 1 is 0 and 5 is 100.
3. THE SYSTEM SHALL map the score to a grade:

| Score | Grade |
|---|---|
| Under 45 | Poor |
| 45 to 64 | Average |
| 65 to 84 | Good |
| 85 and up | Excellent |

4. WHEN "Teacher camera" scores 1, THE SYSTEM SHALL cap the grade at Average.
5. WHEN "Rapport and intro" scores 1, THE SYSTEM SHALL cap the grade at Average.
6. WHEN a cap changes the grade, THE SYSTEM SHALL say which cap and why.
7. THE SYSTEM SHALL keep weights, bands and caps in one module with a version string.
8. Weights and bands MAY change after calibration (R14). The version string SHALL change with them.

## R9. Refuse to grade when it is not fair

**Story:** As a reviewer, I want no grade rather than a wrong one, so that I am not misled.

1. WHEN the AI says, with evidence, that the video is not a class, THE SYSTEM SHALL show "Can't grade: this does not look like a class" and no grade.
2. WHEN fewer than 6 items have evidence, THE SYSTEM SHALL show "Not enough evidence to grade" and the items it found.
3. WHEN the analysis fails, THE SYSTEM SHALL show "Analysis failed", a short reason and a "Try again" button.
4. A retry SHALL count against the limits in R4.

## R10. Show progress

**Story:** As a reviewer, I want to see where my job is, so that I know it is working.

1. THE SYSTEM SHALL give each job a random token with at least 128 bits.
2. THE SYSTEM SHALL send the user to the result page as soon as the job starts.
3. THE SYSTEM SHALL show these steps with ticks: Uploaded, Checked, Waiting in line (only when queued), Sent to AI, Watching, Scoring, Done.
4. THE SYSTEM SHALL poll a status endpoint every few seconds while the job runs, and stop when it ends.
5. THE SYSTEM SHALL show a rough time left, based on the video length.
6. WHEN the user closes and reopens the link, THE SYSTEM SHALL show the current state.

## R11. Show the result

**Story:** As a reviewer, I want one page that shows the grade and the proof, so that I can check it quickly.

1. THE SYSTEM SHALL show, top to bottom: grade card, quality flags (R17), strengths and fixes, video player, rubric table, footer.
2. The grade card SHALL show the grade, the score out of 100 and a one-line summary.
3. The video player SHALL play the recording from a signed URL that lasts 15 min.
4. WHEN the signed URL expires, THE SYSTEM SHALL get a new one without a page reload.
5. Every timestamp SHALL be a button that jumps the player to that moment.
6. WHEN the browser cannot play the file, THE SYSTEM SHALL say "Your browser can't play this file" and still show the full result, with timestamps as text.
7. The rubric table SHALL show each item's score, weight, reason and evidence with tags.
8. The footer SHALL show the model id, rubric version, AI cost (for example "AI cost: $0.14"), "AI-made, check the evidence" and "Deleted on <date>".
9. THE SYSTEM SHALL work out the AI cost from the token counts and a price table in code, with the price date.
10. THE SYSTEM SHALL show a "Copy link" button, because the link is the only way back.

## R12. Show clear graphs

**Story:** As a company user, I want the grade and its causes drawn, so that I see the direction at a glance.

1. THE SYSTEM SHALL show a grade gauge: the score on a bar split into the 4 grade bands.
2. THE SYSTEM SHALL show item bars: each item's score and its share of the total.
3. THE SYSTEM SHALL show a class timeline: the video length, with good and bad moments as dots.
4. Clicking a timeline dot SHALL jump the player to that moment.
5. Every graph SHALL have text labels and values. Color SHALL never be the only signal.
6. Every graph SHALL work with the keyboard and have a text alternative for screen readers.

## R13. Keep recordings private

**Story:** As 8x8, I want recordings kept private and short-lived, so that children's classes stay safe.

1. THE SYSTEM SHALL store recordings and results in a private R2 bucket.
2. THE SYSTEM SHALL have no server list of jobs and no search. Only the token link opens a result. The "Recent on this device" list (R20) lives only in the user's browser.
3. An R2 lifecycle rule SHALL delete recordings and results after 7 days.
4. WHEN a token is unknown or expired, THE SYSTEM SHALL show "This result has expired or does not exist".
5. THE SYSTEM SHALL keep secrets in Cloudflare secrets and a git-ignored `.dev.vars`.
6. THE SYSTEM SHALL never log a secret, a signed URL or a quote from a class.
7. The repo SHALL hold no recording, frame, transcript, audio, teacher name or child name.

## R14. Calibrate on the samples

**Story:** As the owner, I want the weights tested on known classes, so that the grades match the reviewers.

1. THE SYSTEM SHALL run each sample recording up to 2 times through the live app.
2. The expected grades SHALL be:

| Batch | Reviewer label | Expected grade |
|---|---|---|
| B491 | Excellent | Excellent |
| B558 | Weak | Poor |
| B392 | Known quality issue | Poor |

3. For the calibration hour, the owner SHALL raise the per-IP limit in Cloudflare, then set it back.
4. THE SYSTEM SHALL save each run's item scores in `calibration/`, with the batch ID and expected grade.
3. Calibration files SHALL hold no evidence text, no names and no video data.
4. A script SHALL re-grade the saved scores with the current weights, with no AI call.
5. The script SHALL print a table: batch ID, expected grade, score, grade, match.
6. The README SHALL report the result and the gap in samples (see R16).

## R15. Export the AI chat history

**Story:** As the candidate, I want a clean export of this chat, so that I can submit it safely.

1. A script SHALL turn a Kiro chat transcript (JSONL) into Markdown.
2. It SHALL keep only the user's messages and the assistant's replies. It SHALL drop tool calls, tool output and injected context.
3. It SHALL remove secrets, API keys, tokens, emails, local user paths and names from a git-ignored list.
4. It SHALL write to a file the user reviews before it goes in the repo.
5. The transcript and the name list SHALL never be committed.

## R16. Docs and code quality

**Story:** As a reviewer of the code, I want it clean and documented, so that I can judge it quickly.

1. The README SHALL say what the app is, how to run it, how grading works, and the calibration result.
2. The README SHALL list the mandatory skills by name: impeccable.
3. The README SHALL say the samples cover Excellent and Poor only, so the Good and Average bands rest on reviewer notes.
4. `WRITEUP.md` SHALL hold at most 300 words: approach, what worked or failed, limits.
5. The code SHALL pass Biome and the TypeScript check.
6. Tests SHALL cover grading math, AI output parsing and file header checks. No more.
7. Workers Builds SHALL run the checks and deploy from `master`.
8. All UI SHALL follow `.kiro/steering/ui.md`.

## R17. Show quality flags

**Story:** As 8x8, I want known quality issues listed on their own, so that they match how our reviewers work.

1. THE SYSTEM SHALL set flags in code, from item scores. The AI SHALL NOT set them.
2. WHEN one of these items scores 2 or lower, THE SYSTEM SHALL show its flag:

| Item | Flag |
|---|---|
| Teacher camera | Teacher not visible |
| Face and light | Poor face or light |
| 8x8 background | No 8x8 background |
| Clean screen share and tools | Messy screen share |
| Audio and video clarity | Poor audio or video |

3. Each flag SHALL show the item's evidence timestamps.
4. Flags SHALL NOT change the grade. Caps in R8 do that.
5. WHEN there are no flags, THE SYSTEM SHALL say "No quality issues found".

## R18. Delete now

**Story:** As a reviewer, I want to delete a recording myself, so that it does not wait 7 days.

1. THE SYSTEM SHALL show a "Delete now" button on the result page.
2. THE SYSTEM SHALL ask the user to confirm before deleting.
3. WHEN confirmed, THE SYSTEM SHALL delete the recording and the result from R2.
4. WHEN the job is still running or waiting, THE SYSTEM SHALL also stop it, delete the Gemini file and free its slot.
5. AFTER deleting, THE SYSTEM SHALL show "Deleted" and a link to grade another class.
6. Anyone with the link MAY delete, because the link is the only key.

## R19. Home page and screen sizes

**Story:** As a first-time visitor, I want to see what the app does and start at once, so that I do not need help.

1. THE SYSTEM SHALL show on the home page: the upload card (file or link), a short 3-step "How grading works", and the rubric with weights.
2. THE SYSTEM SHALL read the rubric and weights on the home page from the grading module, so it never drifts from the code.
3. THE SYSTEM SHALL be built for desktop first.
4. THE SYSTEM SHALL still work on a phone: no sideways scroll, all actions reachable.

## R20. Recent uploads on this device

**Story:** As a reviewer, I want to find my recent uploads again, so that I do not lose a result when I leave its page.

1. WHEN an upload starts a job, THE SYSTEM SHALL save its token, file name and upload time in this browser's local storage.
2. THE SYSTEM SHALL keep at most 10 entries, newest first.
3. WHEN there is at least one entry, THE SYSTEM SHALL show a "Recent on this device" list on the home page. WHEN there is none, the list SHALL not show.
4. Each row SHALL show the file name, the upload date and the current state, plus the grade when done. The row SHALL link to its result page.
5. THE SYSTEM SHALL read each row's state from `GET /api/jobs/:token`. It SHALL NOT add any server endpoint that lists jobs.
6. WHEN a job answers 404, or its entry is older than 7 days, THE SYSTEM SHALL drop the entry.
7. Each row SHALL have a "Remove" button that removes the entry from this device only. The recording is not deleted.
8. WHEN the user deletes a job with "Delete now" (R18), THE SYSTEM SHALL drop its entry.
9. THE SYSTEM SHALL say that the list lives only in this browser.
10. WHEN local storage is not available, THE SYSTEM SHALL hide the list, and uploads SHALL still work.

---

## Out of scope

| Item | Why |
|---|---|
| Accounts, sign-in, teams | No auth for the challenge |
| A database or history page | One JSON result per job is enough |
| Zoom, Drive or Dropbox page links | Only direct file links |
| Many files per job | One recording per job |
| A rubric editor | Rubric lives in code |
| Email or push alerts | The page polls |
| Dark mode | Light theme only for now |
| Other languages for the UI | English UI only |
| Live or streaming classes | Recorded files only |
| Teacher-level reports across classes | Batch IDs are not teacher IDs |
| Upload history across devices | Needs accounts. R20 is per browser only. |
| Preview environments | One environment only |

## Do not build on this yet

- Do not use these grades for real hiring or pay decisions. The rubric is calibrated on 3 recordings.
- Do not add company accounts on top of token links. Token links have no owner.
- Safe order for company use:

| Step | Work |
|---|---|
| 1 | Sign-in and companies |
| 2 | A database for jobs and results |
| 3 | More labeled samples, at least 3 per grade |
| 4 | Re-calibrate, then allow a rubric per company |

## Suggested next steps (optional)

- Add a human review step: a coach confirms or changes the grade, and the app learns the weights from it.
- Collect labeled Good and Average recordings to tighten the middle bands.
- Run each job twice and show how much the scores agree, as a confidence signal.
- Try Gemini's newer video modes and compare cost and accuracy on the samples.
- Test on Safari before production.
