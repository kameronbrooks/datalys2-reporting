# Datalys2 Reporting Documentation
**Version 0.2.12**

> **📚 Extensive per-feature documentation now lives in [docs/](docs/README.md)** — one file per feature with many worked examples, verified against the source. This single-file document is kept as a quick reference; where the two disagree, the docs/ folder is authoritative.


This documentation guides you on how to create HTML reports using the Datalys2 Reporting library.

**Note:**
This is still early in development and each patch version could have breaking changes.

## HTML Structure

To create a report, you need a standard HTML file that includes the library's CSS, the library's JavaScript bundle, a root container, and a special script tag for the data.

You can also use standard HTML meta tags to configure the report header information.

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    
    <!-- Report Metadata -->
    <title>Your Report Title</title>
    <meta name="description" content="A brief description of this report">
    <meta name="author" content="Report Author Name">
    <meta name="last-updated" content="2024-01-01">
    <meta name="dl-version" content="0.2.2">

    <!-- Include the library styles -->
    <link rel="stylesheet" href="path/to/dl2-style.css">
</head>
<body>
    <!-- The root element where the app will mount -->
    <div id="root"></div>

    <!-- The configuration data for the report -->
    <script id="report-data" type="application/json">
    {
        "pages": [],
        "datasets": {}
    }
    </script>

    <!-- Include the library script -->
    <script src="path/to/datalys2-reports.min.js"></script>
</body>
</html>
```

### Report Metadata

The application reads the following tags from the `<head>` to populate the report header:

| Tag / Name | Description |
|------------|-------------|
| `<title>` | Sets the main title of the report. |
| `description` | Sets the report description text. |
| `author` | Displays the author's name. |
| `last-updated` | Displays the last updated date/time. |

## The `report-data` Script

The core of the report configuration lives inside the `<script id="report-data" type="application/json">` tag. This JSON object must adhere to the `ApplicationData` structure.

**Alternative: Compressed report-data**

For reports with large configuration objects, you can compress the `report-data` itself using gzip and base64 encoding. Simply change the script type to `text/b64-gzip` and provide the compressed string:

```html
<script id="report-data" type="text/b64-gzip">
H4sIAAAAAAAAA6tWKkktLlGyUlAqS8wpTtVRKi1OLUpV0lFQSixOVbICMqAMqFpbAJ2MupsmAAAA
</script>
```

The library will automatically detect the compressed format and decompress it before parsing the configuration.

### Root Object

| Property | Type | Description |
|----------|------|-------------|
| `pages` | `ReportPage[]` | An array of page definitions. |
| `modals` | `ReportModal[]` | Optional. An array of global modal definitions. |
| `datasets` | `Record<string, Dataset>` | A dictionary of datasets used by the visuals. |

### Datasets

Datasets are defined in the `datasets` object. The key is the `datasetId` referenced by visuals.

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | The unique ID of the dataset. |
| `data` | `any[]` | The actual data records (can be empty if using compression). |
| `columns` | `string[]` | Array of column names. |
| `dtypes` | `string[]` | Array of data types for columns (e.g., 'string', 'number'). |
| `format` | `string` | Data format: `'table'`, `'records'`, `'list'`, or `'record'`. |
| `compression` | `string` | Optional. Set to `'gzip'` to enable decompression. |
| `compressedData` | `string` | Optional. The ID of a script tag containing the base64-encoded gzip data. |
| `source` | `string` | Optional. Makes this a **derived dataset**: the ID of another dataset to derive from. See [Derived Datasets](#derived-datasets). |
| `filter` | `FilterExpression` | Optional (derived datasets). Filter applied to the source dataset. See [Filtering & Aggregation](#filtering--aggregation). |
| `aggregate` | `AggregateSpec` | Optional (derived datasets). Group/aggregate applied after the filter. |
| `url` | `string` | Optional. Makes this a **remote dataset**, fetched at load time. See [Remote Datasets](#remote-datasets). |
| `extract` | `string` | Optional (remote JSON). Dot-path to the rows inside the response, e.g. `"result.rows"`. |
| `responseType` | `'json' \| 'csv'` | Optional (remote). How to parse the response body. Default `'json'`. |
| `headers` | `object` | Optional (remote). Extra request headers. |
| `refreshInterval` | `number` | Optional (remote). Re-fetch every N seconds. |

> The inner `id` property may be omitted — it is filled in automatically from the dictionary key.

#### Remote Datasets

A dataset with a `url` is fetched when the report loads. The report renders immediately; visuals bound to it show a loading placeholder until the data arrives, and an inline error if the fetch fails. A JSON response may be a bare array of rows or a full `{ columns, dtypes, format, data }` object; CSV responses (`responseType: "csv"`) parse their header row into a records dataset. `refreshInterval` re-fetches periodically, swapping data in place. Derived datasets may point at a remote source. Endpoints must be CORS-accessible. Full reference: [docs/datasets.md](docs/datasets.md#remote-datasets).

```json
"sales": {
    "url": "https://example.com/api/sales.json",
    "extract": "result.rows",
    "refreshInterval": 60
}
```

**Example Dataset (Records Format):**
```json
"salesData": {
    "id": "salesData",
    "format": "records",
    "columns": ["Region", "Sales"],
    "dtypes": ["string", "number"],
    "data": [
        { "Region": "North", "Sales": 1000 },
        { "Region": "South", "Sales": 1500 }
    ]
}
```

**Example Dataset (Table Format):**
```json
"inventoryData": {
    "id": "inventoryData",
    "format": "table",
    "columns": ["Item", "Quantity"],
    "dtypes": ["string", "number"],
    "data": [
        ["Widget A", 500],
        ["Widget B", 300]
    ]
}
```

## Data Compression

For large datasets, you can use gzip compression to reduce the HTML file size. The library uses the built-in `DecompressionStream` API (available in modern browsers) to decompress data on the fly.

### How to use Compression

1.  **Compress your data**: Gzip your JSON data and encode it as a Base64 string.
2.  **Store in a separate script tag**: Place the Base64 string in a `<script>` tag with `type="text/b64-gzip"`.
3.  **Reference the script ID**: In your `report-data` JSON, set `compression: "gzip"` and `compressedData` to the ID of that script tag.

**Example:**

```html
<!-- The compressed data -->
<script id="large-data-source" type="text/b64-gzip">
H4sIAAAAAAAACouOVvIsSc1VcFTSMTQwiNWBcp2UdIyQuM5KOsYGBrGxAEZgS5ouAAAA
</script>

