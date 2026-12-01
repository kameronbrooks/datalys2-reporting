# Plan — 0.6.0: visual refresh, shared chart foundation, bug fixes

> **Status:** all five milestones (0 to 4) are done on branch
> `release/0.6.0`; nothing is committed, tagged or published. The style tile
> was approved on 2026-12-01; `test-design.html` is now a plain reference
> page that uses only defaults. `package.json` is at 0.6.0. The five
> decisions below were taken as recommended.
>
> How to check the work: `npm test` (unit tests), `npm run screenshots`
> (opens every test page and every complete docs example in light and dark,
> hovers every chart, and fails on any error or `NaN`) and
> `npm run test:keyboard` (drives `test-keyboard.html` with the keyboard).
> Baseline images from before the changes are in `.screenshots/before/`.
>
> Still open after milestone 4:
> - Releasing: commit, tag and `npm publish` are not done.
> - Keyboard gaps left on purpose (listed in `docs/keyboard.md`): chart
>   tooltips and the chart export menu need a pointer, and so does the
>   right-click menu of a table body cell. Making charts focusable is its
>   own piece of work (which point is focused, how the tooltip is read).
> - Left out of milestone 3 on purpose: the optional
>   `<meta name="dl2-theme">` switch (forcing light or dark needs the dark
>   tokens under a second selector, which changes how custom `:root`
>   overrides win), and moving the remaining layout-only inline styles of
>   Calendar and Gauge into the stylesheet.
> - Found during milestone 3, not changed: fixed-column grids and rows do not
>   reflow on phone-width screens unless the config uses `minChildWidth` or
>   `wrap` (as documented); an explicit numeric `flex: 0` on a card, KPI or
>   chart still collapses it to its narrowest content (links are fixed).
> - Compact date strings such as `"20240301"` are still read as unix seconds
>   (1970); `docs/datasets.md` documents numeric strings as timestamps, so the
>   fix is not unambiguous.
> - `html` cards still inject placeholder values unescaped (documented).
>
> Deviations from the plan:
> - Values interpolated into markdown cards are **not** HTML-escaped, because
>   `docs/visuals/card.md` documents that a placeholder may emit markup. The
>   markdown link/underscore/bullet fixes were made.
> - No separate page-background variable: `--dl2-bg-main` keeps its meaning
>   (the page) and `--dl2-bg-visual` is the card, so themes that override
>   only the existing variables still work.
> - Card radius is 10px and tick text 11px, as in the approved tile (the plan
>   text below says 8 and 12).
> - The legend sits under the plot, as in the tile, not under the title; its
>   markup is a list, so `.dl2-visual-legend-table`/`-header` no longer exist.
> - The page keeps its 85% width on wide screens (now `--dl2-page-max-width`).

Goal: reports look modern and consistent, and render reliably, while every
existing report file keeps working without edits.

Evidence labels used below:

- **[R]** reproduced by running it (headless Chrome against the test pages, or Node).
- **[C]** I read the cited code and confirmed the defect.
- **[A]** found by a code-trace review; not rechecked by me. Recheck before fixing.

## 1. What "the contract stays the same" means

These do not change:

- **JSON config.** Every existing key, type, accepted value and visual `type`
  name. Nothing renamed or removed. Any new key is optional.
- **HTML shell.** `#root`, `#report-data`, the `<meta>` tags, the bundle and
  stylesheet file names, compressed-data script tags.
- **Theming hooks.** Every existing `--dl2-*` variable keeps its name and
  meaning, so custom themes and docs examples such as `var(--dl2-error)` still
  work. Every existing `.dl2-*` class name stays on the same element.
- **Data.** Visuals stay presentation-only and never mutate datasets.

These change on purpose, because they are the look:

- Default values of the theme variables (colors, font, radius, shadows).
- Chart drawing: axes, grid, marks, legend, tooltip, spacing.

### Decisions needed before the restyle starts

