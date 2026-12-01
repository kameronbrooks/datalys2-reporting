# Theming

A report's look comes from `dl2-style.css`. Its colors, radii, shadows and spacing are CSS custom properties (`--dl2-*`) on `:root`, so you restyle a report by overriding variables in your own `<style>` block placed **after** the stylesheet link. No config changes are needed, and nothing in the JSON refers to the theme except where you choose to (for example `"color": "var(--dl2-error)"` in a conditional format).

```html
<link rel="stylesheet" href="dl2-style.css">
<style>
    :root {
        --dl2-primary: #7c3aed;
        --dl2-radius-card: 4px;
    }
</style>
```

The report follows the reader's OS light/dark setting through `prefers-color-scheme`. The stylesheet defines a separate value for most variables in dark mode, so an override meant for both themes needs both blocks:

```html
<style>
    :root { --dl2-series-1: #0f766e; }
    @media (prefers-color-scheme: dark) {
        :root { --dl2-series-1: #2dd4bf; }
    }
</style>
```

Printing uses the stylesheet's light palette, but your own overrides still apply on paper: a `:root` override placed after the stylesheet wins over the print values, and an override inside `@media (prefers-color-scheme: dark)` also applies when a reader on a dark OS prints. Wrap dark-only overrides in `@media screen and (prefers-color-scheme: dark)` to keep them off paper. See [Printing & PDF](printing.md).

## Variables

### Surfaces and text

| Variable | Controls |
|----------|----------|
| `--dl2-bg-main` | The page behind the cards; also the background of modals. |
| `--dl2-bg-visual` | The card every visual sits on; also buttons, inputs, tooltips and menus. |
| `--dl2-bg-tab`, `--dl2-bg-tab-hover` | Subtle fills: hovered tabs and buttons, grouped table rows, chips, progress tracks. |
| `--dl2-bg-tab-active` | Background of the selected tab. Transparent by default (the tab is marked by an underline). |
| `--dl2-bg-table-alt` | Alternating table rows, row hover, calendar weekends. |
| `--dl2-bg-no-items`, `--dl2-text-no-items`, `--dl2-border-no-items` | Empty-state boxes ("This report has no pages."). |
| `--dl2-text-main` | Body text, values, titles. |
| `--dl2-text-secondary` | Labels, descriptions, table headers, legend text. |
| `--dl2-text-muted` | Small print: KPI descriptions, footnotes. |
| `--dl2-text-chart-title`, `--dl2-text-chart-desc` | Visual titles and descriptions. |
| `--dl2-border-main` | Control borders, dividers, the `border: true` element border. |
| `--dl2-border-table`, `--dl2-border-plain-th`, `--dl2-border-plain-td` | Table and calendar grid lines. |

### Shape, spacing and depth

| Variable | Default | Controls |
|----------|---------|----------|
| `--dl2-font-family` | system UI font stack | All text. |
| `--dl2-font-size` | `14px` | Base text size. |
| `--dl2-radius-card` | `10px` | Corner radius of cards. |
| `--dl2-default-border-radius` | `6px` | Corner radius of buttons, inputs and tabs. |
| `--dl2-modal-border-radius` | `12px` | Corner radius of modals. |
| `--dl2-card-padding` | `16px` | Inner padding of a visual that sets no `padding`. |
| `--dl2-layout-gap` | `16px` | Space between visuals in a layout that sets no `gap`, and between the rows of a page. |
| `--dl2-page-max-width` | `85%` | Width of the report on screens 1200px and wider. |
| `--dl2-elevation-card` | soft shadow (a hairline ring in dark mode) | The shadow every card has. Set to `none` for flat cards. |
| `--dl2-elevation-raised` | deeper shadow | The shadow of an element with `"shadow": true`. |
| `--dl2-elevation-overlay` | deepest shadow | Tooltips, context menus, modals. |

### Accent and status

| Variable | Controls |
|----------|----------|
| `--dl2-primary`, `--dl2-primary-text` | The selected tab's underline, primary buttons, today's date in the calendar, focus rings. |
| `--dl2-link-color` | Links. |
| `--dl2-success`, `--dl2-warning`, `--dl2-error` | KPI trend and breach colors, error messages. |
| `--dl2-headbar-bg`, `--dl2-headbar-text` | The report header. Transparent by default; set a color or gradient for a band, e.g. `--dl2-headbar-bg: linear-gradient(to right, #155799, #159957); --dl2-headbar-text: #ffffff;`. |
| `--dl2-checklist-*`, `--dl2-cf-*` | Checklist row states and the conditional-format presets (`-bg` and `-text` for each). |

### Charts

| Variable | Controls |
|----------|----------|
| `--dl2-series-1` … `--dl2-series-8` | The default series colors, in order, for any chart that sets no `colors`. They are chosen to stay distinguishable for color-blind readers, with separate light and dark values. |
| `--dl2-chart-grid` | Grid lines. |
| `--dl2-chart-axis` | Axis lines, the zero line, the hover guide. |
| `--dl2-chart-tick` | Tick labels and axis titles. |

A chart's own `colors` (or `color`) property always wins over the series variables, and you can use the variables there too, for example `"colors": ["var(--dl2-series-3)", "var(--dl2-series-1)"]` to reorder them.

## Styling by class name

Every element the library renders has a stable `dl2-*` class (`dl2-visual-container`, `dl2-kpi`, `dl2-table`, `dl2-tab`, `dl2-chart-title`, `dl2-axis-tick-text`, `dl2-grid-line`, `dl2-bar`, `dl2-visual-legend`, …). Chart parts set their colors as SVG attributes, which any CSS rule overrides:

```css
.dl2-grid-line { stroke-dasharray: 3 3; }
.dl2-kpi-value { font-size: 36px; }
```

Per-element box styling stays in the config: `padding`, `margin`, `border` and `shadow` on any visual or layout. `"shadow": "none"` removes a single card's shadow; `"shadow": true` raises it. See [Pages & Layouts](pages-and-layouts.md).

## Notes

- **A few values are not variables.** The default threshold pass/fail colors (`passColor`/`failColor` in the config), the white value labels inside stacked bars, and the dimmed backdrop behind a modal are fixed; restyle them by class name or, for thresholds, in the config.
- **Charts read the theme at draw time.** Series colors, grid and text colors are CSS variables inside the SVG, so they switch with the theme without a reload. Exported PNG/SVG files have the resolved colors baked in ([Chart Export](chart-export.md)).
- **Use the stylesheet that ships with your library version.** If you maintain a modified copy of an older `dl2-style.css`, charts still draw (chart variables it does not define fall back to built-in values), but the legend, tabs and cards are styled by rules that only the 0.6.0 stylesheet has. Move your changes into a `<style>` block of variable overrides instead.
- **Reports embedded in another page:** the report root paints its own background and text color, so a host page that styles `<body>` cannot make the report unreadable. The stylesheet still sets `margin`, `max-width` and the font on `<body>`.
