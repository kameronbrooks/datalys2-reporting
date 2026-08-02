# Changelog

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
