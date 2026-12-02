# Design

Status: look direction for approval (task 2.1). After the pages are built, this file is updated to match what shipped.

## Direction

| Part | Choice |
|---|---|
| Mode | Operate. The visitor came to get a job done: upload, wait, read the grade, check the proof. |
| Look | Modern, clean SaaS for an AI-native product. Light theme only. |
| Sits beside | Linear (calm density, crisp type), Vercel dashboard (neutral ink, clear states), Loom (video with a timeline of moments). |
| Signature move | **The proof strip.** Under the video, the class is one horizontal line. Each claim is a marker at its moment: up-triangle for good, down-triangle for needs work, dot for neutral. Click a marker, the video jumps there, and the matching rubric row lights up. |
| Not this | No dark hero, no glow, no gradient blobs, no glass, no "AI sparkle" decoration, no fake stats. |

## Color

Ink on a cool white ground. Color does real jobs only: grade bands, states and the proof strip.

| Token | Value | Job |
|---|---|---|
| `--ground` | `oklch(0.985 0.003 250)` | Page background |
| `--surface` | `oklch(1 0 0)` | Cards, table, panels |
| `--line` | `oklch(0.92 0.006 250)` | Borders, dividers |
| `--ink` | `oklch(0.22 0.02 260)` | Text, primary button |
| `--ink-2` | `oklch(0.45 0.015 260)` | Secondary text |
| `--ink-3` | `oklch(0.55 0.012 260)` | Hints, placeholders, steps not reached yet (4.5:1 on white) |
| `--accent` | `oklch(0.52 0.19 268)` | Focus ring, links, "AI is working" state |
| `--accent-strong` | `oklch(0.45 0.2 268)` | Primary button hover |
| `--accent-soft` | `oklch(0.95 0.03 268)` | Selected row, drop zone fill |
| `--band` | `oklch(0.962 0.024 268)` | Tinted band behind the top 400 px of every page |

Primary buttons, the logo mark and the drop zone use the accent. Done steps and passed checks use the Excellent green. The home page shows the 4 grades as colored chips with their score ranges.

Grade scale. Each band also has a text label and a shape, so color is never the only signal.

| Grade | Color | Soft fill | Mark |
|---|---|---|---|
| Poor | `oklch(0.55 0.19 25)` | `oklch(0.96 0.03 25)` | Down-triangle |
| Average | `oklch(0.68 0.15 70)` | `oklch(0.97 0.04 80)` | Dot |
| Good | `oklch(0.55 0.13 230)` | `oklch(0.96 0.03 230)` | Up-triangle |
| Excellent | `oklch(0.55 0.14 155)` | `oklch(0.96 0.04 155)` | Star |

State colors: error uses the Poor red, warning uses the Average amber, success uses the Excellent green. Text on soft fills stays `--ink`. Amber is too light for text, so text in the Average color uses `--average-ink` (`oklch(0.5 0.12 62)`).

## Type

Geist is a modern sans made for product screens: clean shapes, crisp at small sizes, clear numbers. Geist Mono shares its shapes, so scores and timestamps line up in columns.

| Role | Face | Size / line height | Weight |
|---|---|---|---|
| UI and body | Geist (variable) | 15 / 24 | 400, 500 |
| Small labels | Geist | 13 / 20 | 500 |
| Section title | Geist | 18 / 26 | 600 |
| Page title | Geist | 28 / 34 | 600, tracking -0.01em |
| Grade word | Geist | 40 / 44 | 650 |
| Numbers, timestamps | Geist Mono, tabular figures | Same as context | 500 |

Install when 2.6 starts: `pnpm add @fontsource-variable/geist @fontsource-variable/geist-mono`. Served from the app, no font CDN.

## Space, shape, depth

| Token | Value |
|---|---|
| Spacing scale | 4, 8, 12, 16, 24, 32, 48, 64 px |
| Content width | 1120 px max, 24 px side padding (16 px on phones) |
| Radius | 8 px controls, 12 px cards, full for badges |
| Border | 1 px `--line` |
| Shadow | One only: `0 1px 2px oklch(0.22 0.02 260 / 0.06)` on cards |
| Focus | 2 px `--accent` ring, 2 px offset, always visible on keyboard focus |