| # | Decision | Recommendation |
|---|----------|----------------|
| 1 | Default series colors when a visual sets no `colors` (Tableau10 today). Changing it recolors existing reports that rely on the default. | Change it to one validated 8-color set with separate light and dark steps. Explicit `colors` are untouched. |
| 2 | Default legend. Today it is a collapsible table with Value and % columns, often as tall as the chart. | Compact swatch row under the title. Keep value and share for pie, where share is the point. Totals for other charts move to the tooltip. |
| 3 | Null and blank values are plotted as `0` today (`Number(null)` is `0`). | Treat as missing: a gap in lines and areas, no bar, "no value" in KPI. This changes how files with nulls render, and it is the correct reading of the data. |
| 4 | Documented numeric defaults that are purely visual, e.g. area `fillOpacity` 0.3. | Leave documented defaults alone in 0.6.0. |
| 5 | Headbar: blue-to-green gradient today. | Flat surface with the title in text color; gradient still available by setting `--dl2-headbar-bg`. |

Step one of milestone 3 is a single style-tile test page showing the new look
on five representative visuals, for sign-off before anything is migrated.

## 2. Threshold area and line rebuild

### What is wrong today

All in `AreaChart.tsx:251-321` and the same code in `LineChart.tsx:238-298`.

1. **[R] Two charts share one gradient.** The id is built from the series name
   only (`area-threshold-gradient-Value`). In `test-area-chart-threshold.html`
   the "Hard Edge" chart (`blendWidth: 0`) renders with the first chart's blend.
   The first definition in the document wins; if it sits on a hidden tab the
   fill can fail entirely.
2. **[C] Transitions are drawn in the wrong place.** The gradient uses bounding
   box units, which span first point to last point. Stop offsets are computed
   against the full plot width, which includes the half-step padding on both
   sides. The error grows as the number of points shrinks.
3. **[C] Close crossings corrupt the colors.** Each crossing pushes a start and
   end stop, then all stops are sorted. When two blend zones overlap, the stops
   interleave and the colors between them are wrong.
4. **[C] A flat series disappears.** A bounding-box gradient on a path with zero
   height is not painted, so a constant line with a threshold has no stroke.
5. **[C] Series names with punctuation break the reference** in LineChart, which
   only replaces whitespace: `Sales (USD)` gives `url(#…(USD))`.
6. **[C] Crossings are interpolated linearly even with `smooth: true`**, so the
   color change misses the visible crossing.

### New approach: several simple shapes

Build the fill from bands along x. Each band is one shape with either a solid
color or a two-stop gradient.

1. **Flatten the series to a pixel polyline.** For straight lines this is the
   points. For `smooth`, sample the d3 curve (capture its bezier segments
   through a custom path context, about one sample per 2px). All later geometry
   runs on this polyline, so smooth and straight share one code path. Missing
   values split the polyline into separate runs.
2. **Find crossings on the polyline.** Exact intersection of each segment with
   the threshold y. This is automatically right for smooth curves.
3. **Size each blend zone.** Half-width is `blendWidth` percent of the plot
   width, as documented, then clamped to half the distance to the neighbouring
   crossing and to the ends of the run. Zones can no longer overlap.
4. **Emit bands.** Alternating solid band (pass or fail color) and transition
   band (two stops, from the color on its left to the color on its right).
   `blendWidth: 0` produces only solid bands that meet at the crossing.
5. **Draw each band as its own polygon,** sliced from the polyline between the
   band's x limits, down to the baseline. Transition bands use a
   `userSpaceOnUse` gradient running exactly from the band's left edge to its
   right edge.
6. **Avoid seams.** Bands are drawn opaque inside one group that carries
   `fillOpacity`, and each band overlaps its neighbour by half a pixel. Adjacent
   bands have the same color at the shared edge, so the overlap is invisible and
   nothing is double-darkened.
7. **Stroke the line the same way,** as one polyline piece per band, round caps.
   `userSpaceOnUse` paints a flat line correctly.
8. **Unique ids** from React `useId`, sanitised, per chart instance.

Supporting changes:

- New pure module `src/lib/threshold-geometry.ts` (crossings, zones, bands,
  slicing) with unit tests, and one `ThresholdSeries` component used by both
  AreaChart and LineChart.
- The auto y-domain includes `threshold.value`, so the reference line is always
  inside the plot **[C]** (`AreaChart.tsx:237-245`, `LineChart.tsx:404`,
  `ClusteredBarChart.tsx:315`).
- The legend shows pass and fail swatches when the threshold colors the series;
  today it shows the unused series color **[R]**.
