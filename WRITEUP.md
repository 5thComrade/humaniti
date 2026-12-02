# Write-up

## Approach

Gemini watches and listens to the whole class in one structured-output call: 1 frame every 5 seconds at low resolution, plus full audio. It scores 12 rubric items drawn from the reviewer notes. Every score must carry a timestamp and a quote or a note of what was seen. Code then cleans the answer, drops scores without evidence, and turns the weighted scores into the grade. The same scores always give the same grade, and the page links every claim to its moment in the video.

It runs on Cloudflare Workers. Uploads go straight to a private R2 bucket. A Workflow runs the job, a Durable Object enforces exact limits, and nothing is kept past 7 days.

## What worked

- Evidence-first scoring. Reviewers can check any claim in one click.
- Grading in code, with versioned weights. Calibration re-grades saved scores at no cost.
- Real cost of about $0.10 per class.

## What failed or needed fixing

- The first prompt was too generous: a weak class (B558) scored Good. Stricter anchors, such as "a plain hello is a 2", and weights that favor what reviewers name moved it to Poor.
- The model copied an example timestamp from the prompt into its evidence. I removed concrete times from the prompt.
- Gemini returns 403 for a missing file, and file checks fail now and then. Retries and HTTP codes in the errors fixed both.

## Limits

- Calibration rests on 3 recordings, covering Excellent and Poor only. 2 of 3 match. The Excellent sample lands at Good: the AI found no homework, while the reviewer notes say homework was given.
- Run-to-run variance is not measured yet.
- Tone is judged from low-resolution frames and audio, so scores may drift between runs.
