![soma-style](assets/banner.png)

# soma-style

[![part of soma](https://img.shields.io/badge/part%20of-soma-77c8d1)](https://github.com/drkostas/soma)

Shared design tokens for the [soma](https://github.com/drkostas/soma) ecosystem. One source of truth for macro colors, the chart palette, and the Tailwind v4 theme, so soma and the standalone macro-engine / hevy2garmin / garmin-auth UIs all render the same palette instead of each copy-pasting hex values.

![macro palette](https://raw.githubusercontent.com/drkostas/soma-style/main/assets/palette-banner.png)

## Install

```bash
npm install soma-style
```

## The tokens

![soma-style design tokens](https://raw.githubusercontent.com/drkostas/soma-style/main/assets/stylesheet-full.png)

| Macro    | Hex       | Tailwind      | CSS var            |
| -------- | --------- | ------------- | ------------------ |
| protein  | `#B17850` | `warm`        | `--macro-protein`  |
| carbs    | `#6366B0` | `indigo`      | `--macro-carbs`    |
| fat      | `#CBE896` | `lime`        | `--macro-fat`      |
| calories | `#77C8D1` | `teal`        | `--macro-calories` |
| fiber    | `#82D0C8` | `teal-light`  | `--macro-fiber`    |

Status colors (`success` / `warning` / `danger`) back the `progressColor` and `deficitColor` helpers.

## Use it

### TypeScript tokens

```ts
import { MACRO_COLORS, progressColor, deficitColor, ChartColors } from "soma-style/colors";

MACRO_COLORS.protein.hex;    // "#B17850"
MACRO_COLORS.protein.bg;     // "bg-warm"          (Tailwind class, needs theme.css)
MACRO_COLORS.protein.cssVar; // "--macro-protein"  (needs tokens.css)

progressColor(102);          // "text-success"
deficitColor(450, 500);      // "text-warning"
```

### Tailwind v4 apps

Import the theme after Tailwind. `base.css` is the whole app theme (surface + brand + chart tokens, dark/light, teal primary); `theme.css` adds the macro + status colors:

```css
@import "tailwindcss";
@import "soma-style/base.css";
@import "soma-style/theme.css";
```

Now the shadcn-style tokens (`bg-background`, `bg-card`, `text-primary`, `bg-chart-1`, …) and the macro classes (`bg-warm`, `text-indigo`, `bg-teal`, `text-success`, …) all resolve to the ecosystem palette. If you reference the classes indirectly (via `MACRO_COLORS`), add a `@source` so Tailwind still generates them:

```css
@source "../node_modules/soma-style/dist";
```

### Non-Tailwind apps

Import the plain CSS variables and reference them directly:

```css
@import "soma-style/tokens.css";
```

```css
.protein { color: var(--macro-protein); }
```

### React Native components

The main entry (`soma-style`) is a small React Native UI kit (`Text`, `Button`, `Card`, `Pill`, `Ring`, `Sparkline` and others). It needs `react`, `react-native`, `react-native-svg` and `nativewind`. The last three are optional peer dependencies, so a web app that uses only the CSS files and `soma-style/colors` does not install React Native.

## Pictures of an app

The apps that use these components need a look on a real phone after an upgrade, because a unit test does not see a wrong color. The action in [app-pictures](app-pictures/action.yml) builds an Expo app on GitHub, opens it on an Android emulator with example data and keeps a picture and the texts of every screen. A run takes about half an hour.

```yaml
on:
  pull_request:
    paths: ["universal/**"]
jobs:
  android:
    runs-on: ubuntu-latest
    timeout-minutes: 75
    steps:
      - uses: actions/checkout@v4
      - uses: drkostas/soma-style/app-pictures@<commit>
```

The app says in `scripts/pictures-data.ts` what the example server answers and which screens to keep. The fields are described at the top of [pictures.mjs](app-pictures/pictures.mjs).

## Develop

```bash
npm run build   # tsc → dist/
npm test        # vitest
```

## Related projects

- [soma](https://github.com/drkostas/soma) is a self-hosted dashboard for Garmin, Hevy and Strava data.
- [hevy2garmin](https://github.com/drkostas/hevy2garmin) syncs Hevy gym workouts to Garmin Connect.
- [macro-engine](https://github.com/drkostas/macro-engine) is a self-hosted nutrition tracker.
