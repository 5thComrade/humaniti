# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary:** an 8x8 reviewer or coach lead at a desk. They grade one class recording at a time. They need the grade and the proof in seconds, and they check the proof against the video.
- **Now:** challenge reviewers who test the app with a recording they have not seen.
- **Later:** companies that grade many class recordings.

## Product Purpose

Class Grader takes one recording of an online chess class for children and grades it Poor, Average, Good or Excellent. It explains the grade with timestamped evidence from the real video and audio. Success means a reviewer agrees with the grade after checking a few moments, and spends less time than watching the class.

## Positioning

- Every claim links to a moment in the video that the reviewer can click and check.
- Code, not the AI, sets the grade from the item scores. The same scores always give the same grade.
- It refuses to grade rather than guess: "Can't grade" and "Not enough evidence" are real outcomes.

## Operating Context

- Recordings are Zoom-style calls: name tiles while people join, screen share of a chess board or puzzles, a small teacher tile, children with cameras on or off.
- Classes may be in any language. All result text is in English.
- One recording per job. A job takes minutes. The result link is the only way back to it.
- Recordings and results are deleted after 7 days, or at once with "Delete now".

## Capabilities and Constraints

- Upload an MP4 or MOV (drag and drop or file picker), or paste a direct `https` link to one.
- Hard limits: 500 MB, 2 to 90 minutes, 5 jobs per IP per hour, 30 jobs per day.
- Result: grade, score out of 100, quality flags, strengths and fixes, video player, timeline, item bars, rubric table, AI cost.
- No accounts, no database, no history page, no list of results.
- English UI only. Light theme only for now.
- Terms: recording, job, item, evidence, result, flag. Batch IDs (for example B491) only, never teacher or child names.

## Brand Commitments

- Product name: **Class Grader**, with "for 8x8 chess classes" under the name.
- No 8x8 logo. We do not own it.
- "humaniti" is the repo name only. It never shows in the UI.

## Evidence on Hand

- Reviewer notes and grades for sample batches (B491, B472, B552, B435, B516, B558, B482, B392, B441). Kept out of the repo except batch IDs and grades.
- No customers, testimonials, accuracy numbers or pricing exist. Do not invent them. Calibration results come later from 3 samples only.

## Product Principles

1. Proof before verdict: never show a claim without the moment that backs it.
2. Honest uncertainty: say "Can't grade" instead of a weak guess, and show progress as it really is.
3. Fast to scan: the grade and the main reason are readable in a few seconds.
4. Private by default: recordings are confidential and short-lived.

## Accessibility & Inclusion

- Charts never rely on color alone. They carry labels and values.
- Everything works by keyboard, with visible focus.
- Motion respects reduced-motion settings.