- `mode: "equals"`: lines and fills take the fail color except on runs that sit
  exactly on the value; markers carry the result. Document this.
- `docs/thresholds.md`: remove the two gotchas this fixes (linear crossings on
  smooth lines, overlapping blend zones).

Test matrix for the unit tests and a new section in the threshold test page:
no crossing; one crossing; two crossings closer than the blend width; a point
exactly on the threshold; flat series on, above and below the threshold; a
single point; nulls mid-series; `smooth` on and off; `blendWidth` 0, 5, 50;
two charts with the same series name on one page; a series named `Sales (USD)`;
negative values with a negative threshold; all three modes.

## 3. Milestones

Order matters: the safety net first, then the bugs that are local, then the
shared foundation (which fixes most chart bugs once instead of ten times), then
the restyle on top of it.

### Milestone 0 — safety net

- **Screenshot harness.** A Node script that starts the asset server, opens
  every `test-*.html` in headless Chrome in light and dark, saves PNGs and fails
  on any console error. Proven workable on this machine during this review.
  Before-and-after images are how "files still work" gets checked.
- **Unit tests** (vitest, dev dependency only) for pure `src/lib` modules.
- **Contract fixtures.** A page that renders every JSON example from `docs/`,
  run by the harness, asserting no console errors and no `NaN` in the DOM.
- **Error boundary per visual** in `component-registry.tsx`, so one failing
  visual shows an inline error instead of blanking the report. There is none in
  `src` today **[C]**.

Note: `dist/` is tracked in git, so every build changes tracked files. Rebuild
and commit `dist` once per milestone, not per change.

### Milestone 1 — crashes and wrong results (could ship alone as 0.5.1)

**Crashes and dead reports**

| Where | Defect | Evidence |
|---|---|---|
| `KPI.tsx:149` then `:221`; `Gauge.tsx:243` then `:269-322` | Hooks run after an early return. With a remote dataset on the first page, the visual first renders empty, then hydrates, React throws error #310 and the whole report blanks. | **[R]** |
| `index.tsx:128-201` | `loadData` has no try/catch. Malformed JSON, a bad gzip payload or a throwing derived-dataset filter leaves the page on "Loading report data..." forever. | **[C]** |
| `TabGroup.tsx:42`, `Page.tsx:15`, `PageRow.tsx:106` | `pages: []`, a missing `#report-data`, or a layout without `children` throws. | **[C]** |
| `index.tsx:210-241` | A refresh tick can fire before the first hydration ends and publish other remote datasets as bare declarations without `columns`; visuals then crash. | **[A]** |
| `filter-utility.ts:19-20, 58-59` | Malformed filter (`"values": "West"`, `{"and":[null]}`) throws instead of warning. | **[A]** |
| `aggregate-utility.ts:62-63`, `template-utility.ts:62-63` | `Math.min(...nums)` on very large columns can exceed the argument limit. | **[A]** |

**Wrong output**