<!-- The report configuration -->
<script id="report-data" type="application/json">
{
    "datasets": {
        "compressedDataset": {
            "id": "compressedDataset",
            "format": "table",
            "columns": ["Item", "Value"],
            "dtypes": ["string", "number"],
            "compression": "gzip",
            "compressedData": "large-data-source",
            "data": []
        }
    }
}
</script>
```

### Memory Management (GC)

Decompressing large strings can consume significant memory. You can instruct the library to clear the source strings from memory once decompression is complete by adding a meta tag to your `<head>`:

```html
<meta name="gc-compressed-data" content="true">
```

When this tag is present, the library will:
1.  Clear the `textContent` of any script tags referenced by `compressedData`.
2.  Delete the `compressedData` property from the dataset objects.

This allows the browser's Garbage Collector to reclaim the memory used by the large Base64 strings.

## Pages

Each page in the `pages` array represents a tab in the report.

| Property | Type | Description |
|----------|------|-------------|
| `title` | `string` | The title of the tab/page. |
| `description` | `string` | Optional description. |
| `lastUpdated` | `string` | ISO date string. |
| `rows` | `Layout[]` | An array of layout rows. |

### Layouts & Visuals

The `rows` array contains layout objects. Layouts can contain other layouts or visuals.

#### Common Properties (All Elements)

| Property | Type | Description |
|----------|------|-------------|
| `type` | `string` | The type of component (e.g., `layout`, `card`, `kpi`, `tabs`). |
| `padding` | `number` | Padding in pixels (default 10 for visuals). |
| `margin` | `number` | Margin in pixels (default 0 — spacing between elements is owned by the layout `gap`). |
| `border` | `boolean/string` | CSS border or boolean to enable default. |
| `shadow` | `boolean/string` | CSS box-shadow or boolean to enable default. |
| `flex` | `number` | Flex grow value. `flex: 0` keeps the element at its natural size. |
| `modalId` | `string` | Optional. The ID of a modal to open when the element is hovered and the expand icon is clicked. |
| `filter` | `FilterExpression` | Optional (visuals). Per-visual filter over the referenced dataset. See [Filtering & Aggregation](#filtering--aggregation). |
| `aggregate` | `AggregateSpec` | Optional (visuals). Per-visual group/aggregate (applied after `filter`). |

**How element types are resolved:** the preferred key is `type`. For backward compatibility the older `elementType` key still works (`"elementType": "visual"` + `"type": "gauge"`, or a bare `"elementType": "pie"`); when both are present, `type` wins. As a safety net, an object with a `children` array and no visual type is treated as a layout.

#### Layout Component (`type: "layout"`)

| Property | Type | Description |
|----------|------|-------------|
| `direction` | `'row' \| 'column' \| 'grid'` | Direction of children. |
| `columns` | `number` | Optional. Number of columns for grid layout (default: 3). |
| `gap` | `string \| number` | Optional. Gap between elements (default: 10px for all directions). |
| `wrap` | `boolean` | Optional (row/column). Allow children to wrap onto multiple lines. |
| `align` | `string` | Optional (row/column). CSS `align-items` (e.g. `'center'`, `'stretch'`). |
| `justify` | `string` | Optional (row/column). CSS `justify-content` (e.g. `'center'`, `'space-between'`). |
| `minChildWidth` | `number \| string` | Optional (grid). Responsive grid: columns become `repeat(auto-fit, minmax(minChildWidth, 1fr))` instead of a fixed count. |
| `title` | `string` | Optional. Rendered above the layout's content in all directions. |
| `children` | `Array` | Array of child elements (Layouts or Visuals). |

**Example — responsive grid and a wrapping row:**

```json
{
    "type": "layout",
    "direction": "grid",
    "minChildWidth": 240,
    "children": [ { "type": "card", "text": "A" }, { "type": "card", "text": "B" } ]
}
```

```json
{
    "type": "layout",
    "direction": "row",
    "wrap": true,
    "align": "center",
    "gap": 20,
    "children": [ { "type": "kpi", "datasetId": "d1", "flex": 0 }, { "type": "kpi", "datasetId": "d1", "flex": 0 } ]
}
```

#### Visual Components

All visuals require a `datasetId` pointing to a key in the `datasets` object. Most visuals also support an optional `otherElements` array for adding annotations like trend lines, markers, and custom axes.

**1. Card (`type: "card"`)**

Displays a simple text card.

| Property | Type | Description |
|----------|------|-------------|
| `title` | `string` | Optional title header. |
| `text` | `string` | The main content text. |

`title` and `text` support a template syntax using `{{ ... }}` placeholders. The contents of each placeholder are evaluated as a **JavaScript expression**.

Available variables inside `{{ ... }}`:

- `datasets`: the datasets object from `report-data`
- `props`: reserved for future use (currently `{}` for cards)
- `helpers`: helper functions

Convenience: the following helper functions are also available directly (they are destructured from `helpers`):

- `count(datasetId)`
- `sum(datasetId, column)`, `avg(datasetId, column)`, `min(datasetId, column)`, `max(datasetId, column)` (these operate on `table`-format datasets)
- `formatNumber(value, digits?)`, `formatPercent(value, digits?)`, `formatCurrency(value, symbol?, digits?)`

⚠️ **Security note:** because `report-data` is embedded in the HTML, this means your report configuration can execute arbitrary code in the viewer’s browser. Only use this if the HTML/JSON is trusted.

**Example Card with computed text:**

```json
{
    "type": "card",
    "title": "Dataset Summary",
    "text": "Rows in tasksData: {{count('tasksData')}}"
}
```

You can also provide an object form if you want the whole value to be a single expression:

```json
{
    "type": "card",
    "title": { "expr": "'Rows: ' + count('tasksData')" },
    "text": { "expr": "formatCurrency(sum('kpiData', 'Value'), '$', 0)" }
}
```

**2. KPI (`type: "kpi"`)**

Displays a Key Performance Indicator with optional comparison and breach status.

| Property | Type | Description |
|----------|------|-------------|
| `valueColumn` | `string \| number` | Column for the main value. |
| `comparisonColumn` | `string \| number` | Column for the comparison value (e.g., yesterday). |
| `comparisonRowIndex` | `number` | Index of the row in the dataset to use for comparison. Supports negative indices (e.g., -1 for last row). If not provided, uses the same row as `rowIndex`. |
| `comparisonText` | `string` | The comparison text to show alongside the comparison value. Ex. ("Last Month", "Yesterday", etc.) |
| `rowIndex` | `number` | Index of the row in the dataset to display (default 0). Supports negative indices (e.g., -1 for last row). |
| `format` | `'number' \| 'currency' \| 'percent' \| 'date' \| 'hms'` | Formatting style. |
| `roundingPrecision` | `number` | The rounding precision for the output |
| `currencySymbol` | `string` | Symbol for currency (default '$'). |
| `goodDirection` | `'higher' \| 'lower'` | Which direction is considered "good". |
| `breachValue` | `number` | Value that triggers a breach indicator. |
| `warningValue` | `number` | Value that triggers a warning indicator. |
| `title` | `string` | Optional title for the KPI card. |
| `description` | `string` | Optional description text displayed at the bottom. |
| `width` | `number` | Optional width for the KPI card. |
| `height` | `number` | Optional height for the KPI card. |

**3. Pie Chart (`type: "pie"`)**

| Property | Type | Description |
|----------|------|-------------|
| `categoryColumn` | `string \| number` | Column for slice labels. |
| `valueColumn` | `string \| number` | Column for slice size. |
| `innerRadius` | `number` | For donut chart style. |
| `showLegend` | `boolean` | Whether to show the legend. |

**4. Stacked / Clustered Bar Chart (`type: "stackedBar"`, `type: "clusteredBar"`)**

| Property | Type | Description |
|----------|------|-------------|
| `xColumn` | `string \| number` | Column for X-axis categories. |
| `yColumns` | `string[]` | Array of columns for Y-axis values (series). |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |
| `showLegend` | `boolean` | Whether to show the legend. |
| `showLabels` | `boolean` | Whether to show value labels on bars. |
| `threshold` | `ThresholdConfig` | Optional. Threshold configuration for pass/fail coloring (clusteredBar only). See [Threshold Configuration](#threshold-configuration). |

**5. Scatter Plot (`type: "scatter"`)**

| Property | Type | Description |
|----------|------|-------------|
| `xColumn` | `string \| number` | Column for X-axis values (numeric). |
| `yColumn` | `string \| number` | Column for Y-axis values (numeric). |
| `categoryColumn` | `string \| number` | Optional column for coloring points by category. |
| `showTrendline` | `boolean` | Whether to show a linear regression trendline. |
| `showCorrelation` | `boolean` | Whether to show correlation stats (r, r², equation). |
| `pointSize` | `number` | Size of the data points (default 5). |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |

**6. Table (`type: "table"`)**

Displays data in a tabular format with type-aware sorting (single and multi-column), search, pagination, column hiding, grouping with aggregates, CSV export / clipboard copy, and a right-click context menu.

| Property | Type | Description |
|----------|------|-------------|
| `columns` | `string[]` | Optional array of column names to display. Defaults to all. |
| `pageSize` | `number` | Number of rows per page (default 10). When grouped, this is the number of **groups** per page. |
| `tableStyle` | `'plain' \| 'bordered' \| 'alternating'` | Visual style of the table (default 'plain'). |
| `showSearch` | `boolean` | Whether to show the search bar (default true). |
| `title` | `string` | Optional title for the table. |
| `sortable` | `boolean` | Enable click-to-sort on headers (default true). |
| `defaultSort` | `{column, direction}[]` | Initial sort keys in priority order, e.g. `[{"column": "region", "direction": "asc"}]`. |
| `hiddenColumns` | `string[]` | Columns hidden initially; users can re-show them via the **Columns** menu. |
| `allowColumnHiding` | `boolean` | Show the Columns menu and Hide options (default true). |
| `groupBy` | `string` | Group rows by this column initially. Users can also group via right-click. |
| `groupAggregates` | `{column, fn, as?}[]` | Aggregates shown in each group header (fns: `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`). |
| `groupsCollapsed` | `boolean` | Start with all groups collapsed (default false). |
| `enableExport` | `boolean` | Show the Export button and menu entries (default true). |
| `exportFileName` | `string` | File name for CSV export (default: title or datasetId). |
| `contextMenu` | `boolean` | Enable the right-click menu (default true). |
| `maxHeight` | `number` | Max body height in px; enables scrolling with a sticky header. |
| `stickyHeader` | `boolean` | Sticky header (defaults to true when `maxHeight` is set). |
| `totalRow` | `boolean \| object` | Grand-total row at the bottom, computed over the **filtered** data (all pages). `true` sums every numeric column. Or `{ "label": "Grand Total", "fns": { "amount": "sum", "units": "avg" } }` for per-column aggregate functions. Sticky when `maxHeight` is set. |
| `totalColumn` | `boolean \| object` | Per-row total column appended on the right. `true` sums every numeric visible column, or `{ "label": "Sum", "columns": ["units", "amount"] }` to control the summed columns. |
| `persistState` | `boolean` | Persist runtime view changes (sort, hidden columns, grouping) in the browser. Default **true** when the visual has an `id`. See [Persistent View State](#persistent-view-state). |
| `columnFormats` | `object` | Per-column display formats. See [Column formatting](#column-formatting-columnformats). |
| `conditionalFormats` | `object[]` | Cell/row highlight rules. See [Conditional formatting](#conditional-formatting-conditionalformats). |

> Totals are display-only: CSV export and clipboard copy contain the data rows without the totals.

**Column formatting (`columnFormats`):**

Formats values for display without changing the underlying data. Keys are column names; values are a format spec or a shorthand format string:

```json
"columnFormats": {
    "amount":  { "format": "currency", "symbol": "$", "digits": 0 },
    "rate":    { "format": "percent", "digits": 1 },
    "elapsed": { "format": "hms" },
    "created": "date"
}
```

| Property | Type | Description |
|----------|------|-------------|
| `format` | `'number' \| 'currency' \| 'percent' \| 'date' \| 'hms'` | Formatting style (same enum as the Card/KPI `format` prop). `hms` renders seconds as `HH:MM:SS`. |
| `digits` | `number` | Decimal places (defaults: currency 2, percent 1, number locale default). |
| `symbol` | `string` | Currency symbol when format is `'currency'` (default `$`). |

Formats apply to body cells, the total row, the total column (when every summed column shares the same format), group aggregates (match on the aggregate's `as` name), and row detail modals. **Display-only:** CSV export keeps raw values; clipboard copy matches the formatted on-screen view.

**Conditional formatting (`conditionalFormats`):**

Highlights cells or whole rows when a row matches a rule. `when` uses the standard [filter grammar](#filtering--aggregation):

```json
"conditionalFormats": [
    { "when": { "column": "amount", "op": "gt", "value": 10000 }, "style": "success" },
    { "when": { "column": "region", "op": "eq", "value": "EU" }, "target": "row", "style": "info" },
    { "when": { "column": "margin", "op": "lt", "value": 0 }, "css": { "color": "var(--dl2-error)", "fontWeight": 600 } }
]
```

| Property | Type | Description |
|----------|------|-------------|
| `when` | `FilterExpression` | **Required.** Filter the row must match (full grammar incl. `and`/`or`/`not`). |
| `target` | `'cell' \| 'row'` | Style the matching cell(s) (default) or the whole row. |
| `columns` | `string[]` | Cell target only: columns to style. Defaults to the `when` condition's own column; **required** when `when` is a compound expression. |
| `style` | `string` | Named preset: `success`, `warning`, `error`, `info`, `muted` (theme-aware, light/dark). |
| `css` | `object` | Inline CSS overrides (camelCase keys), applied over `style`. |

The first matching rule wins per target (one row rule and one cell rule may compose). Rules apply to data rows only — totals and group aggregate rows are exempt.

**Row detail modals:**

| Property | Type | Description |
|----------|------|-------------|
| `rowModal` | `boolean` | Allow opening a row (double-click, or right-click → Open details) in a built-in detail modal listing the row's values. |
| `rowModalId` | `string` | Open rows in a **custom modal** from the report's `modals` array instead. Implies `rowModal`. |
| `rowModalColumns` | `string[]` | Columns shown in the built-in modal (defaults to the visible columns; may include any dataset column, e.g. hidden ones). |
| `rowModalTitle` | `string` | Title of the built-in modal (default "Details"). |

Inside a custom row modal, **card templates can reference the clicked row** via the `row` variable:

```json
"modals": [
    {
        "id": "order-detail-modal",
        "title": "Order",
        "rows": [{
            "direction": "column",
            "children": [{
                "type": "card",
                "title": "Order #{{ row.id }} — {{ row.region }}",
                "contentType": "md",
                "text": "**Rep:** {{ row.rep }}\n**Amount:** {{ formatCurrency(row.amount) }}"
            }]
        }]
    }
]
```

```json
{ "type": "table", "datasetId": "orders", "rowModalId": "order-detail-modal" }
```

**Built-in user interactions:**

| Interaction | Effect |
|-------------|--------|
| Click a header | Sort by that column (asc → desc → clear). |
| Shift+click a header | Add the column as a secondary sort key (priority numbers appear next to the arrows). |
| Right-click a header | Sort asc/desc, clear sort, hide column, group by column, export CSV, copy table. |
| Right-click a cell | Copy cell, copy row, export CSV. |
| **Columns** button | Check/uncheck columns to show/hide. |
| **Export** button | Download the current view (filtered + sorted, all pages, visible columns) as CSV. |
| Click a group header | Collapse/expand the group. |

**Example — grouped, pre-sorted table with a sticky header:**

```json
{
    "type": "table",
    "datasetId": "orders",
    "title": "Orders by Region",
    "groupBy": "region",
    "groupAggregates": [{ "column": "amount", "fn": "sum", "as": "total" }],
    "defaultSort": [{ "column": "amount", "direction": "desc" }],
    "hiddenColumns": ["internal_id"],
    "maxHeight": 400
}
```

**7. Checklist (`type: "checklist"`)**

Displays a **read-only** list of tasks with status indicators derived from the dataset: `Complete` (truthy `statusColumn`), and — when a due-date `warningColumn` is configured — `Overdue`, `Due Soon` (within `warningThreshold` days), or `Pending`. The checklist never mutates data; completion always comes from the dataset.

Since 0.4.1 the checklist shares the table's UX: type-aware sorting (single + Shift-click multi-sort), column hiding, right-click context menus, CSV export / clipboard copy, sticky header via `maxHeight`, row detail modals, `columnFormats` / `conditionalFormats`, and persistent view state. On top of that it adds status filter chips, a completion progress bar, and urgency-aware sorting.

**Checklist-specific properties:**

| Property | Type | Description |
|----------|------|-------------|
| `statusColumn` | `string` | **Required**. Column name containing boolean/truthy value for completion. |
| `warningColumn` | `string` | Optional. Column name containing a date to check against. |
| `warningThreshold` | `number` | Optional. Days before due date to trigger warning (default 3). |
| `columns` | `string[]` | Optional array of column names to display (defaults to all except `statusColumn`). |
| `showStatusFilter` | `boolean` | Show the status chips row: **All / Pending / Due Soon / Overdue / Complete** with counts. Clicking a chip hides/shows that status; **All** resets. Default true. |
| `showProgress` | `boolean` | Show the completion progress bar (computed over the searched data, before the chips filter). Default true. |
| `hideCompleted` | `boolean` | Start with completed tasks hidden (the Complete chip toggled off). Users can toggle them back at runtime. Default false. |
| `defaultSort` | `{column, direction}[]` | Initial sort keys. The special column name `"status"` sorts by urgency. **Default: urgency (overdue → due soon → pending → complete), then due date.** |

**Shared table properties** — same behavior as the Table visual: `pageSize`, `showSearch`, `sortable`, `hiddenColumns`, `allowColumnHiding`, `enableExport`, `exportFileName`, `contextMenu`, `maxHeight`, `stickyHeader`, `rowModal`, `rowModalId`, `rowModalColumns`, `rowModalTitle`, `persistState`, `columnFormats`, `conditionalFormats`.

Notes:

- The **Status** column header sorts by urgency (click, or right-click → "Sort by urgency"). Persisted view state includes sort, hidden columns, and the chips selection.
- CSV export / clipboard copy include a derived `Status` column (`Complete` / `Pending` / `Due Soon` / `Overdue`).
- The built-in row modal shows the status as its first row; custom `rowModalId` modals receive the clicked row via `{{ row.* }}` templates, exactly like tables.

**Example — full-featured checklist:**

```json
{
    "type": "checklist",
    "id": "chk-tasks",
    "datasetId": "tasks",
    "title": "Project Tasks",
    "statusColumn": "done",
    "warningColumn": "due",
    "warningThreshold": 5,
    "hideCompleted": true,
    "maxHeight": 420,
    "rowModal": true,
    "columnFormats": { "due": "date", "estHours": { "format": "number", "digits": 1 } }
}
```

**8. Histogram (`type: "histogram"`)**

Displays the distribution of a numerical dataset.

| Property | Type | Description |
|----------|------|-------------|
| `column` | `string \| number` | Column containing the numerical values to bin. |
| `bins` | `number` | Number of bins to divide the data into (default 10). |
| `color` | `string` | Color of the bars (default "#69b3a2"). |
| `showLabels` | `boolean` | Whether to show count labels on top of bars. |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |

**9. Heatmap (`type: "heatmap"`)**

Displays data in a matrix where values are represented by colors.

| Property | Type | Description |
|----------|------|-------------|
| `xColumn` | `string \| number` | Column for X-axis categories. |
| `yColumn` | `string \| number` | Column for Y-axis categories. |
| `valueColumn` | `string \| number` | Column for the heat value. |
| `showCellLabels` | `boolean` | Whether to show the value text inside cells. |
| `minValue` | `number` | Optional minimum value for color scale. |
| `maxValue` | `number` | Optional maximum value for color scale. |
| `color` | `string \| string[]` | Color scheme or array of colors for the heat scale. Supports D3 interpolator names (e.g., "Viridis", "Magma", "YlOrRd") or an array of color strings for custom interpolation. |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |

**Example Heatmap with custom colors:**

```json
{
    "type": "heatmap",
    "datasetId": "salesMatrix",
    "xColumn": "Month",
    "yColumn": "Region",
    "valueColumn": "Sales",
    "color": "Viridis"
}
```

**10. Line Chart (`type: "line"`)**

Displays data points connected by straight or smooth lines.

| Property | Type | Description |
|----------|------|-------------|
| `xColumn` | `string \| number` | Column for X-axis values (usually time or category). |
| `yColumns` | `string \| string[]` | Column(s) for Y-axis values (series). |
| `smooth` | `boolean` | Whether to use a smooth curve instead of straight lines. |
| `showLegend` | `boolean` | Whether to show the legend. |
| `showLabels` | `boolean` | Whether to show value labels on points. |
| `minY` | `number` | Optional minimum Y-axis value. |
| `maxY` | `number` | Optional maximum Y-axis value. |
| `colors` | `string[]` | Array of colors for the lines. |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |
| `threshold` | `ThresholdConfig` | Optional. Threshold configuration for pass/fail coloring. See [Threshold Configuration](#threshold-configuration). |

**Example Line Chart with Threshold:**

```json
{
    "type": "line",
    "datasetId": "salesData",
    "xColumn": "Month",
    "yColumns": ["Revenue"],
    "smooth": true,
    "threshold": {
        "value": 5000,
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "mode": "above",
        "showLine": true,
        "blendWidth": 8
    }
}
```

**11. Area Chart (`type: "area"`)**

Displays data as filled areas below lines. Supports all the same features as Line Chart plus additional fill options.

| Property | Type | Description |
|----------|------|-------------|
| `xColumn` | `string \| number` | Column for X-axis values (usually time or category). |
| `yColumns` | `string \| string[]` | Column(s) for Y-axis values (series). |
| `smooth` | `boolean` | Whether to use a smooth curve instead of straight lines. |
| `showLegend` | `boolean` | Whether to show the legend. |
| `showLabels` | `boolean` | Whether to show value labels on points. |
| `showLine` | `boolean` | Whether to show the line stroke on top of the area (default: true). |
| `showMarkers` | `boolean` | Whether to show interactive marker points (default: true). |
| `fillOpacity` | `number` | Opacity of the area fill, 0-1 (default: 0.3). |
| `minY` | `number` | Optional minimum Y-axis value. |
| `maxY` | `number` | Optional maximum Y-axis value. |
| `colors` | `string[]` | Array of colors for the areas. |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |
| `threshold` | `ThresholdConfig` | Optional. Threshold configuration for pass/fail coloring. See [Threshold Configuration](#threshold-configuration). |

**Example Area Chart:**

```json
{
    "type": "area",
    "datasetId": "temperatureData",
    "xColumn": "Date",
    "yColumns": ["Temperature"],
    "smooth": true,
    "fillOpacity": 0.4,
    "showMarkers": true,
    "threshold": {
        "value": 75,
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "mode": "below",
        "showLine": true,
        "applyTo": "both"
    }
}
```

**12. Box Plot (`type: "boxplot"`)****

Displays the distribution of data through their quartiles. Supports two modes: raw data calculation and pre-calculated values.

| Property | Type | Description |
|----------|------|-------------|
| `dataColumn` | `string \| number` | **Data Mode**. Column containing raw numerical values to calculate box stats. |
| `categoryColumn` | `string \| number` | Optional. Column to group data by (Data Mode) or label rows (Pre-calc Mode). |
| `minColumn` | `string \| number` | **Pre-calc Mode**. Column for minimum value. |
| `q1Column` | `string \| number` | **Pre-calc Mode**. Column for first quartile. |
| `medianColumn` | `string \| number` | **Pre-calc Mode**. Column for median. |
| `q3Column` | `string \| number` | **Pre-calc Mode**. Column for third quartile. |
| `maxColumn` | `string \| number` | **Pre-calc Mode**. Column for maximum value. |
| `meanColumn` | `string \| number` | Optional. Column for mean value. |
| `direction` | `'vertical' \| 'horizontal'` | Orientation of the boxes (default 'vertical'). |
| `showOutliers` | `boolean` | Whether to show outliers as rhombus shapes (Data Mode only, default true). |
| `color` | `string \| string[]` | Fill color for the boxes. Supports a single color string, an array of colors, or D3 scheme names (e.g., "Category10", "Tableau10"). (default "#69b3a2"). |
| `xAxisLabel` | `string` | Label for X-axis. |
| `yAxisLabel` | `string` | Label for Y-axis. |

**Example Box Plot (Raw Data Mode):**

```json
{
    "type": "boxplot",
    "datasetId": "surveyResults",
    "dataColumn": "Score",
    "categoryColumn": "Department",
    "color": "Tableau10",
    "direction": "horizontal"
}
```

**13. Gauge (`type: "gauge"`)**

Displays a gauge/speedometer visualization with an animated needle, optional range bands, and value display. The gauge animates smoothly when first rendered.

| Property | Type | Description |
|----------|------|-------------|
| `valueColumn` | `string \| number` | Column containing the gauge value (default: 0). |
| `rowIndex` | `number` | Row index to read the value from (default: 0). |
| `minValue` | `number` | Minimum value for the gauge scale (default: 0). |
| `maxValue` | `number` | Maximum value for the gauge scale (default: 100). |
| `title` | `string` | Optional title displayed above the gauge. |
| `thickness` | `number` | Arc thickness in pixels (default: 24). |
| `startAngle` | `number` | Start angle in radians (default: -π/2, i.e., -90°). |
| `endAngle` | `number` | End angle in radians (default: π/2, i.e., 90°). |
| `ranges` | `GaugeRange[]` | Optional array of range bands with colors. |
| `trackColor` | `string` | Background track color when no ranges are defined. |
| `valueColor` | `string` | Color for the value arc when no ranges are defined. |
| `needleColor` | `string` | Color of the needle (default: `var(--dl2-text-main)`). |
| `showNeedle` | `boolean` | Whether to show the needle (default: true). |
| `showValue` | `boolean` | Whether to show the center value (default: true). |
| `showLegend` | `boolean` | Whether to show a legend for the ranges (default: false). |
| `showMinMax` | `boolean` | Whether to show min/max labels (default: true). |
| `format` | `'number' \| 'currency' \| 'percent'` | Display format for the value. |
| `roundingPrecision` | `number` | Decimal precision for the value (default: 1). |
| `currencySymbol` | `string` | Currency symbol when format is 'currency' (default: '$'). |
| `unit` | `string` | Optional unit text displayed below the value. |
| `colors` | `ColorProperty` | Color palette for ranges (D3 scheme or array). |

**GaugeRange Object:**

| Property | Type | Description |
|----------|------|-------------|
| `from` | `number` | Optional. Start value of the range. If null/undefined, effectively minValue (or -Infinity). |
| `to` | `number` | Optional. End value of the range. If null/undefined, effectively maxValue (or +Infinity). |
| `color` | `string` | Optional. Color for this range segment. |
| `label` | `string` | Optional. Label for this range. |

**Features:**
- **Animation:** The needle animates from 0 to the target value when the gauge first appears.
- **Interactivity:** Hovering over arc segments highlights them and shows a tooltip with range information.
- **Value Background:** A subtle background appears behind the value text when the needle might overlap it for better readability.
- **Legend:** Optionally displays a legend below the gauge with color indicators, labels, and range values with support for open-ended ranges (e.g. `100+` or `< 50`).

**Example Gauge (Simple):**

```json
{
    "type": "gauge",
    "datasetId": "scoreData",
    "valueColumn": "Score",
    "title": "Performance Score",
    "minValue": 0,
    "maxValue": 100,
    "unit": "pts"
}
```

**Example Gauge with Ranges:**

```json
{
    "type": "gauge",
    "datasetId": "csatData",
    "valueColumn": "CSAT",
    "title": "Customer Satisfaction",
    "minValue": 0,
    "maxValue": 100,
    "unit": "%",
    "ranges": [
        { "from": 0, "to": 50, "color": "#e74c3c", "label": "Poor" },
        { "from": 50, "to": 75, "color": "#f39c12", "label": "Average" },
        { "from": 75, "to": 100, "color": "#27ae60", "label": "Good" }
    ]
}
```

**14. Tabs (`type: "tabs"`, alias `type: "tabgroup"`)**

A **container visual** that shows one child view at a time behind a tab strip. Usable anywhere a visual can go — for example, a row can contain a tab group that switches between a chart, a table, and a grid. Tabs may contain any layouts/visuals, including nested tab groups. Tabs does not require a `datasetId`.

| Property | Type | Description |
|----------|------|-------------|
| `tabs` | `Tab[]` | **Required.** The tabs to show. |
| `defaultTab` | `number` | Index of the tab shown initially (default 0). |
| `title` | `string` | Optional title above the tab strip. |

Each tab object:

| Property | Type | Description |
|----------|------|-------------|
| `title` | `string` | The tab label. |
| `children` | `Array` | Visuals/layouts to show in this tab (rendered as a row). |
| `layout` | `Layout` | Alternative to `children`: a full layout object for complete control (direction, gap, etc.). |

Inactive tabs are unmounted, so charts re-measure correctly whenever their tab becomes visible.

**Example — a row with a KPI beside a tab group:**

```json
{
    "type": "layout",
    "direction": "row",
    "children": [
        { "type": "kpi", "datasetId": "metrics", "valueColumn": "score", "flex": 0 },
        {
            "type": "tabs",
            "flex": 2,
            "tabs": [
                {
                    "title": "Trend",
                    "children": [ { "type": "line", "datasetId": "metrics", "xColumn": "date", "yColumns": "score" } ]
                },
                {
                    "title": "Data",
                    "children": [ { "type": "table", "datasetId": "metrics" } ]
                },
                {
                    "title": "Breakdown",
                    "layout": {
                        "direction": "grid",
                        "columns": 2,
                        "children": [ { "type": "card", "text": "..." }, { "type": "card", "text": "..." } ]
                    }
                }
            ]
        }
    ]
}
```

**15. Calendar (`type: "calendar"`)**

A read-only month/week/day calendar (Teams-style) that renders dataset rows as events. Map either a single date column (`dateColumn`) or a start/end pair; timed (datetime) events appear on the hour grid in week/day views, all-day and multi-day events render as spanning bars. All calendar math and displayed times use **UTC**, consistent with date rendering everywhere else in the library. Full reference: [docs/visuals/calendar.md](docs/visuals/calendar.md).

| Property | Type | Description |
|----------|------|-------------|
| `dateColumn` | `string \| number` | Single date/datetime column (one event per row). Wins over `startColumn`. |
| `startColumn` / `endColumn` | `string \| number` | Start/end pair for spanning events (`endColumn` optional). One of `dateColumn`/`startColumn` is required. |
| `titleColumn` | `string \| number` | Event title column (default: first unmapped column). |
| `categoryColumn` | `string \| number` | Optional tag column — colors events and drives the legend. |
| `defaultView` | `"month" \| "week" \| "day"` | Initial view (default `"month"`). |
| `defaultDate` | `string` | Initial anchor date, ISO (default: today). |
| `weekStartsOn` | `0 \| 1` | Sunday (`0`, default) or Monday (`1`). |
| `showWeekends` | `boolean` | Hide Sat/Sun columns when `false` (default `true`). |
| `dayStartHour` / `dayEndHour` | `number` | Visible hour range in week/day views (defaults 0–24). |
| `hourHeight` | `number` | Pixel height per hour row (default 48). |
| `maxEventsPerDay` | `number` | Stacked bars per month cell before "+N more" (default 3). |
| `timeFormat` | `"12h" \| "24h"` | Time label format (default `"12h"`). |
| `maxHeight` | `number` | Max height of the scrollable hour grid (default 560). |
| `color` / `showLegend` / `legendTitle` | — | Category palette and legend, as in other categorical visuals. |
| `rowModal` / `rowModalId` / `rowModalColumns` / `rowModalTitle` | — | Double-click an event to open a detail modal — same API as table row modals. |
| `persistState` | `boolean` | Persist the active view (default `true` when `id` is set). |

```json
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
```

## Filtering & Aggregation

A single dataset can feed many visuals, each with its own client-side filter and/or aggregation — no need to pre-filter data before loading it. There are two mechanisms, powered by the same engine:

1. **Per-visual `filter` / `aggregate` props** — any visual can declare them; only that visual's view of the dataset is affected.
2. **Derived datasets** — a dataset defined as a transformation of another dataset; computed once and reusable by any number of visuals.

### Filter Expressions

A `FilterExpression` is either a single **condition**:

```json
{ "column": "region", "op": "eq", "value": "West" }
```

or a boolean **composition** (`and` / `or` / `not`, nestable to any depth):

```json
{
    "and": [
        { "column": "amount", "op": "gt", "value": 400 },
        { "or": [
            { "column": "category", "op": "eq", "value": "Electronics" },
            { "column": "category", "op": "eq", "value": "Office" }
        ]}
    ]
}
```

**Condition properties:**

| Property | Type | Description |
|----------|------|-------------|
| `column` | `string \| number` | Column name (or index for table-format datasets). |
| `op` | `string` | Operator — see below. |
| `value` | `any` | Comparison value. For `between`, a `[low, high]` pair (or use `values`). |
| `values` | `any[]` | Value list for `in` / `nin` / `between`. |

**Operators:**

| Op | Meaning |
|----|---------|
| `eq`, `neq` | Equals / not equals |
| `gt`, `gte`, `lt`, `lte` | Greater/less than (or equal) |
| `in`, `nin` | Value is in / not in `values` |
| `contains`, `startsWith`, `endsWith` | Case-insensitive string matching |
| `between` | Inclusive range: `"values": [low, high]` |
| `isNull`, `notNull` | Null/empty check (`value` not needed) |

**Dates:** when the column's dtype is `date`/`datetime`, filter values are parsed with the same rules as dataset loading — ISO strings (`"2026-02-01"`) or unix timestamps both work:

```json
{ "column": "date", "op": "between", "values": ["2026-02-01", "2026-03-31"] }
```

### Aggregate Specs

An `AggregateSpec` groups rows and computes one row per group (records format):

```json
{
    "groupBy": ["region"],
    "aggregates": [
        { "column": "amount", "fn": "sum", "as": "total" },
        { "column": "amount", "fn": "count", "as": "orders" }
    ]
}
```

| Property | Type | Description |
|----------|------|-------------|
| `groupBy` | `(string \| number)[]` | Columns to group by (become the first output columns). |
| `aggregates` | `{column, fn, as?}[]` | Aggregate output columns. `as` defaults to `"{fn}_{column}"`. |

Aggregate functions: `sum`, `avg`, `min`, `max`, `count`, `countDistinct`, `first`, `last`.

### Per-Visual Filters

Add `filter` and/or `aggregate` directly on a visual. Other visuals referencing the same `datasetId` are unaffected:

```json
{
    "type": "layout",
    "direction": "row",
    "children": [
        { "type": "table", "datasetId": "sales", "title": "All" },
        { "type": "table", "datasetId": "sales", "title": "West",
          "filter": { "column": "region", "op": "eq", "value": "West" } },
        { "type": "clusteredBar", "datasetId": "sales", "title": "Total by region",
          "aggregate": { "groupBy": ["region"], "aggregates": [{ "column": "amount", "fn": "sum", "as": "total" }] },
          "xColumn": "region", "yColumns": "total" }
    ]
}
```

When both are present, `filter` runs first, then `aggregate`.

### Derived Datasets

Define a dataset as a transformation of another by giving it a `source`. Useful when several visuals share the same filtered/aggregated view — it is computed once at load time:

```json
"datasets": {
    "sales": { "format": "records", "columns": ["region", "category", "amount"], "dtypes": ["str", "str", "float"], "data": [ ... ] },
    "westSales": {
        "source": "sales",
        "filter": { "column": "region", "op": "eq", "value": "West" }
    },
    "westByCategory": {
        "source": "westSales",
        "aggregate": { "groupBy": ["category"], "aggregates": [{ "column": "amount", "fn": "sum", "as": "total" }] }
    }
}
```

Derived datasets can chain (as above). Circular `source` chains and missing sources are reported as console warnings and left unresolved.

> Filtering/aggregation applies to `table` and `records` format datasets. `list` and `record` formats pass through unchanged with a console warning.

## Links & Navigation

Every visual with an `id` is a navigation anchor. A link can jump to it from anywhere in the report — switching to the containing page, activating the containing tab (including nested tab groups), scrolling to the visual, and flashing it briefly.

**Link visual (`type: "link"`)** — dataset-free:

| Property | Type | Description |
|----------|------|-------------|
| `targetId` | `string` | Id of the visual to navigate to. |
| `href` | `string` | External URL alternative (opens in a new tab). |
| `label` / `text` | `string` | The link text. |
| `linkStyle` | `'link' \| 'button'` | Inline link (default) or button styling. |

```json
{ "type": "link", "targetId": "orders-table", "label": "Jump to the orders table →" }
```

**Hash links** also work — anywhere you can emit an anchor, `#<visual-id>` navigates, including across pages. E.g. in a markdown card:

