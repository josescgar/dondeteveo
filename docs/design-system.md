# Design System

## Brand Personality

**Sporty but human.** Warm and community-first — friendly, location-forward, "See you at km 10!" energy. Inspired by Strava and Nike Run Club but prioritising spectator warmth over performance aggression. Not cold, corporate, or generic SaaS.

Colors and logo are drawn from the brand mark: a location pin split between a rich medium blue and an energetic orange, with a white runner silhouette.

## The Line

The site's one visual idea is **the blue line painted on marathon roads**. Wherever a course or a sequence appears, it is drawn as a thick accent-blue line with stops:

- **Line** — `--color-accent`, round joins, 6px in lists.
- **Hollow blue stop** — an official split, small and muted.
- **Solid coral stop** — a cheer point: where people should stand. Large, with its time.
- **Grey line** (`--color-line-solid`) — not run yet, or a past edition.

The map uses the same code: blue course (with a white casing), coral cheer points. Every line is generated from `route.geojson` by `src/lib/races/route-shape.ts`; never draw one by hand. Components live in `src/features/course-line/`.

## Color Tokens

```css
--color-bg: #f4f7fb; /* light blue-tinted off-white — page background */
--color-surface: #ffffff; /* card / panel surface */
--color-surface-raised: #e6eff7; /* elevated elements, badges */
--color-accent: #1e6fa0; /* primary brand blue — logo blue */
--color-accent-dim: rgba(30, 111, 160, 0.15); /* muted blue tint */
--color-coral: #f26419; /* CTA / action buttons — logo orange */
--color-coral-deep: #d6560e; /* CTA hover state, cheer-point times, form errors */
--color-text: #1a2e3b; /* primary text (rich dark navy) */
--color-muted: #6b7e8c; /* secondary / label text */
--color-line: rgba(30, 111, 160, 0.14); /* borders/dividers (blue-tinted) */
--color-line-solid: #ccd8e4; /* neutral light structural borders */
--shadow-sm: 0 1px 4px rgba(30, 111, 160, 0.08);
--shadow-md: 0 4px 16px rgba(30, 111, 160, 0.12);
```

### Color Roles

- **Accent (blue `#1e6fa0`)** — the course line, race names, section headings, data labels, accent bars, eyebrow highlights, nav wordmark. Primary structural brand color.
- **Coral (orange `#f26419`)** — CTA buttons, cheer points and their predicted times, action links. Use sparingly so it retains impact.
- **Muted** — eyebrow labels, secondary metadata, distance/pace labels, filter controls.
- **Surface** — white card backgrounds; `surface-raised` for badges and inline highlights.

### Dark Mode

Dark mode is controlled by a `data-theme="dark"` attribute on `<html>`. A blocking inline script in `<head>` resolves the theme before first paint (no FOUC):

1. Read `localStorage` key `dtv-theme` — if `"dark"` or `"light"`, use it
2. Otherwise fall back to `window.matchMedia("(prefers-color-scheme: dark)")`
3. If detection fails, default to light

A header toggle (sun/moon icon) lets the user override. On click it sets `data-theme`, stores the choice in `localStorage`, and updates the icon. `color-scheme: light` is set by default in `:root`; `color-scheme: dark` is set inside `html[data-theme="dark"]` so native controls adapt.

All color tokens are redefined inside `html[data-theme="dark"] { ... }` in `global.css`.

| Token                     | Light                              | Dark                         |
| ------------------------- | ---------------------------------- | ---------------------------- |
| `--color-bg`              | `#f4f7fb`                          | `#0f1a24`                    |
| `--color-surface`         | `#ffffff`                          | `#162230`                    |
| `--color-surface-raised`  | `#e6eff7`                          | `#1e3044`                    |
| `--color-accent`          | `#1e6fa0`                          | `#5aabdb`                    |
| `--color-accent-dim`      | `rgba(30,111,160,0.15)`            | `rgba(90,171,219,0.18)`      |
| `--color-coral`           | `#f26419`                          | `#f5813a`                    |
| `--color-coral-deep`      | `#d6560e`                          | `#f26419`                    |
| `--color-warning`         | `#8d6d1f`                          | `#d4a632`                    |
| `--color-warning-line`    | `rgba(173,136,39,0.24)`            | `rgba(212,166,50,0.3)`       |
| `--color-surface-warning` | `#f7f2e1`                          | `#2a2410`                    |
| `--color-text`            | `#1a2e3b`                          | `#e2eaf1`                    |
| `--color-muted`           | `#6b7e8c`                          | `#8fa3b3`                    |
| `--color-line`            | `rgba(30,111,160,0.14)`            | `rgba(90,171,219,0.16)`      |
| `--color-line-solid`      | `#ccd8e4`                          | `#2d4358`                    |
| `--shadow-sm`             | `0 1px 4px rgba(30,111,160,0.08)`  | `0 1px 4px rgba(0,0,0,0.2)`  |
| `--shadow-md`             | `0 4px 16px rgba(30,111,160,0.12)` | `0 4px 16px rgba(0,0,0,0.3)` |

