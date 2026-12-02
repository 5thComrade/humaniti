---
inclusion: always
---

# UI rules

## Always use the impeccable skill

- Use the impeccable skill for ANY change that renders on screen. Small changes too.
- The skill is listed as mandatory in the README. Each agent loads it its own way.
- App screens are an "Operate" surface: clear, fast to scan, precise.

## Look and feel

- Modern, clean SaaS look for an AI-native product.
- Light theme only for now.
- Graphs carry the result. A reader should see the grade and why in seconds.
- Charts must be readable without color alone. Add labels and values.
- Follow current UX best practices: clear states, honest progress, no dead ends.

## Fixed rules

| Rule | Detail |
|---|---|
| Pointer cursor | Every clickable element shows the hand cursor. Disabled ones do not. |
| Button text | Always centered. |
| Loading button | Spinner plus text saying what is happening, for example "Uploading recording...". Never a bare spinner. |
| Icons | Only AnimateIcons (`@animateicons/react/lucide`). |
| Standalone icon | Animates when the icon itself is hovered. |
| Icon in a button or clickable row | Animates when the button or row is hovered. |
| Motion | Small and purposeful. Respect reduced motion. Never motion for decoration only. |
| Drag and drop | The upload area accepts drag and drop and a normal file picker. |

## States every screen needs

- Empty, loading, success, error.
- Errors say what went wrong and what to do next.
- Keyboard works everywhere. Focus is always visible.