```json
{ "type": "card", "contentType": "md", "text": "See the [orders table](#orders-table) for details." }
```

Deep links work too: opening `report.html#orders-table` navigates to that visual on load. If the id isn't found, a `[datalys2]` console warning is emitted (the validator also checks `targetId` values at load).

## Persistent View State

Runtime view changes a user makes are saved in the browser's `localStorage` and restored on the next load — the report config itself is never modified.

What persists (per visual, keyed by its `id`):

- **Table**: sort keys, hidden columns, grouping.
- **Checklist**: sort keys, hidden columns, status chips.
- **Tabs**: the active tab.
- **Calendar**: the active month/week/day view.

Requirements & controls:

- A visual must have a unique `id` for its state to persist (the validator warns about duplicate ids). Set `persistState: false` on a visual to opt out.
- **Reset one visual**: right-click a table header → **Reset view** (clears its saved state and restores the config defaults).
- **Reset the whole report**: a **Reset view** button appears on the right of the headbar whenever the report has saved customizations; it clears everything and reloads.
- Reports are namespaced by `<meta name="report-id" content="...">` when present, else the document title, else the URL path. Give reports a stable `report-id` if their titles change between publishes:

```html
<meta name="report-id" content="quarterly-sales">
```

## Config Validation

On load, the library validates the report config and emits `console.warn` messages prefixed with `[datalys2]` for common mistakes: unknown visual types, missing/unknown `datasetId`s, column names that don't exist in the referenced dataset, unknown filter ops or aggregate functions, empty layouts, tabs without a `tabs` array, and unresolvable derived datasets. Warnings never block rendering.