Map tiles are always light, in both themes, for better street name contrast. With `PUBLIC_CARTO_BASEMAPS_KEY` set, they use the CARTO light (Positron, `light_all`) raster tileset with `?key=` on every tile URL. Without it, they use the standard OpenStreetMap tiles (`tile.openstreetmap.org`), which are also light, so the dark theme needs no tile filter. The choice is made in `getMapTileLayerConfig()` in `src/features/race-map/race-map.logic.ts`. Route and marker colors remain fixed (light-mode values) regardless of theme.

After changing the tile provider or its key, verify tiles in a browser, not just in CI: open a race page and its fullscreen map, and confirm real streets render under the route. A keyless CARTO request returns HTTP 200 with an "API key required" watermark image, so status codes alone do not catch it. The e2e test `race map requests OpenStreetMap or keyed CARTO tiles` guards the URL shape.

## Typography

```css
--font-display: "Barlow Condensed", "Arial Narrow", sans-serif;
--font-mono: "IBM Plex Mono", "Courier New", monospace;
```

Google Fonts `<link rel="stylesheet">` (loaded in `BaseLayout.astro` head — not `@import`):

```
Barlow+Condensed:wght@700;800
IBM+Plex+Mono:wght@400;500
```

`html { font-family: var(--font-mono); color: var(--color-text); }`

### Usage

- `font-display` (Barlow Condensed) — race names, section headings, large predicted times, nav brand wordmark. Compressed and athletic.
- `font-mono` (IBM Plex Mono) — all body copy, labels, metadata, inputs, buttons. Tabular and precise — dashboard aesthetic.

### Scale (px)

9 / 10 / 12 / 13 / 14 / 16 / 20 / 24 / 32 / 48+clamp

### Eyebrow Labels

Small uppercase labels preceding headings: `font-mono text-[10px] tracking-[0.3em] uppercase`, colored `--color-muted`, prefixed with `//` (code-comment aesthetic).

```html
<div
  class="font-mono text-[10px] tracking-[0.3em] uppercase"
  style="color: var(--color-muted);"
>
  // Race discovery
</div>
```

## Radius

Sharp rectangles on all major containers. No `rounded-xl` / `rounded-lg` on cards, panels, or buttons.

```
inputs/selects: border-bottom only (no box)
badges:         no radius (sharp)
CTA buttons:    no radius (sharp)
map container:  no radius (sharp)
line and stops: round (the only round shapes)
```

## Shadows

Shadows are replaced by `1px solid var(--color-line)` borders on all containers. `--shadow-sm` / `--shadow-md` tokens are defined but used only where elevation is semantically meaningful (e.g. Leaflet map popups).

## Motion

```css
--duration-fast: 150ms;
--duration-base: 250ms;
--duration-slow: 400ms;
--ease-out: cubic-bezier(0.16, 1, 0.3, 1);
```

### Keyframes

```css
@keyframes raceReveal   /* opacity 0→1, Y 10px→0, used on .fade-in and .race-row */
@keyframes boardFlip; /* scaleY 0.85→1 + Y -4px→0 — used on .mobile-nav-panel */
```

### Animation Classes

| Class       | Keyframe     | Duration | Used on                |
| ----------- | ------------ | -------- | ---------------------- |
| `.fade-in`  | `raceReveal` | 450ms    | `<main>` in BaseLayout |
| `.race-row` | `raceReveal` | 320ms    | Discovery list rows    |

Stagger: `.race-row` 0.04s per child (9 entries).

### Line Animations