| Where | Defect | Evidence |
|---|---|---|
| `sort-utility.ts:59` | Descending sort puts nulls first; the comment and docs say last. | **[C]** |
| `format-utility.ts:97` | Default number format shows 3 decimals; docs say 4 (`1.23456` gives `1.235`). | **[R]** |
| `dataset-utility.ts:16`, `date-utility.ts:10` | Datetimes without a zone (`2026-02-01T00:00:00`) parse as local time and print in UTC, so they shift by the viewer's offset. | **[C]** |
| `KPI.tsx:183`, `ScatterPlot.tsx:130` | Dates print in local time; other visuals use UTC. A date-only value shows the previous day west of UTC. | **[A]** |
| `color-utility.ts:25-36, 108` | The CSS color `"gray"` resolves to the d3 function `d3.gray`, giving a near-black palette. One-color arrays and `var(--x)` also misbehave in `resolveInterpolator`. | **[R]** for `gray`, **[A]** rest |
| `TabsVisual.tsx:153` | Tab body is not keyed by tab, so sort, search and page state leak from one tab's table into the next and get saved under the wrong id. | **[C]** |
| `Table.tsx:365-417`, `Checklist.tsx:312-358` | Current page is never clamped; after a search or refresh you can sit on page 5 of 2 with "No data found". | **[A]** |
| `Table.tsx:254`, `Checklist.tsx:270` | Search matches the text "null" and "undefined" in empty cells, and tests raw values, not the formatted text. | **[C]** |
| `Table.tsx:190-198`, `Checklist.tsx:208-215`, `Calendar.tsx:380-384` | "Reset view" clears saved state and the save effect immediately writes it back. | **[A]** |
| `validation-utility.ts:337-344` | Filter and aggregate checks never run for derived datasets, because validation receives the resolved copies. Also false warnings for aggregate aliases and failed remote datasets (`:62-238`). | **[A]** |
| `template-utility.ts:134-142` | A Date in a template renders as quoted JSON. | **[A]** |
| `Gauge.tsx:316-319, 349, 415` | Palette colors are assigned after a descending sort, so the docs' 270° example gets reversed colors. | **[A]** |
| `Gauge.tsx:263, 277` | Sizing assumes a half circle; sweeps over 180° are clipped. | **[A]** |
| `BoxPlot.tsx:188-189` | `|| minVal` treats a whisker at 0 as missing. Pre-calculated mode (`:219-239`) lets nulls through as `NaN`. | **[A]** |
| `Card.tsx:40-44, 91` | Markdown: underscores in URLs and identifiers become italics; template values are inserted unescaped. | **[A]** |
| `Calendar.tsx:618-619`, `:540-553` | Short events after 23:30 draw a ghost block the next day; auto-scroll does not run after remote data arrives. | **[A]** |
| `Checklist.tsx:378-379` | CSV export: a dataset column named "Status" overwrites the derived status. | **[A]** |
| `state-persistence.ts:104, 125` | Report "Sales" clears the saved state of report "Sales: EMEA" (key prefix collision). | **[A]** |
| `KPI.tsx:131, 194`, `Gauge.tsx:192` | Non-numeric comparison shows `NaN`; currency ignores `roundingPrecision`; negatives print as `$-5`. | **[A]** |
| `Headbar.tsx:38`, `index.tsx:112` | Stray " | " with no author; re-clicking the same `#id` link does nothing. | **[A]** |

### Milestone 2 — shared chart foundation and the threshold rebuild

Today each of ten charts carries its own copy of the container style, resize
observer, margin logic, column lookup, row accessor, axes, grid, legend wiring
and empty state **[C]**. Only four visuals use `VisualContainer`. The copies
have drifted, which is the source of most inconsistency and most chart bugs.

Build once, then migrate one chart at a time, screenshot-diffing each:

| Piece | Replaces | Bugs it removes |
|---|---|---|
| `ChartFrame` (container, title, description, loading, error, empty, legend slot, export menu) built on `VisualContainer` | Nine private `containerStyle` blocks | String `border`/`shadow` ignored in six visuals although docs promise them **[A]**; `flex` ignored in Pie, KPI, Card **[A]**; Histogram and Scatter never show loading, error or empty states **[C]**; Scatter renders its description twice **[C]**; five different empty messages |
| `useChartSize` | Ten `ResizeObserver` effects | Charts not filling their row height |
| `getSeries` accessor in `dataset-utility` | Six private `findColumnIndex` copies and five row accessors | A misspelled column silently plots column 0 **[C]**; `null` plotted as 0 and text as `NaN` in SVG attributes **[C]**; paths cut at the first bad point |
| `buildValueScale` | Per-chart domain code | Negative values draw nothing or fall below the axis **[C]**; all-zero data draws half-height bars **[A]**; top tick cut off (no `.nice()`); `minY > 0` stacked bars overflow **[A]**; scatter pads explicit `minY` **[A]** |
| `CartesianAxes` (grid, ticks, titles, measured label fitting, compact number format, auto left margin) | Per-chart axis JSX | Category labels overlap on narrow charts; long y values clipped by the fixed 50px margin; histogram date ticks show epoch milliseconds **[A]** |
| Category scale keyed by row, not by label | `scalePoint`/`scaleBand` on printed labels | Duplicate x labels and intraday timestamps collapse onto one position **[A]** |
| `useSvgId` | Name-based ids | Gradient id collisions in Area, Line, Heatmap |
| `ThresholdSeries` + `threshold-geometry` | Gradient stop code | Everything in section 2 |