To disable validation, add:

```html
<meta name="dl2-validate" content="false">
```

When the report contains remote datasets, validation runs once after the fetches settle, so column checks are made against the real response.

## Exporting & Printing

**Chart images.** Right-click any SVG chart for **Export PNG** / **Export SVG**. Theme colors and the visual's background are baked into the file so it renders correctly outside the report. Props: `enableExport` (default true), `exportFileName`, `contextMenu`. Full reference: [docs/chart-export.md](docs/chart-export.md).

**Tables and checklists** export their data as CSV (Export button or right-click → Export CSV / Copy to clipboard).

**Printing (Ctrl+P) / PDF.** Printing renders the *whole* report, not just the visible page: every report page in sequence, every tab flattened into titled sections, tables and checklists unpaginated with groups expanded, calendars without their "+N more" clamps, and scroll containers released. Interactive chrome is hidden and the light palette is pinned regardless of OS theme. For headless PDFs use `page.emulateMediaType('print')` then `page.pdf({ printBackground: true })`. Full reference: [docs/printing.md](docs/printing.md).

## Visual Elements

Visual elements are annotations or additional layers that can be added to most chart-based visuals using the `otherElements` property.

### Common Visual Element Properties

| Property | Type | Description |
|----------|------|-------------|
| `visualElementType` | `string` | The type of element (`trend`, `xAxis`, `yAxis`, `marker`, `label`). |
| `color` | `string` | Optional. Color of the element. |
| `lineStyle` | `string` | Optional. `'solid'`, `'dashed'`, or `'dotted'`. |
| `lineWidth` | `number` | Optional. Width of the line. |
| `label` | `string` | Optional. Text label for the element. |

