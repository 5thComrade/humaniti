# Class Grader

Grades a recorded online chess class for children as **Poor, Average, Good or Excellent**, with timestamped evidence for every score. Built for 8x8.

Live app: [humaniti.dev-chiramel.workers.dev](https://humaniti.dev-chiramel.workers.dev/)

Upload an MP4 or MOV, or paste a direct `https` link to one. The AI watches and listens to the whole class. Code, not the AI, turns the item scores into the grade. Every claim on the result page is a button that jumps the video to that moment.

## How it works

Browser → R2 (signed multipart upload, the file never passes through the Worker) → Workflow → Gemini → `result.json` → result page

| Part | Job |
|---|---|
| Worker (TanStack Start) | Pages, API routes, signed R2 links |
| Limiter (one Durable Object) | Exact per-IP and daily counts, the job queue, 3 running slots |
| Workflow | Download (links), check the file header, wait in line, upload to Gemini in 8 MiB chunks, analyse, grade, save, clean up |
| R2 (private bucket) | `jobs/<token>/video`, `job.json`, `result.json`. Deleted after 7 days by a lifecycle rule. |
| Gemini (`gemini-3.8-flash`, paid tier) | One structured-output call over the whole video: 1 frame every 5 s at low resolution, full audio |

No database. No accounts. The result link holds a random 128-bit token and is the only way back to a result. A "Recent on this device" list keeps your own links in your browser only.

## How grading works

1. **Gemini scores 12 items** from 1 to 5. Each score needs evidence: a timestamp, a tag (`said`, `translated` or `seen`) and a short text. Any spoken language works. All output is in English.
2. **Code cleans the answer** (`src/grading/sanitize.ts`). Evidence past the end of the video is dropped, a score with no evidence left is dropped, and "not applicable" is allowed on only 4 items. A broken answer fails the job, never a guess.
3. **Code sets the grade** (`src/grading/grade.ts`). Weighted mean of the kept items, scaled to 0 to 100. Same scores, same grade.

| Item | Weight | Item | Weight |
|---|---|---|---|
| Energy and warmth | 22 | Including every child | 6 |
| Rapport and intro | 20 | Teacher camera | 6 |
| Homework | 10 | Clean screen share and tools | 6 |
| Clear conclusion | 10 | Calling kids by name | 4 |
| Self-intro time for new joiners | 8 | Face and light | 4 |
| Audio and video clarity | 2 | 8x8 background | 2 |

| Score | Grade |
|---|---|
| Under 45 | Poor |
| 45 to 64 | Average |
| 65 to 84 | Good |
| 85 and up | Excellent |

- **Caps:** a 1 on "Teacher camera" or "Rapport and intro" caps the grade at Average. The page says which cap applied.
- **No grade:** "Can't grade" when the video is clearly not a class, and "Not enough evidence" when fewer than 6 items have evidence.
- **Quality flags** (teacher not visible, poor face or light, messy screen share, poor audio or video, no 8x8 background) show when one of those items scores 2 or lower. They never change the grade.
- Weights, bands and caps live in `src/grading/rubric.ts` with `RUBRIC_VERSION`. The prompt lives in `src/grading/prompt.ts` with `PROMPT_VERSION`. Every result shows both.

## Calibration

The weights favor what the reviewer notes keep naming: energy, rapport, homework and the close. Items present even in weak classes, such as calling kids by name, weigh less.

`pnpm calibration:add` saves one run's item ids and scores (no evidence text, no names) to `calibration/`. `pnpm calibrate` re-grades them with the current rubric, with no AI call.

| Run | Reviewer | Score | Grade | Match |
|---|---|---|---|---|
| B392 | Known quality issue (Poor) | 41 | Poor | yes |
| B491 | Excellent | 78 | Good | no |
| B558 | Weak (Poor) | 33 | Poor | yes |

Rubric and prompt `2026-12-02.3`. **2 of 3 match.**

- B491's main miss is homework: the reviewer says homework was given, and the AI scored it 1. With homework found, B491 scores about 86 (Excellent).
- The samples cover only Excellent and Poor. The Good and Average bands rest on the reviewer notes alone.
- Each sample ran once at this version, so run-to-run variance is not measured yet.

## Cost and abuse guards

The link is public with no sign-in, so every guard stays on.

| Guard | Default |
|---|---|
| File type | MP4 or MOV, checked by the file header on the server |
| Size and length | 500 MB, 2 to 90 minutes, checked in the browser and on the server before any AI call |
| Per IP | 5 jobs per hour (salted IP hash only) |
| Whole app | 30 jobs per day, at most 10 waiting and 3 running |
| Links | `https` only. Private, local and link-local addresses are refused, after DNS and at every redirect (at most 3). |

A rejected file gives its count back. Real cost was **$0.09 to $0.11 per class** (46 to 60 min). All limits are env vars in `wrangler.jsonc`.

## Privacy

- Recordings stay in a private R2 bucket. Playback uses signed links that last 15 minutes.
- Objects are deleted after 7 days, or at once with **Delete now**.
- The Gemini file is deleted right after the analysis, on success and on failure.
- Gemini runs on the **paid tier only**. The free tier lets Google use the data for training.
- No recording, frame, transcript, teacher name or child name is in this repo. Calibration files hold scores only.

## Run it

Needs Node 22.12 or newer, pnpm, a Cloudflare account on Workers Paid, an R2 bucket and a paid-tier Gemini key.

```
pnpm install
cp .dev.vars.example .dev.vars   # fill in the 4 secrets
pnpm cf-typegen
pnpm dev
```

| Command | Runs |
|---|---|
| `pnpm check` | Biome, then the type check |
| `pnpm test` | Vitest: grading math, AI answer cleaning, MP4 header reader, link guard |
| `pnpm calibrate` | The calibration table |
| `pnpm export:chat <transcript.jsonl>` | Turns the Kiro chat into redacted Markdown |

Workers Builds deploys `master`: `pnpm check && pnpm test && pnpm build`, then `npx wrangler deploy`. Secrets live in Cloudflare secrets and a git-ignored `.dev.vars`.

## Mandatory skills

- **impeccable**: used for every change that renders on screen.

## Repo map

<<<<<<< Updated upstream
### Removing Tailwind CSS

If you prefer not to use Tailwind CSS:

1. Remove the demo pages in `src/routes/demo/`
2. Replace the Tailwind import in `src/styles.css` with your own styles
3. Remove `tailwindcss()` from the plugins array in `vite.config.ts`
4. Remove `@tailwindcss/vite` and `tailwindcss` from `package.json`

## Linting & Formatting

This project uses [Biome](https://biomejs.dev/) for linting and formatting. The following scripts are available:


```bash
pnpm lint
pnpm format
pnpm check
```


## Deploy to Cloudflare Workers

This project uses the Cloudflare Vite plugin (configured in `vite.config.ts`) and `wrangler.jsonc`:

1. Install Wrangler: `npm install -g wrangler`
2. Authenticate: `wrangler login`
3. Deploy: `npx wrangler deploy`

For production env vars, run `wrangler secret put MY_VAR` for each secret listed in `.env.example`. Public (non-secret) vars go in `wrangler.jsonc` under `vars`.

KV, D1, R2, and Durable Object bindings are configured in `wrangler.jsonc` — see https://developers.cloudflare.com/workers/wrangler/configuration/.



## Routing

This project uses [TanStack Router](https://tanstack.com/router) with file-based routing. Routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you render `{children}` in the `shellComponent`.

Here is an example layout that includes a header:

```tsx
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'My App' },
    ],
  }),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
	<HeadContent />
      </head>
      <body>
	<header>
	  <nav>
	    <Link to="/">Home</Link>
	    <Link to="/about">About</Link>
	  </nav>
	</header>
	{children}
	<Scripts />
      </body>
    </html>
  ),
})
```

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Server Functions

TanStack Start provides server functions that allow you to write server-side code that seamlessly integrates with your client components.

```tsx
import { createServerFn } from '@tanstack/react-start'

const getServerTime = createServerFn({
  method: 'GET',
}).handler(async () => {
  return new Date().toISOString()
})

// Use in a component
function MyComponent() {
  const [time, setTime] = useState('')

  useEffect(() => {
    getServerTime().then(setTime)
  }, [])

  return <div>Server time: {time}</div>
}
```

## API Routes

You can create API routes by using the `server` property in your route definitions:

```tsx
import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: () => json({ message: 'Hello, World!' }),
    },
  },
})
```

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/people')({
  loader: async () => {
    const response = await fetch('https://swapi.dev/api/people')
    return response.json()
  },
  component: PeopleComponent,
})

function PeopleComponent() {
  const data = Route.useLoaderData()
  return (
    <ul>
      {data.results.map((person) => (
	<li key={person.name}>{person.name}</li>
      ))}
    </ul>
  )
}
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).



# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).

For TanStack Start specific documentation, visit [TanStack Start](https://tanstack.com/start).
=======
| Path | Holds |
|---|---|
| `src/grading/` | Rubric, prompt, AI answer schema, cleaning, grading, flags, cost. Pure and tested. |
| `src/server/` | Limiter, Workflow, Gemini client, R2, MP4 reader, link guard, delete |
| `src/routes/` | Pages and API routes |
| `src/components/` | Our own UI: Tailwind, AnimateIcons, Motion |
| `.kiro/specs/class-grader/` | Requirements, design, tasks |
| `.kiro/steering/` | How we work: workflow, tech, security, UI |
| `ai-history/chat.md` | The AI chat history, redacted |
| `WRITEUP.md` | Approach, what worked, limits |
>>>>>>> Stashed changes
