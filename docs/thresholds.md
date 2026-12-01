# Thresholds

A threshold colors chart elements by whether each value passes or fails a target, so viewers can see at a glance which points meet the goal. You configure it with a `threshold` object on the visual.

Thresholds are supported by three visuals:

| Visual | What gets colored |
|--------|-------------------|
| [Line chart](visuals/line-chart.md) (`type: "line"`) | The line (pass color where it passes, fail color where it fails, with a fade at each crossing) and/or the point markers. |
| [Area chart](visuals/area-chart.md) (`type: "area"`) | The area fill **and** line stroke (same coloring as the line chart), and/or the point markers. |
| [Clustered bar chart](visuals/bar-charts.md) (`type: "clusteredBar"`) | Every bar, solid pass/fail color by its own value. |

Stacked bars, pies, and the other visuals do not support thresholds.

## Minimal example

```json
{
    "pages": [
        {
            "title": "Performance",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "line",
                            "datasetId": "scores",
                            "xColumn": "Week",
                            "yColumns": ["Score"],
                            "title": "Weekly Score vs Target",
                            "threshold": { "value": 80 }
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "scores": {
            "format": "table",
            "columns": ["Week", "Score"],
            "data": [
                ["W1", 85],
                ["W2", 78],
                ["W3", 92],
                ["W4", 74],
                ["W5", 88]
            ]
        }
    }
}
```

Only `value` is required; everything else has sensible defaults (green/red, `mode: "above"`, dashed reference line).

## ThresholdConfig properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `value` | `number` | **required** | The target value to compare each data value against. |
| `passColor` | `string` | `"#22c55e"` (green) | Color for values that pass. |
| `failColor` | `string` | `"#ef4444"` (red) | Color for values that fail. |
| `mode` | `string` | `"above"` | Pass condition: `"above"`, `"below"`, or `"equals"`. See below. |
| `showLine` | `boolean` | `true` | Draw a horizontal reference line at `value` across the plot. |
| `lineStyle` | `string` | `"dashed"` | Reference line style: `"solid"`, `"dashed"`, or `"dotted"`. |
| `blendWidth` | `number` | `5` | Line/area charts only. Width of the fade at each threshold crossing, as a percentage of the plot width on **each side** of the crossing. Clamped to 0–50. `0` = hard color change exactly at the crossing. |
| `applyTo` | `string` | `"both"` | Line/area charts only. Which elements get threshold colors: `"both"`, `"markers"`, or `"lines"`. Ignored by `clusteredBar`. |

### `mode` semantics

The comparisons at the boundary are **inclusive** for `above` and `below`:

| Mode | Passes when | Fails when |
|------|-------------|------------|
| `"above"` | `value >= threshold` | `value < threshold` |
| `"below"` | `value <= threshold` | `value > threshold` |
| `"equals"` | `value === threshold` (exact) | anything else |

So with `{"value": 80, "mode": "above"}`, a data point of exactly 80 is colored with `passColor`. `"equals"` uses strict equality — floating-point results that are only approximately equal will fail. On line and area charts, `"equals"` colors the line with `passColor` only along stretches that sit exactly on the value; everywhere else it is `failColor`, so this mode is mostly useful with `applyTo: "markers"`.

### `applyTo` options (line and area charts)

| Value | Effect |
|-------|--------|
| `"both"` | Lines/areas get pass/fail colors and markers get per-point pass/fail colors. |
| `"markers"` | Only markers are recolored; lines/areas keep their series color from `colors`. Best for multi-series charts where you still need to tell the series apart. |
| `"lines"` | Only lines/areas get pass/fail colors; markers keep their series color. |

On a **clustered bar chart** `applyTo` has no effect: as soon as `threshold` is present, every bar is colored by its own pass/fail result, the configured series `colors` are not used, and the legend swatch for each series shows the pass and the fail color.

### Color transitions (`blendWidth`, line and area charts)

The series is colored along the x-axis by whether it passes at that position. The color changes where the drawn line meets the threshold — on the curve itself when `smooth` is on — and `blendWidth` sets how gradual that change is:

- `blendWidth: 0` — hard edge: the color flips exactly at the crossing point.
- `blendWidth: 5` (default) — subtle fade over 5% of the plot width on either side of the crossing.
- `blendWidth: 10`–`15` — a wide, clearly visible fade.

The fade is measured in percent of the **plot width**, not in data units, so the same setting looks wider on charts with few points. Where two crossings are closer together than the fade, each fade is shortened to half the gap between them, so fades never overlap and the series always reaches the full pass or fail color between crossings. Clustered bar charts ignore `blendWidth` (bars are solid-colored).