### Element Types

#### 1. Trend Line (`visualElementType: "trend"`)

Displays a trend line based on provided coefficients.

| Property | Type | Description |
|----------|------|-------------|
| `coefficients` | `number[]` | Array of coefficients for the trend line equation (e.g., `[intercept, slope]`). |

#### 2. Axis Line (`visualElementType: "xAxis" | "yAxis"`)

Displays a custom axis line at a specific value.

| Property | Type | Description |
|----------|------|-------------|
| `value` | `number | Date | string` | The value where the axis line should be placed. |

#### 3. Marker (`visualElementType: "marker"`)

Displays a marker at a specific value.

| Property | Type | Description |
|----------|------|-------------|
| `value` | `number | Date | string` | The value where the marker should be placed. |
| `size` | `number` | Optional. Size of the marker. |
| `shape` | `string` | Optional. `'circle'`, `'square'`, or `'triangle'`. |

#### 4. Label (`visualElementType: "label"`)

Displays a text label at a specific value.

| Property | Type | Description |
|----------|------|-------------|
| `value` | `number | Date | string` | The value where the label should be placed. |
| `fontSize` | `number` | Optional. Font size of the label. |
| `fontWeight` | `string` | Optional. `'normal'`, `'bold'`, etc. |

**Example Visual with Trend Line:**

