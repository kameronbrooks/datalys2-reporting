import { ChartMargin } from "./chart-theme";
/** One tick on an axis: where it sits and what it says. */
export interface AxisTick {
    position: number;
    label: string;
    /** Full text, set when `label` was shortened; shown as a native tooltip. */
    title?: string;
}
/**
 * Width in pixels of a piece of text at the given font size, measured with a
 * canvas in the page's own font. Falls back to an estimate where no canvas is
 * available.
 */
export declare function measureText(text: string, fontSize?: number): number;
/** Ticks for a value axis from a d3 linear scale. */
export declare function valueTicks(scale: {
    ticks: (count?: number) => number[];
    (value: number): number;
}, format: (value: number) => string, count?: number): AxisTick[];
/**
 * Left margin wide enough for the value-axis tick labels (and the axis title
 * when there is one), so long numbers are not cut off at the edge.
 */
export declare function leftMarginFor(ticks: AxisTick[], hasAxisLabel: boolean, minimum?: number): number;
/**
 * Resolves the plot margins: any side given in `chartMargin` is used as is;
 * the left side otherwise grows to fit the value-axis labels.
 */
export declare function resolveMargin(chartMargin: Partial<ChartMargin> | undefined, autoLeft?: number, defaults?: ChartMargin): ChartMargin;