Missing values (`null` or blank cells) leave a gap in the line and fill; coloring restarts on the other side of the gap.

When a threshold colors the lines, the legend swatch for the series shows both the pass and the fail color.

### The reference line

When `showLine` is `true` (default), a horizontal line is drawn at `value` in a muted gray (it does not use `passColor`/`failColor`), styled by `lineStyle`. The automatic Y-axis range is extended to include `value`, so the line is always inside the plot. If you set `minY`/`maxY` so that `value` falls outside them, the line is not drawn.

## Examples

**Line chart — target floor**

Revenue must be at or above 5000. Points at exactly 5000 pass (`above` is inclusive).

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
        "lineStyle": "dashed",
        "blendWidth": 8
    }
}
```

**Area chart — upper limit**

`mode: "below"` inverts the test: values at or under 75 are good. Both the fill and the stroke take the gradient.

```json
{
    "type": "area",
    "datasetId": "temps",
    "xColumn": "Date",
    "yColumns": ["Temperature"],
    "title": "Server Temperature",
    "minY": 0,
    "maxY": 100,
    "threshold": {
        "value": 75,
        "mode": "below",
        "passColor": "#22c55e",
        "failColor": "#ef4444",
        "showLine": true,
        "applyTo": "both"
    }
}
```

**Clustered bar chart — pass/fail bars**

Each bar is solid green or red by its own value. `blendWidth` and `applyTo` would be ignored here.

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
        "showLine": true,
        "lineStyle": "solid"
    }
}
```

**Multi-series, markers only**

With several series, a full gradient makes every line green/red and you can no longer tell the series apart. `applyTo: "markers"` keeps each line's own color and flags only the points.

```json
{
    "type": "line",
    "datasetId": "regionSales",
    "xColumn": "Quarter",
    "yColumns": ["North", "South", "West"],
    "title": "Regional Sales vs Target",
    "colors": ["#2563eb", "#f59e0b", "#10b981"],
    "threshold": {
        "value": 130,
        "mode": "above",
        "applyTo": "markers"
    }
}
```

**Blend-width comparison**

Two copies of the same chart, side by side: a hard edge versus a wide fade.

```json
{
    "type": "layout",
    "direction": "row",
    "children": [
        {
            "type": "area",
            "datasetId": "scores",
            "xColumn": "Week",
            "yColumns": ["Score"],
            "title": "Hard edge (blendWidth: 0)",
            "minY": 0,
            "maxY": 100,
            "threshold": { "value": 80, "blendWidth": 0 }
        },
        {
            "type": "area",
            "datasetId": "scores",
            "xColumn": "Week",
            "yColumns": ["Score"],
            "title": "Wide fade (blendWidth: 15)",
            "minY": 0,
            "maxY": 100,
            "threshold": { "value": 80, "blendWidth": 15 }
        }
    ]
}
```

## Tips & gotchas

- **Boundary values pass.** Both `above` and `below` are inclusive (`>=` / `<=`). If you need "strictly above 100", use a threshold like `100.0001` or restate the goal.
- **One threshold per visual, applied to every series.** All `yColumns` are tested against the same `value`; there is no per-series threshold.
- **`equals` is exact.** It compares with strict equality, so computed or floating-point values rarely match; it is mainly useful for integer status codes.
- **Bars ignore `applyTo` and `blendWidth`.** On `clusteredBar`, setting a threshold always recolors all bars, and the legend swatch for each series shows the pass and the fail color.
- **Markers-only coloring needs visible markers.** A chart with more than 40 X positions (rows) normally hides its markers until hovered, but keeps them when `applyTo` is `"markers"`, because they are then the only place the pass/fail colors appear. An area chart with `showMarkers: false` still hides them: with `applyTo: "markers"` it shows the colors only on the hovered position, so use `"both"` or `"lines"` there.
- **The reference line is always gray**, independent of `passColor`/`failColor`, at 70% opacity.
- **The Y-axis makes room for the threshold.** With a visible reference line, the automatic range grows to include `value` even when every data point is below (or above) it. Explicit `minY`/`maxY` are always used exactly as given.
- **Noisy data and wide fades.** Fades shrink to fit between neighbouring crossings, so a series that crosses the threshold at every point looks like a series of short fades. Use `blendWidth: 0` if you want crisp bands there.

## Related

- [Line chart](visuals/line-chart.md), [Area chart](visuals/area-chart.md), [Bar charts](visuals/bar-charts.md)
- [Visual Elements](visual-elements.md) — `xAxis`/`yAxis` reference lines for charts without threshold support
- [Gauge](visuals/gauge.md) — range-based coloring for single values
- Live examples: [test-area-chart-threshold.html](../test-area-chart-threshold.html), [test.html](../test.html)