```json
{
    "type": "line",
    "datasetId": "salesData",
    "xColumn": "Month",
    "yColumns": ["Revenue"],
    "otherElements": [
        {
            "visualElementType": "trend",
            "color": "#ff0000",
            "lineStyle": "dashed",
            "coefficients": [100, 5.5]
        }
    ]
}
```

## Threshold Configuration

Threshold configuration allows you to color chart elements (lines, areas, bars, markers) based on whether values pass or fail a threshold. This is useful for highlighting values that meet or miss targets.

### ThresholdConfig Object

| Property | Type | Description |
|----------|------|-------------|
| `value` | `number` | **Required**. The threshold value to compare against. |
| `passColor` | `string` | Color for values that pass the threshold (default: `#22c55e` green). |
| `failColor` | `string` | Color for values that fail the threshold (default: `#ef4444` red). |
| `mode` | `string` | How to determine pass/fail: `'above'` (default), `'below'`, or `'equals'`. |
| `showLine` | `boolean` | Whether to show a reference line at the threshold value (default: true). |
| `lineStyle` | `string` | Style of the threshold line: `'solid'`, `'dashed'` (default), or `'dotted'`. |
| `blendWidth` | `number` | Width of the color blend zone as percentage of chart width, 0-50 (default: 5). For line/area charts only. |
| `applyTo` | `string` | Which elements to apply threshold coloring to: `'both'` (default), `'markers'`, or `'lines'`. |

