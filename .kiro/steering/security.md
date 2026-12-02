---
inclusion: always
---

# Security, privacy and cost

## Recordings are confidential

- Never commit a recording, a frame, a transcript or an audio clip.
- Never copy a recording into this repo folder, not even for a moment.
- Keep sample recordings outside the repo. Refer to them by path only in local notes.
- Never put teacher or child names in the repo. Use batch IDs (for example B491) only.
- Uploads go to a private R2 bucket. A lifecycle rule deletes them after 7 days.
- Delete the Gemini file right after the analysis, success or failure.
- Video playback uses short-lived signed URLs only.

## Secrets

- Secrets live in Cloudflare secrets and in a git-ignored `.dev.vars`.
- Never commit, print, log or echo a secret. Not in errors, not in tests.
- Use the Gemini paid tier only. The free tier lets Google train on the data.

## Public link, no auth

Anyone can reach the app, so every upload costs real money. Keep all guards on:

| Guard | Rule |
|---|---|
| File type | MP4 or MOV, checked by the file header, not the name |
| File size | Hard limit, checked in the browser and on the server |
| Video length | Hard limit, read from the file header before any AI call |
| Per-IP limit | Exact count in the Durable Object |
| Daily app limit | Exact count in the Durable Object |
| Google budget | Alerts only. The daily app limit is the real stop. |

## Links from users

- Accept `https` links that point straight at an MP4 or MOV file.
- Block private, local and link-local addresses.
- Check type and size before and during the download.
