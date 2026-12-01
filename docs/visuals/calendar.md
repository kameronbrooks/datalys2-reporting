# Calendar (type: "calendar")

A read-only month/week/day calendar (Teams/Outlook-style) that renders dataset rows as events. Each row becomes one event, placed by either a single date column (`dateColumn`) or a start/end pair (`startColumn` + `endColumn`) for spanning events. Timed events (datetime values) appear on the hour grid in week/day views; all-day and multi-day events render as spanning bars. An optional category column colors events and drives a legend, and events can open a detail modal on double-click — exactly like table row modals.

The calendar is presentation-only: readers can navigate and inspect events, but nothing can be created, edited, or dragged.

Requires a dataset.

## Minimal example

```json
{
    "pages": [
        {
            "title": "Schedule",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "calendar",
                            "id": "team-calendar",
                            "datasetId": "events",
                            "startColumn": "start",
                            "endColumn": "end",
                            "titleColumn": "title",
                            "categoryColumn": "kind",
                            "rowModal": true
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "events": {
            "format": "records",
            "columns": ["title", "start", "end", "kind"],
            "dtypes": ["str", "datetime", "datetime", "str"],
            "data": [
                { "title": "Sprint planning", "start": "2026-08-03T09:00:00", "end": "2026-08-03T10:30:00", "kind": "Meeting" },
                { "title": "QA conference", "start": "2026-08-10T09:00:00", "end": "2026-08-12T17:00:00", "kind": "Travel" },
                { "title": "Deploy window", "start": "2026-08-04T14:00:00", "end": "2026-08-04T16:00:00", "kind": "Release" }
            ]
        }
    }
}
```

## Properties

### Column mappings

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `dateColumn` | `string \| number` | — | Single date/datetime column: each row becomes a one-day (or one-time) event. Wins over `startColumn` if both are set. |
| `startColumn` | `string \| number` | — | Event start column. Combine with `endColumn` for spanning events. Either `dateColumn` or `startColumn` is required. |
| `endColumn` | `string \| number` | — | Event end column. Optional; a missing, invalid, or before-start end falls back to the start (point event). Ignored without `startColumn`. |
| `titleColumn` | `string \| number` | first unmapped column | Column shown as the event title. |
| `categoryColumn` | `string \| number` | — | Category/tag column — colors events by category and drives the legend. Rows with an empty category fall into a `(none)` bucket. |