### Supported Visuals

- **Line Chart** (`type: "line"`) - Colors lines with gradient blending at crossings, markers by value
- **Area Chart** (`type: "area"`) - Colors areas and lines with gradient blending, markers by value
- **Clustered Bar Chart** (`type: "clusteredBar"`) - Colors each bar based on its value

### Mode Options

| Mode | Description |
|------|-------------|
| `'above'` | Values >= threshold pass (green), values < threshold fail (red) |
| `'below'` | Values <= threshold pass, values > threshold fail |
| `'equals'` | Only values exactly equal to threshold pass |

### applyTo Options

| Value | Description |
|-------|-------------|
| `'both'` | Apply threshold colors to both lines/areas and markers |
| `'markers'` | Only markers use threshold colors; lines/areas keep original series colors |
| `'lines'` | Only lines/areas use threshold colors; markers keep original series colors |

### Gradient Blending (Line/Area Charts)

For line and area charts, the color transitions smoothly at threshold crossing points. The `blendWidth` property controls how gradual this transition is:
- `0` = Hard edge at the crossing point
- `5` = Subtle blend (default)
- `10-15` = More gradual, visible fade

**Example: Line Chart with Threshold**

```json
{
    "type": "line",
    "datasetId": "performanceData",
    "xColumn": "Week",
    "yColumns": ["Score"],
    "threshold": {
        "value": 80,
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "mode": "above",
        "showLine": true,
        "lineStyle": "dashed",
        "blendWidth": 8,
        "applyTo": "both"
    }
}
```

