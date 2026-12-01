# Chart Image Export

Every SVG chart can be saved as a PNG or SVG file. Readers right-click a chart and pick **Export PNG** or **Export SVG** — no configuration required.

Applies to: `line`, `area`, `stackedBar`, `clusteredBar`, `pie`, `scatter`, `histogram`, `heatmap`, `boxplot`, `gauge`. Tables and checklists export their data instead — see their `enableExport` (CSV) documentation.

## Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `enableExport` | boolean | `true` | Offer PNG/SVG export in the right-click menu. Set `false` to remove it. |
| `exportFileName` | string | — | Base filename (no extension). Falls back to the chart's `title`, then its `datasetId`, then the chart type. |
| `contextMenu` | boolean | `true` | Enable the right-click menu entirely. |

```json
{
    "type": "line",
    "datasetId": "metrics",
    "xColumn": "date",
    "yColumns": "score",
    "title": "Score over time",
    "exportFileName": "score-trend"
}
```

Right-clicking that chart and choosing Export PNG downloads `score-trend.png`.

## What lands in the image

The chart's **`<svg>` element** — plot area, axes, marks, and any in-chart legend (the heatmap's color scale). The HTML that surrounds it is *not* included: the chart title, description, and the standard legend (the row of color keys) below the chart. Add a title in your document if the image needs one.

Both formats resolve the theme:

- **Colors are baked in.** Charts paint themselves with CSS custom properties (`var(--dl2-text-main)` and friends), which mean nothing in a standalone file — so every element's computed color is written into the exported markup.
- **The background matches the chart.** Exports carry the visual's background color, so a chart exported in dark mode stays legible when dropped into a light document. (Without it, a dark-theme chart's pale text would land invisible on white.)
- **PNG is rendered at 2× scale** for crisp results on high-DPI screens.
- **What you see is what you get:** exporting in dark mode produces a dark image; switch your OS theme to light first if you need a light one.

## Tips & gotchas

- **Nothing to export, no menu.** A chart showing "No data available" or a loading placeholder has no `<svg>`, so right-clicking it does nothing.
- **Exports work from `file://`.** The image is built through a data URL, so the canvas is never tainted and no server is required.
- **Hover state is captured.** If the pointer is over a data point when you right-click, that point's hover styling appears in the image. Move the pointer to empty chart space first for a neutral render.
- **SVG is editable, PNG is final.** Use SVG when the chart is going into a design tool or needs to scale; PNG for slides, docs, and email.
- **To export the whole report instead**, print to PDF — see [Printing & PDF](printing.md).

## Related

- [Printing & PDF](printing.md) — whole-report output
- [Table](visuals/table.md) — CSV/clipboard export for tabular data
- Live example: [../test-all-visuals.html](../test-all-visuals.html)
