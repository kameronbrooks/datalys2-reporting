# Line Chart (`type: "line"`)

The line chart plots one or more numeric series against a shared X-axis of categories or dates. Each row of the dataset becomes one X position; each entry in `yColumns` becomes one line. Each point is drawn as a marker with a thin ring in the card color, so overlapping points stay distinct (a chart with more than 40 X positions hides its markers until hovered). Hovering anywhere over the plot shows one tooltip for the nearest X position, headed by the X label and listing every series with its value; a vertical guide line marks the position. A legend below the chart is a compact row of color keys, one per series; hovering a key shows that series' total and percentage share.

The chart is responsive: `width` sets the initial width, but the SVG resizes to fill its container. X-axis labels never overlap: when they do not all fit side by side they are drawn at an angle (up to 30 categories) or thinned to every n-th label, and long labels are shortened with an ellipsis (hover a shortened label for the full text).

Axes look the same on every chart that has them (line, area, bar, histogram, scatter, box plot): solid hairline grid lines, no tick marks, a line along the bottom axis but none along the left one (the grid carries the scale), 11px tick labels, and axis titles in a medium weight. Their colors are theme variables — see [Theming](../theming.md).

## Minimal example

```json
{
    "pages": [
        {
            "title": "Sales",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "line",
                            "id": "revenue-trend",
                            "datasetId": "monthly",
                            "xColumn": "Month",
                            "yColumns": ["Revenue"],
                            "title": "Monthly Revenue"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "monthly": {
            "format": "table",
            "columns": ["Month", "Revenue"],
            "data": [
                ["Jan", 4200],
                ["Feb", 4800],
                ["Mar", 5100],
                ["Apr", 4650]
            ]
        }
    }
}
```

## Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `datasetId` | `string` | required | Key of the dataset in the `datasets` object. |
| `id` | `string` | — | Unique identifier; enables in-document links and persistent view state. |
| `xColumn` | `string \| number` | `0` | Column (name or index) for the X-axis. Values become categorical labels; `Date` values are printed as `YYYY-MM-DD` (UTC), with `hh:mm` added only when two different times fall on the same day. |
| `yColumns` | `string \| string[]` | `[1]` | Column(s) for the Y-axis. A plain string is treated as a single series; each array entry becomes its own line, named after the column. |
| `title` | `string` | — | Heading rendered above the chart. |
| `description` | `string` | — | Description paragraph rendered under the title. |
| `width` | `number` | `600` | Initial chart width in pixels (the chart then tracks its container width). |
| `height` | `number` | `400` | Chart height in pixels. |
| `minY` | `number` | automatic | Fixed minimum for the Y-axis, used exactly as given. Without it the axis starts at `0`, or below zero (rounded to a clean tick) when the data has negative values. |
| `maxY` | `number` | automatic | Fixed maximum for the Y-axis, used exactly as given. Without it the axis ends at the largest value across all series, rounded up to a clean tick. |
| `xAxisLabel` | `string` | — | Axis title centered under the X-axis. |
| `yAxisLabel` | `string` | — | Axis title rotated alongside the Y-axis. |
| `chartMargin` | `object` | `{"top": 20, "right": 20, "bottom": 50, "left": 50}` | Partial override of the plot margins, e.g. `{"left": 80}`. `left` and `bottom` grow automatically to fit the tick labels unless you set them. |
| `colors` | `string \| string[]` | theme series colors | Series colors. Accepts an array of CSS colors, a single color, or a D3 scheme/interpolator name such as `"Category10"`, `"Set2"`, `"viridis"`. A CSS color name such as `"gray"` is one color, not a palette. Unset, the series take the theme's eight series colors in order, repeating after the eighth (see [Theming](../theming.md)); `"Tableau10"` gives the palette that was the default before 0.6.0. |
| `smooth` | `boolean` | `false` | Use monotone cubic interpolation instead of straight segments. |
| `showLegend` | `boolean` | `true` | Show the legend: a wrapping row of color keys under the plot. Hovering a key shows the series' total value and % share. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |
| `showLabels` | `boolean` | `false` | Print each point's value above its marker, in the secondary text color. |
| `threshold` | `ThresholdConfig` | — | Pass/fail coloring of lines and markers. See [Thresholds](../thresholds.md). |
| `otherElements` | `array` | — | Annotations: trend lines, reference axes, markers, labels. See [Visual Elements](../visual-elements.md). |
| `filter` | `FilterExpression` | — | Per-visual filter over the dataset. See [Filtering & Aggregation](../filtering-and-aggregation.md). |
| `aggregate` | `AggregateSpec` | — | Per-visual group/aggregate (applied after `filter`). |