**Example: Multi-Series with Markers Only**

When you have multiple series and want to preserve distinct line colors while showing pass/fail on markers:

```json
{
    "type": "line",
    "datasetId": "salesData",
    "xColumn": "Quarter",
    "yColumns": ["Electronics", "Clothing", "Home"],
    "threshold": {
        "value": 4000,
        "mode": "above",
        "applyTo": "markers"
    }
}
```

**Example: Clustered Bar Chart with Threshold**

```json
{
    "type": "clusteredBar",
    "datasetId": "salesData",
    "xColumn": "Quarter",
    "yColumns": ["Revenue"],
    "threshold": {
        "value": 5000,
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "mode": "above",
        "showLine": true
    }
}
```

## Modals

Modals allow you to display additional details or visualizations in an overlay without leaving the current page. They function similarly to pages, containing their own layouts and visuals.

### Defining Modals

Modals are defined in the global `modals` array in the root of your configuration.

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier for the modal. |
| `title` | `string` | The title displayed in the modal header. |
| `description` | `string` | Optional description text. |
| `rows` | `Layout[]` | An array of layout rows to display inside the modal. |

**Example Modal Definition:**

```json
"modals": [
    {
        "id": "revenue-details",
        "title": "Revenue Breakdown",
        "description": "Detailed view of revenue by region.",
        "rows": [
            {
                "type": "layout",
                "children": [
                    {
                        "type": "table",
                        "datasetId": "regionalRevenue",
                        "title": "Regional Data"
                    }
                ]
            }
        ]
    }
]
```

### Triggering Modals

There are two ways to trigger a modal:

#### 1. Using `modalId` on any Element

You can add the `modalId` property to any layout or visual element. When the user hovers over that element, an "expand" icon will appear in the top-right corner. Clicking this icon will open the modal with the corresponding ID.

```json
{
    "type": "kpi",
    "title": "Total Revenue",
    "datasetId": "kpiData",
    "valueColumn": "Revenue",
    "modalId": "revenue-details"
}
```

#### 2. Using a Modal Trigger Button

You can also place a dedicated button in your layout by using the `modal` type directly.

| Property | Type | Description |
|----------|------|-------------|
| `type` | `string` | Must be `"modal"`. |
| `id` | `string` | The ID of the global modal to open. |
| `buttonLabel` | `string` | The text to display on the button. |

```json
{
    "type": "modal",
    "id": "revenue-details",
    "buttonLabel": "View Detailed Breakdown"
}
```

## Example Configuration

```json
{
    "pages": [
        {
            "title": "Dashboard",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "kpi",
                            "datasetId": "kpiData",
                            "title": "Total Revenue",
                            "valueColumn": "Revenue",
                            "format": "currency",
                            "border": true,
                            "shadow": true
                        },
                        {
                            "type": "card",
                            "datasetId": "dummy", 
                            "title": "Info",
                            "text": "Revenue is up by 5% this week.",
                            "border": true
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "kpiData": {
            "id": "kpiData",
            "format": "records",
            "columns": ["Revenue"],
            "data": [{ "Revenue": 50000 }]
        },
        "dummy": {
            "id": "dummy",
            "format": "records",
            "columns": [],
            "data": []
        }
    }
}
```
