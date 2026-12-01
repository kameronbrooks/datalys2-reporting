# Changelog

## 0.6.0 — Chart Correctness, Robustness, Visual Refresh & Keyboard Access

Three things in one release. First, bug fixes: charts now draw what the data says (negative values, missing values, misspelled columns), and a bad config or a failing visual no longer takes the whole report down. Second, a new look: every visual sits on a card, charts have a new default color palette and a compact legend, and axes, bars, KPIs, tabs and the header are restyled — all through theme variables you can override (new guide: `docs/theming.md`). Third, the report can be used without a pointer: tabs, sortable headers, menus, modals and the calendar all answer the keyboard (new guide: `docs/keyboard.md`).

The JSON config contract is unchanged — no key was renamed or removed — but several defaults changed and an existing report will look different. Read **Changed** and **Upgrading from 0.5.x** before upgrading.

### Fixed

- **KPI/gauge crash with remote datasets:** a KPI or gauge on the first page bound to a remote dataset blanked the whole report when the data arrived.
- **Report stuck on "Loading report data...":** an unreadable config (invalid JSON, a bad compressed payload) now shows "This report could not be loaded: ..." instead of loading forever.
- **Threshold colors on line/area charts:** two charts with the same series name shared one set of threshold colors, and the pass/fail color change was drawn away from the actual crossing.
- **Negative values:** line, area, and bar charts cut negative values off below the plot; the Y-axis now extends below zero, bars grow downward from zero, and stacked bars with mixed signs stack on either side of zero.
- **Missing values plotted as zero:** `null`, blank, and non-numeric cells were drawn as 0 in charts and shown as 0 in KPIs and gauges.
- **Misspelled columns:** an unknown `yColumns`/value column name silently plotted the first column instead.
- **Malformed filters:** a filter such as `in` with a non-array `values`, or a `null` entry in an `and`/`or` list, broke the report; it now logs one warning and is skipped.
- **Empty reports:** a config with no pages (or a missing `report-data` script) now shows "This report has no pages.".
- **Saved view state across reports:** resetting a report also cleared the saved state of a report whose title began with the same text followed by a colon (`Sales` and `Sales: EMEA`).
- **Reset view:** resetting a table or checklist immediately saved the defaults back to browser storage; nothing is saved now until the reader changes something.
- **Tabs visual:** a table's search, page, sort, and hidden columns leaked into the visual at the same position on the next tab.
- **Hash links:** clicking a link to the `#id` already in the address bar did nothing.
- **Auto-refresh:** refresh timers now start only after the first load of every remote dataset has finished.
- **Sorting:** empty values sorted first in descending order, and columns mixing numbers and text sorted inconsistently.
- **Number format:** the default `number` column format showed 3 decimals instead of the documented 4, and a date under a numeric format printed as a huge number.
- **Negative currency:** `formatCurrency` and the KPI/gauge currency format printed `$-90.00`; they now print `-$90.00`.
- **Dates in templates:** a date in a `{{ }}` placeholder printed as a quoted JSON timestamp; it now prints as `YYYY-MM-DD` (with the time when it has one).
- **Colors:** a CSS color name such as `"gray"` was mistaken for a d3 function instead of being used as one color; a one-color heatmap `color` array now ramps from white, and heatmap colors that cannot be parsed fall back to the default ramp.
- **Remote CSV/JSON types:** column types were taken from the first row only, so a blank first cell turned a number or date column into text.
- **Validation:** `filter`/`aggregate` on derived datasets were not checked; `columnFormats`/`conditionalFormats` on a visual with an `aggregate` were checked against the base dataset instead of the aggregated columns; column checks are skipped for a remote dataset that failed to load.
- **Repeated X labels:** on line, area, and bar charts, rows with the same X label now each get their own position.
- **Histogram:** a column with one distinct value draws one bar, date columns get date ticks instead of raw milliseconds, and remote-dataset loading and error states are shown.
- **Scatter plot:** the description was shown twice; no trendline or equation is drawn with fewer than two distinct X values; rows missing X or Y are skipped.
- **Box plot:** a whisker at exactly 0 was replaced by the data minimum or maximum; pre-calculated rows missing a required statistic are skipped.
- **Heatmap:** `null` cells were colored as 0; cell labels switch between dark and light text for contrast; the axis title and the color bar no longer overlap.
- **Pie chart:** zero and negative rows produced empty slices and legend rows; all-zero data now shows the empty state; slice labels no longer overlap.
- **Gauge:** sweeps wider than a half circle now fit inside the visual, and palette colors were assigned to ranges in sorted order instead of the order written.
- **KPI:** dates printed in local time, and a non-numeric comparison cell showed `NaN`.
- **`border`/`shadow`/`flex`:** CSS-string `border` and `shadow` values were ignored by cards, KPIs and every chart, and cards, KPIs and pie charts ignored `flex`.
- **Table and checklist:** search matched the text "null" in empty cells and did not match formatted values; the page is kept in range when the row count shrinks; a `pageSize` that is not a positive number falls back to 10; table group headers use `columnFormats` for the group value.
- **Checklist CSV export:** the derived `Status` column collided with a data column named `Status`; it is now headed `Checklist Status` in that case.
- **Calendar:** short late-evening events spilled into the next day, and the time grid did not scroll to the first events when remote data arrived.
- **Markdown cards:** underscores in link URLs and in `snake_case` words were turned into italics.
- **Modals closed while selecting text:** a press that started inside a modal and ended on the backdrop closed it. Only a click on the backdrop itself closes it now.
- **Long menus:** a menu taller than the window (the **Columns** menu of a wide table) ran off the screen; it now fits the window and scrolls inside itself.
- **Expand icon (`modalId`):** the icon was invisible on touch screens, where nothing hovers. It is always shown there, and it appears when keyboard focus is on or inside its element.