Also in this milestone, because they sit in the same files:
`TrendVisualElement.tsx:58-62` bounds check is a no-op **[C]**; scatter trendline
divides by zero for one row **[C]**; histogram draws nothing for a single value
**[C]**; pie with all-zero data draws blank **[A]**; pie outside labels collide
and clip **[A]**; heatmap axis title overlaps its color bar **[A]**; heatmap cell
labels use one text color on any fill **[A]**; wrapper `Tooltip` paints at (0,0)
on first show and long text escapes the box **[A]**.

### Milestone 3 — the visual refresh

**Tokens.** Add a small scale and derive everything from it. Existing variable
names stay as the source for anything they already control.

- Type: system UI stack instead of Arial; sizes 12, 13, 14, 16, 20, 28; weights
  400 and 600; `tabular-nums` for table cells and axis ticks only.
- Spacing: 4, 8, 12, 16, 24.
- Radius: 8 for cards, 6 for controls (today `--dl2-default-border-radius` is 0
  while buttons hardcode 4, 10 and 12).
- Elevation: one soft shadow for `shadow: true`, one for overlays (today four
  different shadow strings).
- Chart tokens: `--dl2-chart-grid`, `--dl2-chart-axis`, `--dl2-chart-tick`,
  `--dl2-series-1..8`, status good/warning/bad.
- Dark theme chosen step by step against the dark surface, not inverted. Print
  block keeps pinning the light palette.
- Scope surface and text colors to `.dl2-report-root` so a host page's `body`
  background cannot make text unreadable **[R]** (seen in
  `test-area-chart-threshold.html` under a dark OS).
- Optional addition: `<meta name="dl2-theme" content="light|dark|auto">`.

**Chart marks.** One spec for every chart.

- Grid: solid hairlines, horizontal only, no vertical axis line; one baseline.
- Ticks: 12px in secondary text color, compact numbers (10K, 1.2M).
- Lines 2px with round joins. Markers radius 4 with a 2px surface ring; hidden
  until hover when a series has many points.
- Bars: 4px rounded top, square at the baseline, 2px gap between neighbours and
  stacked segments, capped thickness.
- One hover behaviour and one tooltip layout for all charts (title, then swatch,
  series and value per row). Today there are four hover styles and five tooltip
  markups.
- Legend per decision 2. Value labels and legends in text color, never series
  color (pie labels are colored today).
- Default palette per decision 1, validated for color-blind separation and
  contrast in both themes before it ships.

**Chrome.**

- Page tabs: underline style instead of boxed tabs with inset shadows.
- Headbar per decision 5.
- One button style replacing six near-duplicates.
- Tables: right-aligned numeric columns, clearer header, row hover that works in
  dark mode, toolbar that wraps instead of clipping **[R]** ("Showing…" is cut
  off in narrow tables on `test-all-visuals.html`).
- KPI as a stat tile: label, value, delta, with consistent sizes instead of
  three breakpoint overrides.
- Modal, context menu, checklist chips and calendar restyled from the same
  tokens.
- Move the inline styles shared by Table, Checklist and the three copies of the
  row-detail modal into the stylesheet.

### Milestone 4 — keyboard, modals, docs, release

- Modals: Escape, focus trap and return, scroll lock, `role="dialog"`, labelled
  close button, no close on drag-out **[A]** (`Modal.tsx:19-23` and three copies).
- Page tabs, context menu items, sortable headers and calendar days reachable
  and operable by keyboard **[A]**. The modal icon trigger is invisible on focus
  and touch (`dl2-style.css:244`).
- Context menu: max height and scrolling for long column lists **[A]**.
- Update every page under `docs/visuals/`, `docs/thresholds.md`, screenshots,
  `CHANGELOG.md`; add a short "what changed visually" upgrade note.

## 4. How we know nothing broke

- Harness run before milestone 1 gives baseline images of every test page.
- After each migrated chart: zero console errors across all pages, and a
  side-by-side of that chart's before and after.
- Contract fixtures (every docs example) render clean.
- Validation warnings emitted for the test pages are unchanged except where a
  listed bug fix adds or removes one.

## Standing constraints

- Presentation layer only: no visual mutates data.
- Do not bulk-edit sources with PowerShell `Get-Content`/`Set-Content` (UTF-8
  corruption); use an editor or a Node script.
