/**
 * Drawing constants shared by every chart, so charts cannot drift apart.
 *
 * Colors are CSS variables and stay themeable; the SVG elements also carry
 * class names (dl2-axis-*, dl2-grid-line, ...) so the stylesheet can restyle
 * them without touching the components. Each new variable has a fallback, so
 * a chart still draws correctly under an older or custom stylesheet.
 */
export declare const chartTheme: {
    /** Default plot margins. `left` is a minimum: it grows to fit the tick labels. */
    readonly margin: {
        readonly top: 20;
        readonly right: 20;
        readonly bottom: 50;
        readonly left: 50;
    };
    /** Target number of value-axis ticks. */
    readonly tickCount: 5;
    readonly tickFontSize: 11;
    readonly axisLabelFontSize: 11;
    readonly valueLabelFontSize: 11;
    /** Length of axis tick marks. Zero: the grid and the labels are enough. */
    readonly tickLength: 0;
    /** Distance from the bottom axis line to the baseline of upright tick labels. */
    readonly bottomTickOffset: 17;
    /** Longest category label, in pixels, before it is shortened with an ellipsis. */
    readonly maxCategoryLabelWidth: 120;
    readonly axisColor: "var(--dl2-chart-axis, var(--dl2-border-main))";
    readonly tickTextColor: "var(--dl2-chart-tick, var(--dl2-text-secondary))";
    readonly gridColor: "var(--dl2-chart-grid, var(--dl2-border-table))";
    /** Dash pattern of grid lines; undefined draws solid hairlines. */
    readonly gridDash: string | undefined;
    /** Ink for marks that are not a series: box plot whiskers, needles, outlines. */
    readonly inkColor: "var(--dl2-text-main)";
    readonly referenceLineColor: "var(--dl2-text-muted)";
    readonly surfaceColor: "var(--dl2-bg-visual)";
    readonly lineWidth: 2;
    readonly markerRadius: 4;
    readonly markerHoverRadius: 6;
    /** Above this many points a line hides its markers until hovered. */
    readonly maxVisibleMarkers: 40;
    /** Radius of the data end of a bar; the end on the baseline stays square. */
    readonly barRadius: 4;
    /** Gap, in pixels, between neighbouring bars and between stacked segments. */
    readonly barGap: 2;
    /** Widest a single bar is drawn, however much room its category has. */
    readonly maxBarWidth: 64;
    /** Default pass/fail colors for thresholds (documented defaults). */
    readonly passColor: "#22c55e";
    readonly failColor: "#ef4444";
};
export type ChartMargin = {
    top: number;
    right: number;
    bottom: number;
    left: number;
};
/** Dash pattern for the documented line styles of reference lines. */
export declare const lineStyleDash: (style: "solid" | "dashed" | "dotted" | undefined) => string | undefined;