## Layout

**Home (`/`).** One column, centered.
1. Header: "Class Grader", with "for 8x8 chess classes" under it.
2. The upload card, the first thing in view. Tabs: File, Link. A large drop zone with a "Choose file" button and the limits in one line.
3. "How grading works": 3 steps in a row (Upload, AI watches and listens, Code sets the grade).
4. The rubric: items with weight bars, read from `rubric.ts`.

**Result (`/r/$token`).** Desktop: two columns, video and proof strip on the left (wider), grade on the right. Phone: one column, grade first.
1. While running: a progress list with ticks and the current step, plus rough time left. The video area shows the file name.
2. Done: grade card (grade word, score out of 100, band gauge, one-line summary, caps named).
3. Quality flags, then strengths and fixes, each with timestamp buttons.
4. Video player with the proof strip under it.
5. Item bars, then the rubric table with evidence and tags.
6. Footer: model, rubric version, AI cost, "AI-made, check the evidence", delete date. Copy link and Delete now buttons.

## Components

All components are our own, in `src/components/ui/`, built with Tailwind, AnimateIcons and Motion. No component library. [Avara UI](https://avaraui.com) is a source of ideas only: we take the interaction, not the code.

| Component | Idea taken from Avara | Our version |
|---|---|---|
| `Button` | Button: variants, loading state, press feedback | Primary (ink), secondary (outline), ghost, danger. Press scales to 0.98. Loading shows a spinner plus text. Text always centered. |
| `Spinner` | Loader: spinner look | Small ring, inherits text color |
| `DropZone` | File upload: drop zone with progress and time left | One file. Drag over lifts the zone. Shows name, size, percent, time left, Cancel. |
| `Tabs` | Vertical tabs: sliding indicator | Horizontal File / Link tabs. The indicator slides between them. |
| `Progress` | Progress: bar and segmented track | Bar for upload percent. Steps list for the job. |
| `Alert` | Alert: soft style, action slot | Soft fill, icon, title, one line, optional action |
| `Tooltip` | Tooltip: fade and zoom on hover or focus | Opens on hover and keyboard focus |
| `Badge` | Badge | Evidence tags (said, translated, seen), flag chips |
| `Dialog` | Dialog | Native `<dialog>` for Delete now, with fade and scale |
| `CopyButton` | Copy button: icon swap | "Copy link" swaps to "Copied" for 2 s |
| `Skeleton` | Skeleton | Result page while loading |

Charts (gauge, item bars, proof strip) are hand-made SVG.

## Motion

Motion comes from the `motion` library (`motion/react`). Each motion tells the user something changed. None is only decoration.

| Where | Motion | Length |
|---|---|---|
| Icon in a button or row | AnimateIcons animation on hover of the button or row | Library default |
| Standalone icon | AnimateIcons animation on hover of the icon | Library default |
| Button press | Scale to 0.98 | 100 ms |
| Tabs | Indicator slides to the picked tab (shared layout) | Spring, about 250 ms |
| Drop zone | Lifts 2 px, border turns `--accent` on drag over | 150 ms |
| Upload bar | Width follows percent smoothly | Spring |
| Progress step done | Tick draws in, next step fades up | 200 ms |
| Grade reveal | Score counts up, gauge marker slides to it, sections fade up in order | 400 ms, 40 ms stagger |
| Strip marker click | Matching rubric row flashes `--accent-soft` | 600 ms fade |
| Copy link | Label swaps to "Copied" | 150 ms |
| Dialog | Fades in, scales from 0.97 | 150 ms |

The app wraps everything in `<MotionConfig reducedMotion="user">`. With reduced motion on, things change at once with no movement.

## Fixed rules (from `.kiro/steering/ui.md`)

- Every clickable element shows the pointer cursor. Disabled ones do not.
- Button text is always centered.
- A loading button shows a spinner plus text, for example "Uploading recording...".
- Every screen has empty, loading, success and error states. Errors say what went wrong and what to do next.
- Charts carry labels and values, work by keyboard and have a text alternative.