### Changed

- **Missing values are gaps:** lines and areas break at a missing value, bars are not drawn, pies and histograms leave the row out, heatmaps draw an empty cell, and KPIs and gauges show their no-value state.
- **Zone-less date-times are UTC:** strings such as `"2026-02-01T14:30:00"` and `"2026-02-01 14:30"` are read as UTC (previously the viewer's local time); strings with `Z` or an offset are unchanged.
- **Automatic Y-axis:** line, area, and bar charts include zero, extend below zero for negative data, and round both ends outward to a clean tick; explicit `minY`/`maxY` are used exactly and data outside them is clipped at the plot edge.
- **Scatter axes:** explicit bounds are exact (no 5% padding), automatic bounds are rounded to a clean tick, and points outside explicit bounds are hidden.
- **Line/area tooltip:** hovering anywhere over the plot shows one tooltip for the nearest X position listing every series (previously only when exactly over a marker); `showLabels` and the tooltip no longer depend on `showMarkers`.
- **Unknown columns are skipped:** a misspelled column in a chart config is reported once in the console and left out; when no usable column remains the chart shows "No data available.". An unknown `xColumn` on line, area, and bar charts still falls back to the first column, now with a warning.
- **Saved-state key format:** view state is stored under `dl2state2:<escaped report id>:<visual id>`; state saved by earlier versions still loads.
- **Date labels on category axes:** dates print as `YYYY-MM-DD` in UTC, with `hh:mm` added only when two different times fall on the same day.
- **Axis text:** category labels that do not fit are angled (up to 30 categories) or thinned and long ones are shortened with an ellipsis; Y ticks use compact text (`10K`, `1.5M`) on axes that reach 10,000, and the left margin grows to fit unless `chartMargin.left` is set.
- **Clustered bar thresholds:** the legend swatch shows the pass and fail colors, and the Y range includes the threshold value when its line is shown.
- **Pie chart:** only positive values get slices; labels use the secondary text color instead of the slice color, are shortened to fit, and are hidden when there is no room.
- **Sorting:** empty values sort last in both directions; in a mixed column, numbers and dates sort before text.
- **Histogram and scatter titles** are left-aligned like the other charts; a histogram with a missing dataset says "No data available.".

### Added

- **Per-visual error containment:** a visual that fails while rendering shows an inline "Could not render ..." message instead of blanking the report, and retries when its dataset refreshes.
- **Unit tests:** `npm test` runs the library's unit tests (dates, sorting, formatting, filters, templates, validation, saved state, chart scales, threshold geometry).
- **Visual check:** `npm run screenshots` opens every test page and docs example in headless Chrome, in light and dark, saves screenshots, and fails on render errors or `NaN` in the output.
- **Test pages:** new `test-chart-edge-cases.html` (negative values, missing values, repeated labels, large numbers, config mistakes); `test-area-chart-threshold.html` expanded.

### Keyboard and modals

Nothing here needs configuration. `docs/keyboard.md` lists every key.

- **Tabs:** page tabs and the tabs visual are one Tab stop; the arrow keys, Home and End switch tabs.
- **Table and checklist:** a column header is a Tab stop — Enter or Space sorts (with Shift for multi-sort), and Shift+F10 or the Menu key opens its menu. Group rows expand and collapse with Enter. With `rowModal`/`rowModalId`, rows are Tab stops and Enter opens the row's details.
- **Menus:** the arrow keys, Home and End move between items; Enter or Space runs one; Esc or Tab closes the menu and focus returns to where it was.
- **Modals:** Esc closes a modal. Focus moves into it when it opens, Tab stays inside it, and focus returns to the control that opened it. The page behind does not scroll while it is open. A modal opened from inside another one stacks on top, and Esc closes the top one only.
- **Calendar:** day numbers and week-view day headers open the day with Enter or Space. With `rowModal`/`rowModalId`, an event is a Tab stop: focusing it shows its tooltip and Enter opens its details.
- **Screen readers:** tabs, menus, modals, sortable headers (`aria-sort`), group rows (`aria-expanded`) and toggle buttons (`aria-pressed`) carry their roles and states; the modal close button and the expand icon have names.
- **Checklist check boxes** are no longer Tab stops. They are read-only, and a row is one stop at most.
- **Keyboard check:** `npm run test:keyboard` drives the new `test-keyboard.html` in headless Chrome with the keyboard and fails if a control cannot be reached or used.

Not covered: chart tooltips and the chart export menu still need a pointer, and so does the right-click menu of a table body cell.

### Visual refresh

The look of a report now comes from `--dl2-*` CSS variables in `dl2-style.css`; override them in a `<style>` block after the stylesheet link. `docs/theming.md` lists them.

- **Cards:** every visual sits on a card with rounded corners and a soft shadow. The default padding inside a visual is 16px (was 10px, and 15px for KPIs) and the default layout `gap` is 16px (was 10px). Consecutive rows of a page are separated by the same gap; they used to touch.
- **`shadow`:** unset now means the card's standard soft shadow; `true` is a deeper "raised" shadow; a string is still used as written, so `"shadow": "none"` makes one card flat. `border` is unchanged. A layout with `border` or `shadow` gets the card corner radius.
- **Tabs visual:** a group, not a card — it has no background, shadow or padding of its own. With `border` or `shadow` set it is drawn as a box and gets the card padding.
- **Series colors:** a chart with no `colors` uses the theme's eight series colors (`--dl2-series-1` … `--dl2-series-8`, with separate light and dark values) in order, repeating after the eighth, instead of Tableau10. This applies to line, area, bar, pie and scatter charts and to the calendar's `color`. Histogram and box plot `color`, and the gauge's value arc when neither `valueColor` nor `colors` is set, default to the first series color (they were `#69b3a2` and `#4c9aff`).
- **Legend:** a compact, wrapping row of color keys under the plot replaces the collapsible table with Category/Value/% columns. Hovering a key shows the series' total and share; the pie chart prints value and share beside each key. `legendTitle` no longer defaults to "Legend": when set it is shown before the keys, when unset there is no heading. The gauge legend is the same kind of row, with the active band emphasized.
- **Axes:** solid hairline grid lines, no tick marks, no left axis line, 11px tick labels, medium-weight axis titles. The `chartMargin` defaults did not change.
- **Bar charts:** the data end of a bar is rounded and the baseline end square; there is a 2px gap between neighbouring bars and between stacked segments; a bar is at most 64px wide and is centered in its category. With `showLabels`, clustered bars print the value past the end of the bar (above positive bars, below negative ones) and stacked segments print it inside the segment in white with a dark edge; a label that does not fit is left out. The hover area is the bar's whole share of the category at full plot height (clustered) or the segment's height across the category (stacked).
- **Line and area charts:** markers have a ring in the card color; a chart with more than 40 X positions hides its markers until hovered, even with `showMarkers: true`; `showLabels` values are in the secondary text color.
- **Pie chart:** slice labels are regular weight and leader lines are a neutral gray instead of the slice color.
- **Histogram:** bars have a 2px rounded top.
- **Scatter plot and box plot:** scatter points have a 2px ring in the card color; the built-in trendline and box plot outliers use the theme's error color.
- **Gauge:** the center value is in the text color unless `valueColor` is set; the min/max labels use the axis tick style; the title is left-aligned like every other visual's.
- **Visual elements (`otherElements`):** the default `color` is no longer the inherited text color — reference lines and markers use the muted text color, trend lines and labels the main text color. The label beside an `xAxis`/`yAxis` line is always drawn in the tick text style, whatever the element's `color`.
- **KPI:** laid out as a stat tile — small label, large value, change line — left-aligned instead of centered. The warning/breach border is 2px (was 3px).
- **Table and checklist:** numeric columns are right-aligned, header included. A column is numeric by its `columnFormats` format (number/currency/percent), else its declared dtype (int/float/number), else its values (every non-empty value a number); a cell-target `conditionalFormats` rule with `css.textAlign` still overrides per cell. The toolbar wraps onto a second line in narrow tables instead of being clipped. The checklist's Status header is centered over the check box.
- **Link visual:** the default width is the link's natural one-line width (`flex` unset or `0`), so a multi-word link no longer wraps; the `button` style keeps its own padding unless `padding` is set.
- **Calendar:** hovering an event shows the same tooltip the charts use: the title, a "When" row, the category beside its color swatch, and the open-details hint.
- **Header and tabs:** the headbar is flat — transparent background, title in the text color — instead of a blue-to-green gradient band. Page tabs and the tabs visual use an underline style.
- **Dark mode:** native controls (checkboxes, scrollbars) follow the theme.
- **Print:** cards are outlined with a hairline on paper, where shadows are dropped.

### Upgrading from 0.5.x

**The JSON config contract is unchanged: no key was renamed or removed**, and an existing report loads without edits. Ship the 0.6.0 `dl2-style.css` together with the 0.6.0 bundle — the legend, tabs and cards are styled by rules that only the new stylesheet has.

What will look different with no config change, and how to get the old look back where that is possible. The `:root { ... }` lines go in a `<style>` block after the stylesheet link (`docs/theming.md`):

| What changed | To get the 0.5.x behavior back |
|--------------|--------------------------------|
| **Colors.** Charts that set no `colors` (calendar: `color`) use the theme series colors instead of Tableau10. | `"colors": "Tableau10"` on the visual (`"color": "Tableau10"` on a calendar). For a histogram or box plot, `"color": "#69b3a2"`; for a gauge, `"valueColor": "#4c9aff"`. |
| **Spacing.** Visuals have 16px of padding (was 10px; KPIs 15px) and layouts a 16px gap (was 10px). | `:root { --dl2-card-padding: 10px; --dl2-layout-gap: 10px; }`, or `padding` / `gap` on a single visual or layout. |
| **Rows of a page** are separated by the layout gap instead of touching. | `"margin": 0` on the row. |
| **Cards.** Every visual has rounded corners and a soft shadow. | `:root { --dl2-elevation-card: none; }` for no shadow, `:root { --dl2-radius-card: 0; }` for square corners; `"shadow": "none"` for one visual. |
| **`"shadow": true`** is a deeper, softer shadow than before. | Give the shadow as a string, e.g. `"shadow": "2px 2px 5px var(--dl2-shadow)"`. |
| **Legend.** A row of color keys instead of a collapsible table; totals and shares appear on hover (always shown for pies); no "Legend" heading. | `"legendTitle": "Legend"` restores the heading. The table layout is gone. |
| **KPI alignment.** Label, value and change line are left-aligned instead of centered. | No config switch. In your own CSS: `.dl2-kpi { align-items: center; justify-content: center; text-align: center; }`. |
| **Headbar.** Flat instead of a blue-to-green gradient band. | `:root { --dl2-headbar-bg: linear-gradient(to right, #155799, #159957); --dl2-headbar-text: #ffffff; }` |
| **Bar widths.** Bars are at most 64px wide and centered in their category, with rounded ends and a 2px gap. | Not configurable. |
| **Right-aligned numbers** in tables and checklists, header included. | Per cell: a `conditionalFormats` rule with `"css": { "textAlign": "left" }`. |
| **Markers hidden on long series.** Line and area charts with more than 40 X positions show markers only on hover. | Not configurable. |
| **Gauge center text** is in the text color, not the active range's color, and the title is left-aligned. | `valueColor` colors the center text. |
| **Annotation colors.** `otherElements` without a `color` are muted (reference lines, markers) or the main text color (trend lines, labels), and a reference line's label no longer takes the line's `color`. | Set `color` on the element; for colored text, add a `label` element. |
| **Link width.** A link with no `flex` stays on one line at its natural width, and a `button`-style link has padding. | `"padding": 0` on a button-style link. |

If you wrote custom CSS: the legend's HTML changed. It is now a list (`.dl2-visual-legend-list` of `.dl2-visual-legend-item`), not a table, and the `.dl2-visual-legend-table` class no longer exists. This matters only if your own stylesheet targeted that class or the legend's table cells. If you maintain a modified copy of an older `dl2-style.css`, move your changes into a `<style>` block of variable overrides instead (`docs/theming.md`).

## 0.5.0 — Calendar, Remote Datasets, Chart Export & Print

Four features: a **Calendar visual**, **remote datasets** fetched from a URL (with auto-refresh), **PNG/SVG export** for every chart, and a **print/PDF stylesheet** that expands the whole report onto paper.

### Remote datasets

Datasets can now declare a `url` instead of embedding their rows in the HTML.

- **JSON or CSV** (`responseType`). A JSON response may be a bare array of rows or a full `{ columns, dtypes, format, data }` object (response fields win over the declaration); `extract` reaches rows nested in a wrapper (`"result.rows"`). CSV parses its header row into a records dataset, with declared `dtypes` still driving date conversion.
- **Non-blocking load:** the report renders immediately and visuals bound to a pending dataset show a loading placeholder, then fill in. A failed fetch shows an inline error in exactly those visuals plus one console warning; the rest of the report is unaffected.
- **`refreshInterval`** re-fetches every N seconds. Refreshes swap data in place — no flicker, no lost view state — and a failed refresh keeps the last good data.
- **Derived datasets** (`source`) can derive from a remote dataset; derivation waits for the fetch and re-runs on every refresh.
- **`headers`** for tokens (documented as public — a report's config is plain text). Endpoints must be CORS-accessible.
- Config validation now runs **after** the fetches settle when remote datasets are present, so column checks see the real response.

### Chart image export

- Right-click any of the 10 SVG charts for **Export PNG** / **Export SVG**; props `enableExport`, `exportFileName`, `contextMenu` mirror the table's export API.
- Exports resolve the theme: CSS custom properties are baked into the file (a standalone SVG has no `:root` cascade), the visual's background is carried over so dark-theme charts stay legible on white, and PNG renders at 2× scale. Works from `file://`.
- The chart's `<svg>` is exported; the surrounding HTML title, description, and legend are not.

### Print & PDF

- Printing (Ctrl+P or headless `page.pdf`) now renders the **entire** report: every page in sequence, every tab of a `tabs` visual flattened into titled sections, tables and checklists unpaginated with groups expanded, and calendars with their `+N more` clamps released.
- Scroll containers and clipping are released, interactive chrome is hidden, table headers repeat across sheets, and page breaks avoid splitting visuals.
- The light palette is pinned for print — `prefers-color-scheme: dark` also matches the print medium, which would otherwise put pale text on white paper. Status colors survive via `print-color-adjust`.
- Both `beforeprint` and `matchMedia('print')` are handled, so headless PDF generation gets the fully expanded layout.

### Calendar visual

- **Three views** with a toolbar (prev/next/Today, range label, Month | Week | Day switcher): a month grid with true spanning bars for multi-day events (lane stacking, week-edge continuation styling, "+N more" overflow that drills into day view), and week/day views with an all-day section plus a scrollable hour grid.
- **Flexible mappings:** a single `dateColumn`, or `startColumn` + `endColumn` for spanning events; `titleColumn` and optional `categoryColumn` for tag-based coloring with a legend (`color` palettes as in other categorical visuals).
- **Datetime support:** `date`-dtype columns become all-day events, `datetime` columns become timed events placed on the hour grid; overlapping timed events lay out side-by-side; a current-time line marks "now" on today's column. Configurable `dayStartHour`/`dayEndHour`/`hourHeight`, `timeFormat` (`12h`/`24h`), `weekStartsOn`, `showWeekends`.
- **Event detail modals:** double-click (or right-click → Open details) with the same API as table row modals — built-in (`rowModal`, `rowModalColumns`, `rowModalTitle`) or custom row-templated (`rowModalId` + `{{ row.Column }}`).
- **Persistent view state:** the active view (month/week/day) persists when the visual has an `id`; per-visual Reset view in the context menu, and participation in the report-wide reset.
- **UTC throughout:** all calendar math and displayed times use UTC, matching date rendering in tables and charts so the calendar never disagrees with other visuals over the same dataset.

### Supporting changes

- New UTC calendar helpers in `date-utility` (`startOfUTCWeek`, `addUTCMonths`, `isSameUTCDay`, month/weekday name constants, 12h/24h hour labels, ...).
- New validation warnings for calendar mappings (missing/conflicting date mappings, non-date dtypes, bad `defaultView`/`defaultDate`, out-of-range hour bounds) and for remote datasets (bad `url`, `url`+`source`, unknown `responseType`, `extract` on CSV, invalid `refreshInterval`/`headers`, remote-only props without a `url`).
- All charts now size themselves with a `viewBox`, so they scale into whatever width they are given (notably the printed page) instead of relying on a resize round-trip. `ScatterPlot` no longer overflows narrow containers.
- Fixed `--dl2-text-muted`: referenced throughout the components and stylesheet but never defined, so anything using it fell back to an inherited color.
- Fixed page-tab switching reusing same-positioned visuals across report pages, which leaked runtime state (sort, calendar view, ...) between pages.
- New shared internals: `remote-dataset-utility`, `image-export-utility`, `useChartExport`, `datasetLoadState`, `downloadBlob`, and `materializeLocalDatasets` (the local half of `decompressDatasets`).
- `DOCUMENTATION.md` is now a pointer to `docs/`, which is the sole reference. Maintaining both meant re-deriving the same facts twice, and the single-file copy had drifted: it still announced version 0.2.12, claimed every visual requires a `datasetId` (`card`, `tabs`, `tabgroup`, and `link` do not), described the template helpers as table-format-only after 0.4.1 made them work on records, documented `dtypes` values the code does not emit, and omitted `width`/`height`/`title`/`chartMargin` from every chart's prop table.
- New test pages `test-calendar.html` and `test-remote-datasets.html` (with `sample-remote.json`, `sample-remote-nested.json`, `sample-remote.csv` fixtures); new docs `visuals/calendar.md`, `chart-export.md`, and `printing.md`.

## 0.4.1 — Tables Everywhere

Checklist parity with tables, plus per-column and conditional formatting for both. The checklist remains **read-only by design** — status always comes from the dataset.

### Checklist overhaul

Re-platformed on the shared table infrastructure (records normalization, `VisualContainer`, type-aware `sort-utility`, `ContextMenu`, export and state-persistence utilities).

**Parity with Table:** type-aware sorting (numbers/dates/natural strings, nulls last) with Shift+click multi-sort, column hide/show (`hiddenColumns` + Columns menu), right-click context menus, CSV export / clipboard copy, sticky header via `maxHeight`/`stickyHeader`, row detail modals (`rowModal`, `rowModalId`, `rowModalColumns`, `rowModalTitle`), and persistent view state (`persistState`, on by default with an `id`; participates in per-visual and report-wide Reset view). Opt-outs (`sortable`, `contextMenu`, `enableExport`, `allowColumnHiding: false`) restore the old behavior.

**New checklist UX:**

- Status filter chips with counts — All / Pending / Due Soon / Overdue / Complete; click a chip to hide/show that status (persisted).
- Completion progress bar next to the "X / Y Completed" summary (`showProgress`).
- Urgency default sort: overdue (most overdue first) → due soon → pending → complete, then due date. `defaultSort` accepts the special column `"status"`.
- Status is a first-class sortable column; the Status header sorts by urgency.
- `hideCompleted: true` starts with completed tasks hidden (Complete chip toggled off).
- Exports include a derived `Status` column; the built-in row modal leads with the status.

### Column formatting (`columnFormats`) — Table + Checklist

- Per-column display formats: `number | currency | percent | date | hms` with `digits`/`symbol` options, or shorthand strings (`"due": "date"`).
- Applies to cells, total row/column, group aggregates (matched by the aggregate's `as` name), and row detail modals.
- Display-only: CSV export keeps raw values; clipboard copy matches the formatted view.

### Conditional formatting (`conditionalFormats`) — Table + Checklist

- Highlight rules evaluated per row with the standard filter grammar (`when`), targeting the matching cell(s) (default) or the whole row (`target: "row"`).
- Named theme-aware presets (`success`, `warning`, `error`, `info`, `muted`) and/or inline `css` overrides.
- First matching rule wins per target; one row rule and one cell rule can compose. Totals/aggregate rows are exempt.

### Fixes & housekeeping

- `trend` visual elements now render on line, area, stacked/clustered bar, and histogram charts (previously only the scatter plot supplied the numeric X domain the trend layer needs, so trend entries were silently skipped everywhere else). On categorical X axes the coefficients are evaluated against the 0-based category index; numeric axes (scatter, histogram) use real axis units.
- Template helpers `sum`/`avg`/`min`/`max` now work on records-format datasets (previously they silently returned `undefined` for object rows; only table-format array rows were read).
- `border` and `shadow` now honor CSS string values (`"border": "2px dashed #f59e0b"`) on layouts and visuals, as the types always declared; `true` keeps the standard theme style.
- Removed the dead allowlisted template evaluator from `template-utility` and corrected its doc comment — `{{ }}` placeholders and `expr` values execute arbitrary JavaScript (as documented in the security note) and always have.
- New per-feature documentation set under `docs/` (one file per feature, worked examples throughout); `DOCUMENTATION.md` remains as a quick reference. Fixed its bundle-filename typo and the stale Gauge angle JSDoc.
- `null`/`undefined` cells now render empty instead of the literal "null" (tables and checklists).
- New validation warnings: unknown `columnFormats` columns/kinds, malformed `conditionalFormats` (bad `when`, unknown preset/target, unresolvable columns), and column checks for `statusColumn`/`warningColumn`.
- New `test-checklist.html` test page; `test-table-features.html` extended with columnFormats/conditionalFormats sections.
- New shared internals: `format-utility`, `conditional-format-utility`, `toRecords` in `dataset-utility`.

## 0.4.0 — Tables & Interactivity

### Table totals

- `totalRow`: grand-total row over the filtered data (all pages) — `true` sums numeric columns, or `{ label, fns }` for per-column aggregate fns. Sticky when `maxHeight` is set.
- `totalColumn`: per-row total column — `true` sums numeric visible columns, or `{ label, columns }`.
- Totals are display-only (CSV/clipboard exports contain data rows only).

### Row detail modals

- `rowModal: true`: double-click a row (or right-click → Open details) to open a built-in modal listing the row's values (`rowModalColumns`, `rowModalTitle` to customize).
- `rowModalId`: open a **custom modal** from `modals` instead; cards inside can use `{{ row.ColumnName }}` templates (full template engine, e.g. `{{ formatCurrency(row.amount) }}`).

### Persistent view state

- Runtime changes (table sort / hidden columns / grouping, tabs active tab) are saved to localStorage per report + visual `id` and restored on reload. Opt out with `persistState: false`.
- Per-visual reset: right-click header → **Reset view**. Report-wide reset: **Reset view** button in the headbar (appears only when the report has saved customizations).
- Reports are namespaced by `<meta name="report-id">` (falls back to title, then path).

### Links & navigation

- Every visual with an `id` is now a DOM anchor.
- New `link` visual (`targetId` or external `href`, `linkStyle: 'link' | 'button'`): switches to the containing page, activates containing tabs (nested included), scrolls to the visual, flashes it.
- Plain `#visual-id` hash links navigate too (markdown cards, deep links on page load).

### Validation

- New warnings: duplicate visual ids, unknown `rowModalId`, unknown link `targetId`, `rowModalColumns` column checks.
- Dataset `id` auto-fills from the datasets dictionary key.

### Housekeeping

- Dev CDN server and all test pages unified on port 8080.

## 0.3.0 — Breaking Update

Large usability release: layout fixes, per-visual filtering/aggregation, derived datasets, a tabs container visual, a table UX overhaul, and config validation.

### ⚠ Breaking rendering changes

Existing configs remain **functional**, but some rendering defaults changed (for the better):

1. **Spacing is now owned by layouts.** Row/column layouts default to `gap: 10px` (previously 0), and visuals default to `margin: 0` (previously 10). Reports that relied on the old implicit visual margins will show slightly different spacing; explicit `margin`/`gap` values are honored as before.
2. **`flex: 0` is respected.** Previously `flex: 0` on a child was silently coerced to `1`; now it keeps the element at its natural size.
3. **`padding: 0` / `margin: 0` work.** Previously zero values were coerced to the defaults.
4. **Layout titles render above the content** in all directions (previously they participated in the flex/grid flow).
5. **Untyped config objects with a `children` array render as layouts** instead of "Unknown component type: undefined".
6. **Grouped tables paginate by groups** (pageSize = groups per page while grouped).

### New: Layout system

- `wrap`, `align`, `justify` for row/column layouts.
- `minChildWidth` for responsive grids (`repeat(auto-fit, minmax(...))`).
- Layout `flex` is honored (previously ignored).
- Reliable nested-layout recursion regardless of `type` / `elementType` convention.

### New: Filtering & aggregation

- `filter` and `aggregate` props on any visual — several visuals can show different slices of one shared dataset, entirely client-side.
- JSON filter grammar: `eq/neq/gt/gte/lt/lte/in/nin/contains/startsWith/endsWith/between/isNull/notNull` with `and`/`or`/`not` composition; date-aware comparisons.
- Aggregates: `sum/avg/min/max/count/countDistinct/first/last` with `groupBy`.
- **Derived datasets**: a dataset may declare `source` (+ `filter`/`aggregate`) to be computed from another dataset at load time; chains supported, cycles warned.

### New: Tabs container visual

- `type: "tabs"` (alias `"tabgroup"`): a registered visual that holds tabs of arbitrary layouts/visuals. Works in rows, grids, and nested inside other tab groups.

### New: Table UX

- Type-aware sorting (numbers, dates, natural strings; nulls last); Shift+click multi-column sort with priority indicators.
- Column hide/show (config `hiddenColumns` + runtime Columns menu).
- Grouping with collapsible groups and per-group aggregates (config `groupBy`/`groupAggregates` or right-click → Group by).
- CSV export and clipboard copy (TSV) of the current filtered/sorted view.
- Right-click context menus on headers (sort/hide/group/export) and cells (copy cell/row).
- Sticky header + scrollable body via `maxHeight`.
- All previous props/behavior preserved; set `contextMenu: false`, `enableExport: false`, `allowColumnHiding: false`, `sortable: false` to fully restore the old behavior.

### New: Config validation

- On load, the config is validated and helpful `[datalys2]` console warnings are emitted for unknown visual types, missing datasets, bad column names, invalid filter ops, empty layouts, etc. Opt out with `<meta name="dl2-validate" content="false">`.
- Dataset `id` is auto-filled from the datasets dictionary key when omitted.

### Internal

- Shared `VisualContainer` component and `useDataset` hook; central `DataScope` wrapper applies per-visual filters with zero per-visual changes.
- New utilities: `filter-utility`, `aggregate-utility`, `sort-utility`, `export-utility`, `element-utility`, `validation-utility`; reusable `ContextMenu` and `TabStrip` components.
- New test pages: `test-layouts.html`, `test-filters.html`, `test-tabs.html`, `test-table-features.html`.
