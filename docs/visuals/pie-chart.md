# Pie Chart (`type: "pie"`)

The pie chart shows how a total splits into categories. Each dataset row with a positive value becomes one slice: `categoryColumn` supplies the label and `valueColumn` the size. Slices keep the dataset's row order (they are not sorted by size).

Built-in behavior you get for free:

- **Slice labels with leader lines** are drawn automatically for slices that are at least 2% of the total. The label text is in the secondary text color at regular weight, and the leader lines are a neutral gray rather than the slice color, so the slices themselves carry the color. Labels are shortened with an ellipsis to fit the space beside the pie, moved apart where they would overlap, and left out when there is no room for them; slices under 2% stay unlabeled to avoid clutter.
- **Hover tooltip** showing the label, value, and percentage; the hovered slice grows slightly and the others dim.
- **Legend** below the chart: a wrapping row of color keys, each followed by the slice's value and percentage, e.g. `Electronics 4,200 (42.0%)`.

Note that `innerRadius` defaults to `40`, so the default rendering is a small-holed donut. Set `innerRadius: 0` for a classic solid pie.

## Minimal example

```json
{
    "pages": [
        {
            "title": "Overview",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "pie",
                            "id": "sales-share",
                            "datasetId": "byCategory",
                            "categoryColumn": "Category",
                            "valueColumn": "Sales",
                            "title": "Sales by Category"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
        "byCategory": {
            "format": "table",
            "columns": ["Category", "Sales"],
            "data": [
                ["Electronics", 4200],
                ["Clothing", 3100],
                ["Home", 1800],
                ["Toys", 900]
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
| `categoryColumn` | `string \| number` | `0` | Column (name or index) for slice labels. `Date` values print as `YYYY-MM-DD` (UTC). |
| `valueColumn` | `string \| number` | `1` | Column for slice sizes (numeric). Only rows with a value greater than 0 get a slice. |
| `title` | `string` | — | Heading rendered above the chart. |
| `description` | `string` | — | Description paragraph rendered under the title. |
| `width` | `number` | `320` | Initial chart width in pixels (chart tracks its container width). |
| `height` | `number` | `320` | Chart height in pixels. |
| `innerRadius` | `number` | `40` | Hole radius in pixels. `0` = solid pie; larger values = donut. Clamped to the pie's outer radius. |
| `cornerRadius` | `number` | `0` | Rounds the corners of each slice, in pixels. |
| `padAngle` | `number` | `0` | Gap between slices, in radians (e.g. `0.02` for thin separators). |
| `chartMargin` | `object` | `{"top": 50, "right": 50, "bottom": 50, "left": 50}` | Partial override of the margins around the pie (labels render in this space). |
| `colors` | `string \| string[]` | theme series colors | Slice colors: array of CSS colors, single color, or a D3 scheme/interpolator name (`"Set2"`, `"pastel1"`, `"viridis"`, ...). Colors are assigned to categories in order and repeat if there are more slices than colors. Unset, the slices take the theme's eight series colors (see [Theming](../theming.md)); `"Tableau10"` gives the palette that was the default before 0.6.0. |
| `showLegend` | `boolean` | `true` | Show the legend: a wrapping row of color keys under the pie, each with the slice's value and % share beside it. |
| `legendTitle` | `string` | — | Heading shown before the legend keys. Unset, the legend has no heading. |
| `filter` | `FilterExpression` | — | Per-visual filter over the dataset. See [Filtering & Aggregation](../filtering-and-aggregation.md). |
| `aggregate` | `AggregateSpec` | — | Per-visual group/aggregate (applied after `filter`). |

Common styling properties (`padding` default: the theme's card padding, 16px; `margin` default `0`; `border`; `shadow`; `flex`; `modalId`) also apply — see [Pages & Layouts](../pages-and-layouts.md).

## Examples

**Basic solid pie**

Set `innerRadius: 0` to remove the default hole.

```json
{
    "type": "pie",
    "datasetId": "byCategory",
    "categoryColumn": "Category",
    "valueColumn": "Sales",
    "innerRadius": 0,
    "title": "Sales by Category"
}
```

**Donut with slice separators**

A large `innerRadius` makes a donut; `padAngle` and `cornerRadius` give the modern segmented look.

```json
{
    "type": "pie",
    "datasetId": "byCategory",
    "categoryColumn": "Category",
    "valueColumn": "Sales",
    "innerRadius": 80,
    "padAngle": 0.03,
    "cornerRadius": 4,
    "title": "Sales Share"
}
```

**Legend styling and custom colors**

Give the legend a meaningful heading and pin brand colors per slice (assigned to categories in row order). Set `showLegend: false` to rely on the built-in slice labels and tooltip alone.

```json
{
    "type": "pie",
    "datasetId": "byCategory",
    "categoryColumn": "Category",
    "valueColumn": "Sales",
    "title": "Sales by Category",
    "legendTitle": "Product Category",
    "colors": ["#2563eb", "#f59e0b", "#10b981", "#ef4444"]
}
```

**Aggregate-fed pie from a derived dataset**

Pies want one row per category. Derive a grouped dataset from raw rows with `source` + `aggregate`, then point the pie at the aggregate output column (`as`, default `"<fn>_<column>"`).

```json
{
    "pages": [
        {
            "title": "Orders",
            "rows": [
                {
                    "type": "layout",
                    "direction": "row",
                    "children": [
                        {
                            "type": "pie",
                            "datasetId": "salesByRegion",
                            "categoryColumn": "Region",
                            "valueColumn": "TotalAmount",
                            "title": "Order Amount by Region"
                        }
                    ]
                }
            ]
        }
    ],
    "datasets": {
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
        },
        "salesByRegion": {
            "source": "orders",
            "aggregate": {
                "groupBy": ["Region"],
                "aggregates": [
                    { "column": "Amount", "fn": "sum", "as": "TotalAmount" }
                ]
            }
        }
    }
}
```

The same `aggregate` spec can also be placed directly on the pie visual itself (alongside `datasetId: "orders"`) if no other visual needs the grouped data.

**Filtered pie**

A per-visual `filter` narrows the slices without affecting other visuals that share the dataset.

```json
{
    "type": "pie",
    "datasetId": "byCategory",
    "categoryColumn": "Category",
    "valueColumn": "Sales",
    "title": "Major Categories Only",
    "filter": { "column": "Sales", "op": "gte", "value": 1000 }
}
```

## Tips & gotchas

- **The default is a donut.** `innerRadius` defaults to `40`; set it to `0` if you expect a solid pie.
- **Aggregate first.** The pie does not merge duplicate categories — two rows with the same label become two separate slices. Group the data with an `aggregate` (visual-level or derived dataset) when the source has multiple rows per category.
- **Only positive values get a slice.** Rows whose value is zero, negative, missing (`null`, blank), or not numeric are left out of both the chart and the legend. If no row has a positive value — including data that is all zeros — you get "No data available."
- **Slices under 2% get no label**, but they still appear in the legend and tooltip. With many tiny categories, consider filtering or aggregating into an "Other" bucket upstream.
- **Labels are fitted, not clipped.** Slice labels and their leader lines are drawn outside the pie. A long label is shortened with an ellipsis (hover it for the full text), and when there are more labels on one side than there is room for, the smallest slices go unlabeled. The legend and tooltip always list every slice. For more label room, increase the visual `width`.
- **Misspelled column names are reported in the console.** An unknown `valueColumn` logs one `[datalys2]` warning and the chart shows "No data available."; another column is never used in its place. An unknown `categoryColumn` also logs a warning and the slices are labelled `Row 1`, `Row 2`, and so on.
- **Slice order is row order**; sort the dataset rows if you want largest-first slices.
- **No `otherElements` or `threshold`** — the pie chart does not support annotation overlays or threshold coloring.

## Related

- [Bar charts](bar-charts.md) — better than multiple pies for comparing composition across groups
- [Gauge](gauge.md), [KPI](kpi.md) — single-value alternatives
- [Filtering & Aggregation](../filtering-and-aggregation.md) — derived datasets, `filter`, `aggregate`
- Live examples: [test.html](../../test.html), [test-all-visuals.html](../../test-all-visuals.html)
