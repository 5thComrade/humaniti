---
inclusion: always
---

# Tech stack and code rules

## Stack

| Area | Choice |
|---|---|
| Language | TypeScript (strict) |
| App | TanStack Start (React 19, file-based routing), Vite |
| Styles | Tailwind CSS v4 |
| Components | Our own, in `src/components/ui/`, built with Tailwind, AnimateIcons and Motion. No component library. Avara UI is a source of ideas only. |
| Font | Geist and Geist Mono, served from the app |
| Icons | AnimateIcons (`@animateicons/react/lucide`) only |
| Motion | `motion`, for small purposeful micro-animations only |
| Lint and format | Biome |
| Validation | Zod, for every input |
| Tests | Vitest |
| Package manager | pnpm |
| Hosting | Cloudflare Workers, deployed by Workers Builds from `master` |
| Storage | R2, private bucket. No database. |
| Jobs | Cloudflare Workflows |
| Counters | One Durable Object for rate and budget limits |
| AI | Gemini API, paid tier only |

## Code rules

- Validate every input with Zod at the trust boundary: HTTP bodies, query params, env vars, AI output.
- Parse AI output with a Zod schema. Treat a failed parse as an error, never as a guess.
- Code, not the model, turns item scores into a grade. Same scores, same grade.
- Keep grading weights, bands and caps in one module, with a version string.
- Keep limits (size, length, rate, daily cap) in env vars with safe defaults.
- Small modules with one job each. No dead code.
- No `console.log` in committed code. Use a small logger that never prints secrets.

## Git

- Work on a feature branch. Merge to `master` by pull request.
- No Git hooks. Cloudflare's build runs the checks.
