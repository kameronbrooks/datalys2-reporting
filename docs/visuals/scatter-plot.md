# Scatter Plot (`type: "scatter"`)

The scatter plot draws one point per row of the dataset, plotting one numeric column against another. You can color points by a third column, overlay a linear regression trendline, and display correlation statistics (r, r², and the regression equation). Each point has a thin ring in the card color, so overlapping points can be told apart. Points grow slightly when hovered and show a tooltip that lists the X and Y values under their column names (headed by the category when `categoryColumn` is set).

Rows where either the X or Y value is missing or not numeric are skipped. Both axes are linear numeric scales. Without explicit bounds, each axis covers the data and its ends are rounded outward to a clean tick; any `minX`/`maxX`/`minY`/`maxY` you supply is used exactly as given, with no padding added.

## Minimal example

A complete `report-data` document with one scatter plot:

```json
{
    "pages": [
        {
            "title": "Study Results",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "scatter",
                            "id": "hoursVsScore",
                            "datasetId": "examData",
                            "xColumn": "HoursStudied",
                            "yColumn": "Score",
                            "title": "Hours Studied vs. Exam Score",
                            "xAxisLabel": "Hours Studied",
                            "yAxisLabel": "Exam Score"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "examData": {
            "format": "records",
            "columns": ["HoursStudied", "Score"],
            "dtypes": ["number", "number"],
            "data": [
                { "HoursStudied": 2, "Score": 55 },
                { "HoursStudied": 4, "Score": 62 },
                { "HoursStudied": 5, "Score": 71 },
                { "HoursStudied": 7, "Score": 80 },
                { "HoursStudied": 9, "Score": 88 }
            ]
        }
    }
}
```

## Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `datasetId` | `string` | — | **Required.** Key of the dataset in `datasets`. |
| `xColumn` | `string \| number` | `0` | Column (name or index) for X values. Must be numeric. |
| `yColumn` | `string \| number` | `1` | Column (name or index) for Y values. Must be numeric. |
| `categoryColumn` | `string \| number` | — | Optional column used to color points by category. Date values are printed as dates. |
| `title` | `string` | — | Title above the chart, left-aligned. |
| `description` | `string` | — | Description text below the title. |
| `width` | `number` | `600` | Initial chart width in pixels. The chart then resizes responsively to its container. |
| `height` | `number` | `400` | Chart height in pixels. |
| `minX` | `number` | automatic | Lower bound of the X domain, used exactly as given. Without it: the smallest X value, rounded down to a clean tick. |
| `maxX` | `number` | automatic | Upper bound of the X domain, used exactly as given. Without it: the largest X value, rounded up to a clean tick. |
| `minY` | `number` | automatic | Lower bound of the Y domain (same rules as `minX`). |
| `maxY` | `number` | automatic | Upper bound of the Y domain (same rules as `maxX`). |
| `xAxisLabel` | `string` | — | Axis title under the X axis. |
| `yAxisLabel` | `string` | — | Axis title beside the Y axis (rotated). |
| `chartMargin` | `object` | `{ "top": 20, "right": 20, "bottom": 50, "left": 50 }` | Partial override of the inner chart margins, e.g. `{ "left": 70 }`. |
| `colors` | `string \| string[]` | theme series colors | Category palette: a single color, an array of colors, or a D3 scheme/interpolator name (e.g. `"Category10"`, `"Viridis"`). Unset, the categories take the theme's eight series colors in order, repeating after the eighth (see [Theming](../theming.md)); `"Tableau10"` gives the palette that was the default before 0.6.0. |
| `showLegend` | `boolean` | `true` | Show the category legend: a wrapping row of color keys under the plot. The legend only appears when `categoryColumn` is set and at least one category exists. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |
| `pointSize` | `number` | `5` | Radius of each point in pixels (grows by 3px on hover). The point's 2px ring in the card color is drawn half over its edge, so the visible dot is about 1px smaller than this. |
| `showTrendline` | `boolean` | `false` | Draw a linear regression trendline (dashed, in the theme's error color — red) across the X domain, cut off where it leaves the plot. |
| `showCorrelation` | `boolean` | `false` | Show a stats box (top-right) with Pearson r, r², and the regression equation `y = mx + b`. |
| `otherElements` | `object[]` | — | Annotation layer (trend, reference lines, markers, labels). See [Visual Elements](../visual-elements.md). |
| `filter` | `object` | — | Per-visual filter over the dataset. See [Filtering & Aggregation](../filtering-and-aggregation.md). |
| `aggregate` | `object` | — | Per-visual group/aggregate, applied after `filter`. |
| `padding`, `margin`, `border`, `shadow`, `flex` | — | — | Common container styling. See [Pages & Layouts](../pages-and-layouts.md). |

## Examples

**Basic scatter**

Two numeric columns, referenced by name. Axis labels make the chart self-explanatory:

```json
{
    "type": "scatter",
    "datasetId": "adSpend",
    "xColumn": "Spend",
    "yColumn": "Conversions",
    "title": "Ad Spend vs. Conversions",
    "xAxisLabel": "Spend (USD)",
    "yAxisLabel": "Conversions"
}
```

**Categorized scatter with a custom palette**

Points are colored by `Region`; the legend appears automatically because `categoryColumn` is set. `colors` accepts an array or a D3 scheme name:

```json
{
    "type": "scatter",
    "datasetId": "storeMetrics",
    "xColumn": "FootTraffic",
    "yColumn": "Revenue",
    "categoryColumn": "Region",
    "colors": ["#4c9aff", "#f97316", "#22c55e"],
    "legendTitle": "Region",
    "title": "Foot Traffic vs. Revenue by Region",
    "xAxisLabel": "Daily Foot Traffic",
    "yAxisLabel": "Revenue (USD)"
}
```

**Trendline with correlation statistics**

`showTrendline` overlays a red dashed linear regression line; `showCorrelation` adds a box with r, r², and the fitted equation:

```json
{
    "type": "scatter",
    "datasetId": "examData",
    "xColumn": "HoursStudied",
    "yColumn": "Score",
    "showTrendline": true,
    "showCorrelation": true,
    "pointSize": 6,
    "title": "Study Time Correlation",
    "xAxisLabel": "Hours Studied",
    "yAxisLabel": "Exam Score"
}
```

**Filtered scatter**

The per-visual `filter` restricts this chart's view of the shared dataset without affecting other visuals that use the same `datasetId`:

```json
{
    "type": "scatter",
    "datasetId": "storeMetrics",
    "xColumn": "FootTraffic",
    "yColumn": "Revenue",
    "filter": { "column": "Region", "op": "eq", "value": "West" },
    "title": "West Region Only",
    "xAxisLabel": "Daily Foot Traffic",
    "yAxisLabel": "Revenue (USD)"
}
```

**Fixed axis domains and a target line annotation**

Pin the domains with `minX`/`maxX`/`minY`/`maxY` so multiple charts are comparable, and add a horizontal reference line at a revenue target via `otherElements`:

```json
{
    "type": "scatter",
    "datasetId": "storeMetrics",
    "xColumn": "FootTraffic",
    "yColumn": "Revenue",
    "minX": 0,
    "maxX": 1000,
    "minY": 0,
    "maxY": 50000,
    "otherElements": [
        {
            "visualElementType": "xAxis",
            "value": 30000,
            "color": "#ef4444",
            "lineStyle": "dashed",
            "label": "Revenue target"
        }
    ],
    "title": "Revenue vs. Target"
}
```

## Tips & gotchas

- Rows with a missing (`null`, blank) or non-numeric X or Y value are skipped before plotting; they also do not affect the axis domains or the regression.
- A misspelled `xColumn` or `yColumn` is reported once in the console and the chart shows "No data available."; another column is never used in its place. A misspelled `categoryColumn` is reported too, and the points are drawn without categories.
- The trendline and correlation stats are always computed over **all** plotted points, ignoring `categoryColumn`. To fit per category, use separate filtered scatter plots.
- The trendline styling is fixed (dashed, 2px, in the theme's error red `--dl2-error`, so it follows light and dark mode). For a styled or polynomial fit line, use a `trend` element in `otherElements` instead — on the scatter plot its coefficients are in real X-axis units.
- The trendline and the regression equation need at least two distinct X values; with fewer (one point, or every point at the same X) neither is shown. If all X values are identical (or all Y values), r is reported as 0.
- `showLegend: true` has no effect unless `categoryColumn` is set.
- When `categoryColumn` is omitted, every point gets the first palette color (internally the category is `"Default"`).
- Automatic axis ends are rounded outward to a clean tick; the axes do not have to start at 0. Explicit `minX`/`maxX`/`minY`/`maxY` are used exactly. Points outside explicit bounds are hidden, but they still count toward the trendline and the correlation statistics.
- Date values in `categoryColumn` are printed as `YYYY-MM-DD` (UTC). Dates in `xColumn`/`yColumn` are plotted by their timestamp in milliseconds and the axis shows those raw numbers — use numeric columns for both axes.

## Related

- [Visual Elements](../visual-elements.md) — trend lines, reference lines, markers, labels
- [Filtering & Aggregation](../filtering-and-aggregation.md)
- [Line Chart](line-chart.md), [Bar Charts](bar-charts.md), [Histogram](histogram.md), [Heatmap](heatmap.md)
- [Datasets](../datasets.md)