Common styling properties (`padding` default: the theme's card padding, 16px; `margin` default `0`; `border`; `shadow`; `flex` default `1`; `modalId`) also apply — see [Pages & Layouts](../pages-and-layouts.md).

## Examples

**Single series**

The simplest chart: one X column, one Y column. `yColumns` may be a plain string instead of an array.

```json
{
    "type": "line",
    "datasetId": "monthly",
    "xColumn": "Month",
    "yColumns": "Revenue",
    "title": "Revenue",
    "yAxisLabel": "USD"
}
```

**Multi-series with legend**

Each entry in `yColumns` becomes its own line, colored from the palette in order. The legend keys every series by color, with `legendTitle` shown before the keys; hover a key for the series' total and share.

```json
{
    "type": "line",
    "datasetId": "regionSales",
    "xColumn": "Quarter",
    "yColumns": ["North", "South", "West"],
    "title": "Sales by Region",
    "showLegend": true,
    "legendTitle": "Regions",
    "xAxisLabel": "Quarter",
    "yAxisLabel": "Units Sold"
}
```

with a dataset such as:

```json
{
    "regionSales": {
        "format": "table",
        "columns": ["Quarter", "North", "South", "West"],
        "data": [
            ["Q1", 120, 95, 140],
            ["Q2", 135, 110, 150],
            ["Q3", 128, 105, 165],
            ["Q4", 160, 130, 180]
        ]
    }
}
```

**Smooth curve with value labels**

`smooth` switches to monotone cubic interpolation (curves never overshoot the data), and `showLabels` prints each value above its point.

```json
{
    "type": "line",
    "datasetId": "monthly",
    "xColumn": "Month",
    "yColumns": ["Revenue"],
    "title": "Revenue (smoothed)",
    "smooth": true,
    "showLabels": true
}
```

**Fixed Y domain with custom colors**

Pin the Y-axis so the chart does not rescale between report runs, and assign explicit series colors. `colors` also accepts a D3 scheme name like `"Dark2"`.

```json
{
    "type": "line",
    "datasetId": "regionSales",
    "xColumn": "Quarter",
    "yColumns": ["North", "South"],
    "minY": 0,
    "maxY": 200,
    "colors": ["#2563eb", "#f59e0b"],
    "title": "North vs South"
}
```

**Date-axis time series**

Declare the X column as `"date"` (or `"datetime"`) in `dtypes` so ISO strings are parsed into real dates. The chart prints them as `YYYY-MM-DD` using UTC, which avoids off-by-one-day shifts across timezones.

```json
{
    "pages": [
        {
            "title": "Daily Traffic",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "line",
                            "datasetId": "traffic",
                            "xColumn": "Date",
                            "yColumns": ["Visitors"],
                            "title": "Daily Visitors",
                            "smooth": true
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "traffic": {
            "format": "table",
            "columns": ["Date", "Visitors"],
            "dtypes": ["date", "number"],
            "data": [
                ["2026-06-01", 1250],
                ["2026-06-02", 1310],
                ["2026-06-03", 1180],
                ["2026-06-04", 1420],
                ["2026-06-05", 1390]
            ]
        }
    }
}
```

**Threshold coloring**

Color the line green where values meet the target and red where they miss it, with a gradient blend at each crossing and a dashed reference line at the threshold value. Full option reference: [Thresholds](../thresholds.md).

```json
{
    "type": "line",
    "datasetId": "monthly",
    "xColumn": "Month",
    "yColumns": ["Revenue"],
    "title": "Revenue vs Target",
    "threshold": {
        "value": 5000,
        "mode": "above",
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "showLine": true,
        "blendWidth": 8
    }
}
```

**Trend-line annotation**

`otherElements` overlays annotations on the plot. A `trend` element draws a polynomial from `coefficients` (`[intercept, slope, ...]`); because the line chart's X axis is categorical, `x` is the 0-based category index — this example starts at 4100 on the first month and rises 180 per month. See [Visual Elements](../visual-elements.md) for markers, axis lines, and labels.

```json
{
    "type": "line",
    "datasetId": "monthly",
    "xColumn": "Month",
    "yColumns": ["Revenue"],
    "title": "Revenue with Trend",
    "otherElements": [
        {
            "visualElementType": "trend",
            "color": "#ef4444",
            "lineStyle": "dashed",
            "coefficients": [4100, 180]
        }
    ]
}
```

## Tips & gotchas

- **Misspelled column names are reported in the console.** An unknown name in `yColumns` logs one `[datalys2]` warning and that series is skipped; it is never replaced by another column. If no usable Y column remains, the chart shows "No data available.". An unknown `xColumn` also logs a warning, and the first column is used for the X labels.
- **The automatic Y-axis always includes 0.** It extends below zero when the data has negative values (a line marks zero), and both ends are rounded outward to a clean tick. Axes that reach 10,000 use compact tick text (`10K`, `1.5M`).
- **`minY`/`maxY` are exact and clip.** The axis uses the values exactly as given; lines that leave that range are cut off at the plot edge and points outside it get no marker. Use them to stabilize the axis, not to filter data.
- **Empty or missing datasets** render the chart frame with a "No data available." message rather than failing.
- **The X-axis is categorical**, not a continuous time scale: points are spaced evenly in row order regardless of gaps between dates. Sort your rows by date yourself; the chart draws them in dataset order.
- **Every row gets its own X position**, even when two rows have the same X label.
- **Missing values leave a gap.** A `null`, blank, or non-numeric Y value is treated as missing — never as 0 — so the line breaks there and resumes at the next value. A value with missing neighbours on both sides shows as a single marker (a small dot when the chart is hiding its markers).
- **Legend percentages** (shown when a legend key is hovered) are each series' total as a share of the grand total across all series — meaningful for additive series, less so for e.g. two unrelated metrics.
- **Dense X-axes** angle or drop tick labels, but every point keeps its tooltip.
- **Long series hide their markers.** With more than 40 X positions (rows) the markers would bury the line, so they are drawn only for the position under the pointer. `showLabels` values are still printed for every point. The exception is a threshold with `applyTo: "markers"`: the markers then carry the pass/fail colors and stay visible.

## Related

- [Area chart](area-chart.md) — the same chart with a filled region below each line
- [Bar charts](bar-charts.md), [Scatter plot](scatter-plot.md)
- [Thresholds](../thresholds.md) — full `threshold` reference
- [Visual Elements](../visual-elements.md) — `otherElements` reference
- [Filtering & Aggregation](../filtering-and-aggregation.md)
- Live examples: [test.html](../../test.html), [test-all-visuals.html](../../test-all-visuals.html)