- **Home hero** (`HeroLineIsland`) — a runner covers a course, then the line bends into the next race. Loops, so it has a pause button; stops off screen.
- **Share page** (`UnrollingCourseLine`) — the course is drawn once, then straightens into the vertical line of stops (about 1.5s, once per visit).
- **Race lists** (`RouteThumb`) — the course is traced in coral on hover or focus.

With reduced motion, all three show their final state straight away.

`@media (prefers-reduced-motion: reduce)` disables all animations.

## Spacing

Standard 4px grid: 4 / 8 / 12 / 16 / 20 / 24 / 32 / 40 / 48 / 64px

## Background Pattern

`body` uses a dot-grid radial gradient with brand-blue tint at 26×26px:

```css
background-image: radial-gradient(
  circle,
  rgba(30, 111, 160, 0.06) 1px,
  transparent 1px
);
background-size: 26px 26px;
```

## Component Patterns

### Race Rows (DiscoveryListIsland)

Full-width table-style rows, no cards:

- `border-bottom: 1px solid var(--color-line)`, hover bg → `--color-surface`
- Left: course outline (`RouteThumb`, 52px) — `--color-accent` if upcoming, `--color-line-solid` if past
- Race name: `font-display text-xl font-bold uppercase`, `--color-text`
- City: `font-mono text-xs`, `--color-muted`; on mobile the date and distance follow it
- Right: badge on `--color-surface-raised` for past editions only, date and distance (from md:), accent `→`
- Stagger animation via `.race-row` class

### Filter Bar

- Bottom-border-only inputs (`border-b bg-transparent`)
- Focus: border flips to `--color-accent` (blue); blur: `--color-line-solid`
- Label: `font-mono text-[10px] tracking-[0.26em] uppercase`, `--color-muted`

### Share Planner Panel

Surface panel with `border: 1px solid var(--color-line)`:

- Eyebrow: `--color-accent` (blue)
- Inputs: bottom-border only, focus → `--color-accent`
- CTA button: `--color-coral` bg, `--color-text` color, no rounded corners

### Course Line on the Race Page (PlannedCourseLineIsland)

One list of all points, in km order, next to the map. Its times follow the planner as the runner types (`plan-preview.ts` carries the plan between the two islands) and always state the pace, start time and timezone they are based on.

### Predicted Arrival Line (ShareExperienceIsland)

Layout:

1. Runner header band: `--color-surface` bg, `border: 1px solid var(--color-line)`, runner, wave and pace badges, race date, official website. The start time appears here only when no wave was chosen; with a wave, the note above the line gives it
2. The course line. Cheer points: name (`font-display text-2xl`), distance and safety margin (xs muted), time (`font-mono font-medium`, 2.25rem, 3.25rem from `sm:`, **`--color-coral-deep`**, because `--color-coral` on the page background is under 3:1). Splits: one muted line. An edition without cheer points shows every split large.
3. Map beside the line and sticky from `lg:`, below it on smaller screens. Choosing a stop focuses it on the map.

### CTA Buttons

`px-5 py-2.5 font-mono text-sm uppercase tracking-[0.18em]` — no `rounded-*`.
Background: `--color-coral`, text: `--color-text`. Hover background: `--color-coral-deep`.

### Info Row (Race Detail Page)

Inline horizontal data row with amber-tinted top/bottom borders and `border-left` separators between items. Labels inline in `--color-accent`, values in `--color-text` monospace.

### Header

White (`--color-surface`) background, `border-bottom: 1px solid var(--color-line)`. Logo PNG + "DONDETEVEO" wordmark in `--color-accent` (blue). Nav links `font-mono text-xs tracking-[0.18em] uppercase --color-muted`, hover → `--color-accent`.

## Accessibility Baseline

- Semantic HTML first (`article`, `h1-h4`, `nav`, `label`)
- Visible focus states: `--color-accent` border on inputs when focused
- Clear `label` elements for all form controls
- Keyboard-friendly controls throughout
- Do not rely on color alone for meaning (a past race has a grey outline and a badge; cheer points are larger than splits)
- Minimum contrast: 4.5:1 for body text, 3:1 for large text and UI components

## Time UX Rules

- **Show only race local time.** Never show viewer local time.
- Always label timezone clearly near predicted times.
- Never display ambiguous bare times without timezone context.
- Predicted arrival times are the **primary information** on share pages — they must be large, immediately glanceable, and above the fold on mobile.
