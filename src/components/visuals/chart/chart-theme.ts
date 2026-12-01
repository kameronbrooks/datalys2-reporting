/**
 * Drawing constants shared by every chart, so charts cannot drift apart.
 *
 * Colors are CSS variables and stay themeable; the SVG elements also carry
 * class names (dl2-axis-*, dl2-grid-line, ...) so the stylesheet can restyle
 * them without touching the components. Each new variable has a fallback, so
 * a chart still draws correctly under an older or custom stylesheet.
 */
export const chartTheme = {
    /** Default plot margins. `left` is a minimum: it grows to fit the tick labels. */
    margin: { top: 20, right: 20, bottom: 50, left: 50 },
    /** Target number of value-axis ticks. */
    tickCount: 5,
    tickFontSize: 11,
    axisLabelFontSize: 11,
    valueLabelFontSize: 11,
    /** Length of axis tick marks. Zero: the grid and the labels are enough. */
    tickLength: 0,
    /** Distance from the bottom axis line to the baseline of upright tick labels. */
    bottomTickOffset: 17,
    /** Longest category label, in pixels, before it is shortened with an ellipsis. */
    maxCategoryLabelWidth: 120,
    axisColor: 'var(--dl2-chart-axis, var(--dl2-border-main))',
    tickTextColor: 'var(--dl2-chart-tick, var(--dl2-text-secondary))',
    gridColor: 'var(--dl2-chart-grid, var(--dl2-border-table))',
    /** Dash pattern of grid lines; undefined draws solid hairlines. */
    gridDash: undefined as string | undefined,
    /** Ink for marks that are not a series: box plot whiskers, needles, outlines. */
    inkColor: 'var(--dl2-text-main)',
    referenceLineColor: 'var(--dl2-text-muted)',
    surfaceColor: 'var(--dl2-bg-visual)',
    lineWidth: 2,
    markerRadius: 4,
    markerHoverRadius: 6,
    /** Above this many points a line hides its markers until hovered. */
    maxVisibleMarkers: 40,
    /** Radius of the data end of a bar; the end on the baseline stays square. */
    barRadius: 4,
    /** Gap, in pixels, between neighbouring bars and between stacked segments. */
    barGap: 2,
    /** Widest a single bar is drawn, however much room its category has. */
    maxBarWidth: 64,
    /** Default pass/fail colors for thresholds (documented defaults). */
    passColor: '#22c55e',
    failColor: '#ef4444'
} as const;

export type ChartMargin = { top: number; right: number; bottom: number; left: number };

/** Dash pattern for the documented line styles of reference lines. */
export const lineStyleDash = (style: 'solid' | 'dashed' | 'dotted' | undefined): string | undefined => {
    if (style === 'dashed') return '8 4';
    if (style === 'dotted') return '2 2';
    return undefined;
};
