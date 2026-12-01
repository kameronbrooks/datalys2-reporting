# Area Chart (`type: "area"`)

The area chart is a line chart with the region between each line and the X-axis filled in. It supports every line-chart property (multi-series, smoothing, labels, thresholds, annotations) plus three of its own: `fillOpacity`, `showLine`, and `showMarkers`.

**Multi-series areas are not stacked.** Each series is drawn independently between the zero line and its own values, so series overlap and show through each other via the translucent fill (`fillOpacity` defaults to `0.3`). If you want parts to sum to a whole, use a [stacked bar chart](bar-charts.md) instead.

Like the line chart, the area chart is responsive (`width` is only the initial width), shows one hover tooltip for the nearest X position listing every series, and renders a legend of color keys under the plot; hovering a key shows the series' total and percentage share.

## Minimal example

```json
{
    "pages": [
        {
            "title": "Traffic",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "area",
                            "id": "visitors-area",
                            "datasetId": "daily",
                            "xColumn": "Day",
                            "yColumns": ["Visitors"],
                            "title": "Daily Visitors"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "daily": {
            "format": "table",
            "columns": ["Day", "Visitors"],
            "data": [
                ["Mon", 320],
                ["Tue", 410],
                ["Wed", 380],
                ["Thu", 450],
                ["Fri", 390]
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
| `xColumn` | `string \| number` | `0` | Column (name or index) for the X-axis. `Date` values are printed as `YYYY-MM-DD` (UTC), with `hh:mm` added only when two different times fall on the same day. |
| `yColumns` | `string \| string[]` | `[1]` | Column(s) for the Y-axis; each entry becomes one area series. |
| `fillOpacity` | `number` | `0.3` | Opacity of the area fill, clamped to 0–1. `0` hides the fill entirely (line-only chart). |
| `showLine` | `boolean` | `true` | Draw the 2px line stroke on top of the fill. |
| `showMarkers` | `boolean` | `true` | Draw the point markers (each has a thin ring in the card color). With `false`, a point's marker appears only while it is hovered; the tooltip still works. A chart with more than 40 X positions (rows) hides its markers until hovered even when this is `true`. |
| `title` | `string` | — | Heading rendered above the chart. |
| `description` | `string` | — | Description paragraph rendered under the title. |
| `width` | `number` | `600` | Initial chart width in pixels (chart tracks its container width). |
| `height` | `number` | `400` | Chart height in pixels. |
| `minY` | `number` | automatic | Fixed minimum for the Y-axis, used exactly as given. Without it the axis starts at `0`, or below zero (rounded to a clean tick) when the data has negative values. |
| `maxY` | `number` | automatic | Fixed maximum for the Y-axis, used exactly as given. Without it the axis ends at the largest value, rounded up to a clean tick. |
| `xAxisLabel` | `string` | — | Axis title centered under the X-axis. |
| `yAxisLabel` | `string` | — | Axis title rotated alongside the Y-axis. |
| `chartMargin` | `object` | `{"top": 20, "right": 20, "bottom": 50, "left": 50}` | Partial override of the plot margins. `left` and `bottom` grow automatically to fit the tick labels unless you set them. |
| `colors` | `string \| string[]` | theme series colors | Series colors: array of CSS colors, single color, or a D3 scheme/interpolator name (`"Set2"`, `"viridis"`, ...). Unset, the series take the theme's eight series colors in order, repeating after the eighth (see [Theming](../theming.md)); `"Tableau10"` gives the palette that was the default before 0.6.0. |
| `smooth` | `boolean` | `false` | Monotone cubic interpolation for both the line and the fill edge. |
| `showLegend` | `boolean` | `true` | Show the legend: a wrapping row of color keys under the plot. Hovering a key shows the series' total value and % share. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |
| `showLabels` | `boolean` | `false` | Print each point's value above the point, in the secondary text color. Works with or without `showMarkers`. |
| `threshold` | `ThresholdConfig` | — | Pass/fail coloring of fill, line, and markers. See [Thresholds](../thresholds.md). |
| `otherElements` | `array` | — | Annotations: trend lines, reference axes, markers, labels. See [Visual Elements](../visual-elements.md). |
| `filter` | `FilterExpression` | — | Per-visual filter over the dataset. See [Filtering & Aggregation](../filtering-and-aggregation.md). |
| `aggregate` | `AggregateSpec` | — | Per-visual group/aggregate (applied after `filter`). |

Common styling properties (`padding` default: the theme's card padding, 16px; `margin` default `0`; `border`; `shadow`; `flex` default `1`; `modalId`) also apply — see [Pages & Layouts](../pages-and-layouts.md).

## Examples

**Basic single series, smoothed**

```json
{
    "type": "area",
    "datasetId": "daily",
    "xColumn": "Day",
    "yColumns": ["Visitors"],
    "title": "Visitors",
    "smooth": true,
    "yAxisLabel": "Visitors"
}
```

**Multi-series overlapping areas**

Both series are drawn from the baseline, so the translucent fills overlap. Keep `fillOpacity` low so the smaller series stays visible.

```json
{
    "type": "area",
    "datasetId": "channels",
    "xColumn": "Week",
    "yColumns": ["Organic", "Paid"],
    "title": "Traffic by Channel",
    "fillOpacity": 0.25,
    "legendTitle": "Channels"
}
```

with a dataset such as:

```json
{
    "channels": {
        "format": "table",
        "columns": ["Week", "Organic", "Paid"],
        "data": [
            ["W1", 900, 400],
            ["W2", 1050, 520],
            ["W3", 980, 610],
            ["W4", 1200, 580]
        ]
    }
}
```

**Styled fills with custom colors**

Heavier fill, custom palette, and a fixed Y domain for a bold "mountain" look.

```json
{
    "type": "area",
    "datasetId": "channels",
    "xColumn": "Week",
    "yColumns": ["Organic", "Paid"],
    "title": "Traffic (styled)",
    "smooth": true,
    "fillOpacity": 0.55,
    "colors": ["#0ea5e9", "#f97316"],
    "minY": 0,
    "maxY": 1500
}
```

**Threshold with `applyTo`**

`applyTo: "markers"` keeps the series color on the fill and line but recolors each marker green/red by pass/fail. Use `"lines"` for the opposite, or `"both"` (the default) for everything. Full reference: [Thresholds](../thresholds.md).

```json
{
    "type": "area",
    "datasetId": "daily",
    "xColumn": "Day",
    "yColumns": ["Visitors"],
    "title": "Visitors vs Target",
    "minY": 0,
    "maxY": 500,
    "threshold": {
        "value": 400,
        "mode": "above",
        "applyTo": "markers",
        "showLine": true,
        "lineStyle": "dotted"
    }
}
```

**Markers off**

Hide the point circles for a clean filled silhouette. The hover tooltip still works: the hovered point's marker appears while the pointer is over the plot.

```json
{
    "type": "area",
    "datasetId": "daily",
    "xColumn": "Day",
    "yColumns": ["Visitors"],
    "title": "Visitors (clean)",
    "smooth": true,
    "showMarkers": false,
    "fillOpacity": 0.4
}
```

**Fill only, no line**

Turn off the stroke for a soft band; or set `fillOpacity: 0` with `showLine: true` to get a plain line chart with the area chart's marker toggles.

```json
{
    "type": "area",
    "datasetId": "daily",
    "xColumn": "Day",
    "yColumns": ["Visitors"],
    "title": "Visitors (band)",
    "showLine": false,
    "fillOpacity": 0.5,
    "showMarkers": false
}
```

## Tips & gotchas

- **Tooltips and `showLabels` do not need markers.** With `showMarkers: false` the tooltip still appears for the nearest X position, and `showLabels: true` still prints the values.
- **Long series hide their markers.** With more than 40 X positions (rows) the markers are drawn only for the position under the pointer, whatever `showMarkers` says, so they do not bury the line.
- **Series are not stacked.** With multiple `yColumns`, later series can visually hide earlier ones if `fillOpacity` is high. Order `yColumns` largest-first or keep opacity low.
- **The fill runs to zero.** Positive values fill down to the zero line and negative values fill up to it. If `minY`/`maxY` leave zero outside the axis, the fill runs to the nearest end of the axis instead — raising `minY` visually truncates the fill, which can exaggerate differences.
- **Misspelled column names are reported in the console.** An unknown name in `yColumns` logs one `[datalys2]` warning and that series is skipped; it is never replaced by another column. If no usable Y column remains, the chart shows "No data available.". An unknown `xColumn` also logs a warning, and the first column is used for the X labels.
- **Negative values are shown.** The automatic Y-axis always includes 0, extends below zero for negative values, and is rounded outward to a clean tick. Explicit `minY`/`maxY` are used exactly, and anything outside them is cut off at the plot edge.
- **Missing values leave a gap.** A `null`, blank, or non-numeric Y value is treated as missing — never as 0 — so the line and fill break there and resume at the next value.
- **Every row gets its own X position**, even when two rows have the same X label. Labels that do not fit are drawn at an angle or thinned, and long ones are shortened with an ellipsis.
- **Empty or missing datasets** render "No data available." instead of failing.
- **Date X values**: declare the column dtype as `"date"`/`"datetime"` so ISO strings and epoch values are parsed; they print as `YYYY-MM-DD` in UTC. The axis is categorical and evenly spaced regardless of gaps between dates.
- With a threshold and `applyTo: "both"` or `"lines"`, the pass/fail gradient is applied to **both the fill and the stroke**; the series color from `colors` is only visible on markers when `applyTo` is `"lines"`.

## Related

- [Line chart](line-chart.md) — same chart without the fill
- [Bar charts](bar-charts.md) — use `stackedBar` when parts should sum to a whole
- [Thresholds](../thresholds.md) — full `threshold` reference
- [Visual Elements](../visual-elements.md) — `otherElements` reference
- Live examples: [test-area-chart-threshold.html](../../test-area-chart-threshold.html), [test-all-visuals.html](../../test-all-visuals.html)