### View

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `defaultView` | `"month" \| "week" \| "day"` | `"month"` | Initial view. |
| `defaultDate` | `string` (ISO date) | today | Initial anchor date, e.g. `"2026-08-01"`. |
| `weekStartsOn` | `0 \| 1` | `0` | First day of the week: `0` = Sunday, `1` = Monday. |
| `showWeekends` | `boolean` | `true` | Set `false` to hide Saturday/Sunday columns in month and week views (day-view navigation skips them too). |
| `dayStartHour` | `number` (0–23) | `0` | First visible hour in week/day views. |
| `dayEndHour` | `number` (1–24) | `24` | Last visible hour (exclusive) in week/day views. Events outside the visible range render as clipped stubs at the edge (`▲`/`▼`). |
| `hourHeight` | `number` | `48` | Pixel height of one hour row in week/day views. |
| `maxEventsPerDay` | `number` | `3` | Max stacked event bars per month cell before the overflow collapses into a "+N more" button (which opens that day's day view). |
| `timeFormat` | `"12h" \| "24h"` | `"12h"` | Time label format on event chips and the hour gutter. |
| `maxHeight` | `number` | `560` | Max height in px of the scrollable week/day hour grid. |
| `emptyLabel` | `string` | `"No events."` | Note shown above the grid when the dataset yields no valid events. |

### Colors & legend

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `color` | `string \| string[]` | theme series colors | Category palette: a d3 scheme name (`"set2"`, `"viridis"`, ...), a single color, or a color array. Categories are colored in order of first appearance. Unset, categories take the theme's eight series colors in order, repeating after the eighth (see [Theming](../theming.md)); `"tableau10"` gives the palette that was the default before 0.6.0. |
| `showLegend` | `boolean` | `true` when `categoryColumn` is set | Show the category legend below the calendar: a wrapping row of color keys, one per category. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |

### Event detail modals

Identical semantics to [table row modals](table.md):

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `rowModal` | `boolean` | `false` | Double-click (or right-click → "Open details") opens the built-in detail modal showing the row's values. |
| `rowModalId` | `string` | — | Open events in a custom modal from the report's `modals` array instead. Cards inside can reference the clicked row via `{{ row.ColumnName }}`. Implies `rowModal`. |
| `rowModalColumns` | `string[]` | all dataset columns | Columns shown in the built-in detail modal. |
| `rowModalTitle` | `string` | `"Details"` | Title of the built-in detail modal. |

### Other

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `title`, `description` | `string` | — | Standard visual chrome. |
| `contextMenu` | `boolean` | `true` | Enable the right-click menu (Open details, Go to today, view switching, Reset view). |
| `persistState` | `boolean` | `true` when `id` is set | Persist the active view (month/week/day) across reloads. See [Persistent View State](../persistent-view-state.md). |
| `padding`, `margin`, `border`, `shadow`, `flex`, `modalId` | — | — | Common element properties. |
| `filter`, `aggregate` | — | — | Per-visual dataset shaping, as on any data visual. |

## Views & navigation

- **Toolbar:** `◀` `▶` step by one month/week/day; **Today** jumps to the current date; the segmented **Month | Week | Day** switcher changes views.
- **Month view:** a full month grid. Clicking a day number (or a "+N more" overflow button) drills into that day's **day view**. Multi-day events render as bars spanning the days they cover; bars clipped by the week edge get squared corners and a `«` marker on continuation rows.
- **Week/day views:** an all-day bar section on top, and a scrollable hour grid below. Overlapping timed events are laid out side-by-side. In week view, clicking a day header drills into day view. A red line marks the current time on today's column (UTC — see below), and the grid auto-scrolls to the first event — including when the events arrive later from a remote dataset (later auto-refreshes leave the scroll position alone).
- **Hovering an event** shows the same tooltip the charts use: the event title, a **When** row with its date or date/time range, a row for the category column (the category name beside its color swatch) when `categoryColumn` is set, and a "Double-click or press Enter to open details" footnote when row modals are enabled.
- **Right-click** anywhere for: Open details (on an event), Go to today, view switching, and **Reset view**.
- **Keyboard:** day numbers (month view) and day headers (week view) are Tab stops that open the day with **Enter** or **Space**. With row modals enabled, each event is a Tab stop too: focusing it shows its tooltip and **Enter** opens its details. See [Keyboard Access](../keyboard.md).

## Single-date vs start/end mapping

- `dateColumn` — every row is a single-date event: an all-day chip (date values) or a point-in-time event (datetime values).
- `startColumn` + `endColumn` — events span from start to end. Ends before the start (or unparseable) are treated as point events at the start.
- Rows whose start date is missing or unparseable are skipped, with one console warning stating the count.

## All-day vs timed events

Whether an event is **all-day** (spanning bar / date only) or **timed** (hour-grid block with times) is decided per the mapped column's dtype:

- dtype `"date"` → all-day.
- dtype `"datetime"` → timed.
- any other dtype (e.g. `"str"`): values are parsed at runtime, and an event whose start *and* end are exactly UTC midnight is treated as all-day.

Declare your columns as `date` or `datetime` for reliable behavior — the validator warns otherwise.

## Timezone

All calendar math and all displayed times use **UTC**, matching how dates render everywhere else in the library (date-only strings parse as UTC midnight). This guarantees the calendar never disagrees with a table showing the same dataset. Consequence: the "today" highlight and the current-time line reflect the UTC date/time, which can differ from the reader's wall clock near midnight in distant timezones.

Datetime strings **without a zone** (`"2026-08-03T09:00:00"`) are read as UTC, so every viewer sees the event at 9:00 on the hour grid whatever their own timezone. Strings with a `Z` or an explicit offset (`"2026-08-03T09:00:00-05:00"`) keep their meaning and are shown at the equivalent UTC time; see the timezone note in [Datasets](../datasets.md).

## Examples

**Deadlines from a single date column, Monday weeks, no weekends:**

```json
{
    "type": "calendar",
    "id": "deadlines",
    "datasetId": "tasks",
    "dateColumn": "due",
    "titleColumn": "task",
    "weekStartsOn": 1,
    "showWeekends": false,
    "timeFormat": "24h"
}
```

**Business-hours week view opening on a fixed week:**

```json
{
    "type": "calendar",
    "id": "team-week",
    "datasetId": "events",
    "startColumn": "start",
    "endColumn": "end",
    "titleColumn": "title",
    "defaultView": "week",
    "defaultDate": "2026-08-03",
    "dayStartHour": 7,
    "dayEndHour": 20
}
```

**Custom event modal with row templating** (see [Modals](../modals.md)):

```json
{
    "type": "calendar",
    "id": "cal",
    "datasetId": "events",
    "startColumn": "start",
    "endColumn": "end",
    "titleColumn": "title",
    "rowModalId": "event-modal"
}
```

```json
{
    "modals": [
        {
            "elementType": "modal",
            "id": "event-modal",
            "title": "Event",
            "rows": [
                {
                    "type": "layout",
                    "direction": "column",
                    "children": [
                        { "type": "card", "contentType": "md", "text": "## {{ row.title }}\n\nOwner: {{ row.owner }}" }
                    ]
                }
            ]
        }
    ]
}
```

**Custom category colors:**

```json
{
    "type": "calendar",
    "datasetId": "events",
    "startColumn": "start",
    "titleColumn": "title",
    "categoryColumn": "kind",
    "color": ["#4e79a7", "#e15759", "#59a14f"]
}
```

## Tips & gotchas

- **Read-only by design.** The calendar never mutates data — no event creation, editing, or dragging.
- **Times are UTC** everywhere (labels, today highlight, now-line) for consistency with the rest of the library. Store datetimes accordingly.
- **Multi-day bars repeat per week row**: a three-week event shows one bar per week, with squared edges and a `«` marker where it continues from a previous row.
- **"+N more" opens day view** rather than a popover — the day view is the full-detail surface.
- **An overnight event ending at exactly midnight** (e.g. 22:00 → 00:00) occupies only the starting day, as you'd expect.
- **Short late-evening events stay on their own day.** A point-in-time or very short event is drawn as a small block so it stays readable, but the block never extends past midnight into the next day's column.
- **Only the active view persists** (month/week/day). The anchor date deliberately resets to `defaultDate`/today on reload so readers don't get stranded weeks in the past.
- **`maxEventsPerDay` counts lanes, not events**: a spanning bar occupies its lane across every day it covers.
- Give the visual an `id` for view persistence and link anchors, as with every visual.

## Related

- [Table](table.md) — the same row-modal API on tabular data
- [Modals](../modals.md) — custom row-templated modals
- [Persistent View State](../persistent-view-state.md)
- [Datasets](../datasets.md) — `date`/`datetime` dtypes and parsing
- Live example: [../../test-calendar.html](../../test-calendar.html)
