# Printing & PDF

Reports print without any configuration: press Ctrl+P (Cmd+P) or use your browser's *Save as PDF*. The library detects printing and re-renders the report for paper — the whole report, not just what happens to be on screen.

## What changes when printing

**Everything hidden behind navigation is expanded.** On screen the report shows one page at a time and one tab at a time; on paper all of it must be present, so:

| On screen | On paper |
|-----------|----------|
| One report page, selected by the tab strip | Every page, in order, each starting on a new sheet |
| One tab of a `tabs` visual | Every tab, in order, each under its own heading |
| A table/checklist page of rows (`pageSize`) | Every row, unpaginated |
| Collapsed table groups | All groups expanded |
| Calendar `+N more` overflow | Every event, no overflow buttons |
| Scrolling table bodies and calendar grids (`maxHeight`) | Full height, no scrollbars |

**The palette is forced to light.** Theme colors follow the reader's OS via `prefers-color-scheme`, and that query matches when printing too — so a reader on a dark OS would otherwise print pale grey text onto white paper. Print styles pin the light palette regardless of theme. Status colors (checklist states, conditional formats, calendar event tags, legend swatches) are preserved with `print-color-adjust: exact`. Paper has no depth, so card shadows are dropped and each card is told apart by a hairline outline instead; the report header prints in black text with a rule under it.

**Interactive chrome is removed:** the tab strip, search boxes, Columns/Export buttons, pagination controls, filter chips, calendar navigation and view switcher, the "now" line, modal triggers, context menus, and in-report links. Contextual labels stay — the calendar keeps its date-range label, tables keep their grouping chip and record count.

**Page breaks** are placed so that visuals are not split mid-way where avoidable, table headers repeat on each sheet, and titles stay with the content they introduce.

## Generating a PDF programmatically

Headless Chrome works without any special flags:

```js
const page = await browser.newPage();
await page.goto('file:///path/to/report.html', { waitUntil: 'networkidle0' });
await page.emulateMediaType('print');
await page.pdf({ path: 'report.pdf', format: 'A4', printBackground: true });
```

`printBackground: true` matters — without it the browser drops status-color fills.

The library listens for both `beforeprint` and `matchMedia('print')` changes. Chrome's `Page.printToPDF` does not fire `beforeprint`, so the media-query listener is what makes headless PDF generation produce the fully expanded layout.

## Tips & gotchas

- **An open modal is closed** when printing starts; modals are screen-only overlays.
- **Very wide tables still overflow the sheet.** Reduce the printed column count with `hiddenColumns`, or print in landscape.
- **A table taller than one page will split across sheets** — that is intentional; the "keep together" hint only applies where the content fits.
- **Charts scale to the printed width.** They are sized with a `viewBox`, so no re-render is needed and nothing is clipped at print width.
- **Remote datasets must have finished loading before you print.** Wait for the visuals to render (`networkidle0` plus a short delay in automation) or the PDF captures loading placeholders.
- **Print styles live in `dl2-style.css`** under the `@media print` section; page margins come from the `@page` rule. Override either in your own stylesheet if a report needs different paper setup.

## Related

- [Pages & Layouts](pages-and-layouts.md) — the page/tab structure that gets flattened
- [Visuals](README.md#visuals) — per-visual properties such as `pageSize` and `maxHeight`
- [Chart image export](chart-export.md) — exporting a single chart instead of the whole report
