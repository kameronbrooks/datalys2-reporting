# Bar Charts (`type: "stackedBar"` and `type: "clusteredBar"`)

Datalys2 has two vertical bar chart visuals that share almost the same configuration:

- **Stacked bar** (`type: "stackedBar"`): for each X category, the series are stacked on top of each other into one bar. Use it when the series are **parts of a whole** and you care about the total — e.g. revenue composed of product lines over time.
- **Clustered bar** (`type: "clusteredBar"`): for each X category, the series are drawn side by side as a group of bars. Use it when you want to **compare series against each other** at each category — e.g. this year vs last year per region. Only the clustered bar supports `threshold` pass/fail coloring.

With a single Y column both types render the same plain bar chart (only the placement of `showLabels` values differs), so pick either; prefer `clusteredBar` if you may want a threshold.

Both charts are responsive (`width` is the initial width), show a hover tooltip per bar/segment (headed by the X label, with the series name and its value; a stacked segment's tooltip adds the category total), and render a legend under the plot: a compact row of color keys, one per series. Hovering a key shows that series' total and percentage share.

**How bars are drawn.** The data end of a bar is rounded (4px) and the end on the baseline is square; in a stack only the outermost segment is rounded. Neighbouring bars in a cluster and neighbouring segments in a stack are separated by a 2px gap (dropped where bars or segments are only a few pixels across). A bar is never wider than 64px: with few categories the bar (or cluster) is centered in its category instead of stretching across it. You do not have to aim at a thin bar to hover it — in a clustered chart each bar's hover area is its share of the category at the full height of the plot, and in a stacked chart a segment's hover area is its own height across the whole category. The hovered bar brightens slightly.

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
                            "type": "clusteredBar",
                            "id": "units-by-quarter",
                            "datasetId": "quarterly",
                            "xColumn": "Quarter",
                            "yColumns": ["Units"],
                            "title": "Units Sold"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "quarterly": {
            "format": "table",
            "columns": ["Quarter", "Units"],
            "data": [
                ["Q1", 320],
                ["Q2", 410],
                ["Q3", 380],
                ["Q4", 450]
            ]
        }
    }
}
```

## Shared properties

These apply to both `stackedBar` and `clusteredBar`:

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `datasetId` | `string` | required | Key of the dataset in the `datasets` object. |
| `id` | `string` | — | Unique identifier; enables in-document links and persistent view state. |
| `xColumn` | `string \| number` | `0` | Column (name or index) for the X-axis categories. `Date` values print as `YYYY-MM-DD` (UTC), with `hh:mm` added only when two different times fall on the same day. |
| `yColumns` | `string \| string[]` | `[1]` | Column(s) for the bar values. Each entry is one series (one stack layer / one bar per cluster). A plain string is allowed for a single series. |
| `title` | `string` | — | Heading rendered above the chart. |
| `description` | `string` | — | Description paragraph rendered under the title. |
| `width` | `number` | `600` | Initial chart width in pixels (chart tracks its container width). |
| `height` | `number` | `400` | Chart height in pixels. |
| `minY` | `number` | automatic | Fixed minimum for the Y-axis, used exactly as given. Without it the axis starts at `0`, or below zero (rounded to a clean tick) when the data has negative values. |
| `maxY` | `number` | automatic | Fixed maximum for the Y-axis, used exactly as given. Without it the axis ends at the largest **stack total** (`stackedBar`) or the largest single value (`clusteredBar`), rounded up to a clean tick. |
| `xAxisLabel` | `string` | — | Axis title centered under the X-axis. |
| `yAxisLabel` | `string` | — | Axis title rotated alongside the Y-axis. |
| `chartMargin` | `object` | `{"top": 20, "right": 20, "bottom": 50, "left": 50}` | Partial override of the plot margins. `left` and `bottom` grow automatically to fit the tick labels unless you set them. |
| `colors` | `string \| string[]` | theme series colors | Series colors: array of CSS colors, single color, or a D3 scheme/interpolator name (`"Category10"`, `"Set2"`, `"viridis"`, ...). Unset, the series take the theme's eight series colors in order, repeating after the eighth (see [Theming](../theming.md)); `"Tableau10"` gives the palette that was the default before 0.6.0. |
| `showLegend` | `boolean` | `true` | Show the legend: a wrapping row of color keys under the plot. Hovering a key shows the series' total and % share. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |
| `showLabels` | `boolean` | `false` | Print each value on its bar. `clusteredBar`: just past the end of the bar (above a positive bar, below a negative one) in the secondary text color; a label too wide for its bar's slot is left out. `stackedBar`: inside the segment, in white with a dark edge so it reads on any series color; left out on segments 15px tall or shorter and on bars narrower than the text. |
| `otherElements` | `array` | — | Annotations: trend lines, reference axes, markers, labels. See [Visual Elements](../visual-elements.md). |
| `filter` | `FilterExpression` | — | Per-visual filter over the dataset. See [Filtering & Aggregation](../filtering-and-aggregation.md). |
| `aggregate` | `AggregateSpec` | — | Per-visual group/aggregate (applied after `filter`). |

Common styling properties (`padding` default: the theme's card padding, 16px; `margin` default `0`; `border`; `shadow`; `flex` default `1`; `modalId`) also apply — see [Pages & Layouts](../pages-and-layouts.md).

### Clustered bar only

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `threshold` | `ThresholdConfig` | — | Pass/fail coloring: every bar is colored `passColor` or `failColor` by its own value, and an optional reference line is drawn at the threshold. `blendWidth` and `applyTo` have no effect on bars. See [Thresholds](../thresholds.md). |

`stackedBar` does **not** support `threshold`.

## Stacked bar (`type: "stackedBar"`)

Series are stacked in `yColumns` order — the first column is the layer nearest zero. Positive values stack upward from zero and negative values stack downward, so a bar with mixed signs has segments on both sides of the zero line. The Y-axis sizes to the tallest (and deepest) total by default.

**Composition over time**

```json
{
    "type": "stackedBar",
    "datasetId": "revenueMix",
    "xColumn": "Month",
    "yColumns": ["Hardware", "Software", "Services"],
    "title": "Revenue Mix",
    "xAxisLabel": "Month",
    "yAxisLabel": "Revenue (kUSD)",
    "legendTitle": "Product Line"
}
```

with a dataset such as:

```json
{
    "revenueMix": {
        "format": "table",
        "columns": ["Month", "Hardware", "Software", "Services"],
        "data": [
            ["Jan", 120, 80, 40],
            ["Feb", 110, 95, 45],
            ["Mar", 130, 100, 55],
            ["Apr", 125, 115, 60]
        ]
    }
}
```

**Labeled stacked bars with custom colors**

`showLabels` prints each segment's value inside the segment, in white with a dark edge; segments 15px tall or shorter (and bars narrower than the text) skip their label to avoid clutter.

```json
{
    "type": "stackedBar",
    "datasetId": "revenueMix",
    "xColumn": "Month",
    "yColumns": ["Hardware", "Software", "Services"],
    "title": "Revenue Mix (labeled)",
    "showLabels": true,
    "colors": ["#1d4ed8", "#60a5fa", "#bfdbfe"]
}
```

## Clustered bar (`type: "clusteredBar"`)

Each category gets a group of side-by-side bars, one per Y column.

**Side-by-side comparison**

```json
{
    "type": "clusteredBar",
    "datasetId": "yearOverYear",
    "xColumn": "Region",
    "yColumns": ["Sales2025", "Sales2026"],
    "title": "Sales by Region, Year over Year",
    "legendTitle": "Year",
    "colors": ["#94a3b8", "#0ea5e9"]
}
```

with a dataset such as:

```json
{
    "yearOverYear": {
        "format": "records",
        "columns": ["Region", "Sales2025", "Sales2026"],
        "data": [
            { "Region": "North", "Sales2025": 410, "Sales2026": 480 },
            { "Region": "South", "Sales2025": 380, "Sales2026": 350 },
            { "Region": "West", "Sales2025": 290, "Sales2026": 400 }
        ]
    }
}
```

**Single-series bar chart**

One Y column gives a plain bar chart. `showLegend: false` drops the (single-key) legend, and `showLabels` prints each value above its bar.

```json
{
    "type": "clusteredBar",
    "datasetId": "quarterly",
    "xColumn": "Quarter",
    "yColumns": "Units",
    "title": "Units Sold",
    "showLegend": false,
    "showLabels": true
}
```

**Aggregate-fed bars**

The visual-level `aggregate` prop groups and sums raw rows client-side, without changing the dataset for other visuals. Aggregate output columns are named by `as` (default `"<fn>_<column>"`), and you reference those names in `yColumns`.

```json
{
    "type": "clusteredBar",
    "datasetId": "orders",
    "aggregate": {
        "groupBy": ["Region"],
        "aggregates": [
            { "column": "Amount", "fn": "sum", "as": "TotalAmount" }
        ]
    },
    "xColumn": "Region",
    "yColumns": ["TotalAmount"],
    "title": "Total Order Amount by Region",
    "showLegend": false
}
```

with a raw dataset such as:

```json
{
    "orders": {
        "format": "records",
        "columns": ["Region", "Amount"],
        "data": [
            { "Region": "North", "Amount": 120 },
            { "Region": "North", "Amount": 90 },
            { "Region": "South", "Amount": 200 },
            { "Region": "West", "Amount": 75 },
            { "Region": "West", "Amount": 130 }
        ]
    }
}
```

The same spec can instead live on a derived dataset (`"source": "orders"` plus `aggregate`) if several visuals need the grouped data — see [Filtering & Aggregation](../filtering-and-aggregation.md).

**Threshold pass/fail bars**

With a `threshold`, every bar is colored green or red by its own value and a dashed reference line marks the target. `mode: "above"` passes values `>=` the threshold.

```json
{
    "type": "clusteredBar",
    "datasetId": "quarterly",
    "xColumn": "Quarter",
    "yColumns": ["Units"],
    "title": "Units vs Target (400)",
    "showLegend": false,
    "threshold": {
        "value": 400,
        "mode": "above",
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "showLine": true,
        "lineStyle": "dashed"
    }
}
```

## Tips & gotchas

- **`threshold` overrides `colors` on every bar** of a clustered chart — once a threshold is set, all bars use pass/fail colors and the `applyTo` option is ignored (there are no lines or markers to scope it to). The legend swatch for each series shows the pass and the fail color.
- **The Y-axis makes room for the threshold.** When the threshold line is shown, the automatic Y range includes the threshold value.
- **Stacked bars have no threshold support**; putting `threshold` on a `stackedBar` does nothing.
- **Stack order = `yColumns` order**, first column nearest zero.
- **Negative values are drawn below zero.** Negative bars grow downward from the zero line; in `stackedBar`, positive and negative segments stack on their own side of zero. The automatic Y-axis extends below zero to fit them and is rounded outward to a clean tick.
- **Missing values draw no bar.** A `null`, blank, or non-numeric value is treated as missing, never as 0: no bar (or stack segment) is drawn for it.
- **`showLabels` leaves out labels that do not fit.** In a stacked chart, segments 15px tall or shorter, or narrower than their text, get no label. In a clustered chart the label sits outside the bar, so short bars keep theirs; it is dropped only when the text is wider than the bar's slot (with a single series, wider than the category). With many small values or narrow bars you may see only some labels; that is by design.
- **Bars stop growing at 64px wide.** A chart with two or three categories shows slim, centered bars with space around them rather than slabs; there is no property to change the cap.
- **Misspelled column names are reported in the console.** An unknown name in `yColumns` logs one `[datalys2]` warning and that series is skipped; it is never replaced by another column. If no usable Y column remains, the chart shows "No data available.". An unknown `xColumn` also logs a warning, and the first column is used for the X labels.
- **Many categories**: X-axis labels that do not fit are drawn at an angle (up to 30 categories) or thinned, and long labels are shortened with an ellipsis (hover for the full text). Every bar is still drawn, and rows with the same X label each get their own position. Clusters get narrow quickly with several series, so prefer `stackedBar` or fewer series for long time ranges.
- **Large values use compact ticks.** Y-axes that reach 10,000 print ticks as `10K`, `1.5M`, and so on; the left margin grows to fit the tick text unless `chartMargin.left` is set.
- **Empty or missing datasets** render "No data available." instead of failing.
- **`minY`/`maxY` are exact and clip** — bars that go past them are cut off at the plot edge; use them to stabilize the axis.

## Related

- [Line chart](line-chart.md), [Area chart](area-chart.md) — trends over continuous ranges
- [Pie chart](pie-chart.md) — composition at a single point in time
- [Histogram](histogram.md) — distribution of a single numeric column
- [Thresholds](../thresholds.md) — full `threshold` reference (clusteredBar)
- [Filtering & Aggregation](../filtering-and-aggregation.md) — `filter`, `aggregate`, derived datasets
- [Visual Elements](../visual-elements.md) — `otherElements` reference
- Live examples: [test.html](../../test.html), [test-all-visuals.html](../../test-all-visuals.html)
