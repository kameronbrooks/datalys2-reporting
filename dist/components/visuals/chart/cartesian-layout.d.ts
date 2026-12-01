import { type ScaleLinear } from "d3";
import type { CategoryRow } from "../../../lib/series-utility";
import { type AxisTick } from "./axis-layout";
import { type CategoryScale, type CategoryScaleOptions } from "./category-scale";
import { type ChartMargin } from "./chart-theme";
export interface CategoryAxisLayout {
    ticks: AxisTick[];
    /** Whether the tick labels are drawn at an angle. */
    rotate: boolean;
    /** Vertical space the tick labels need below the axis line. */
    labelHeight: number;
}
/**
 * Lays out the labels of a bottom category axis so they never overlap.
 *
 * 1. If every label fits side by side, they are drawn upright.
 * 2. Otherwise, for a moderate number of categories, labels are drawn at an
 *    angle so each category keeps its label; long ones are shortened.
 * 3. Otherwise (many categories), labels stay upright and every n-th is kept.
 *
 * @param labels One label per category, in axis order.
 * @param positions Pixel position of each category along the axis.
 * @param spacing Distance between neighbouring categories.
 * @param leftRoom Space to the left of the plot (the left margin), which angled labels may extend into.
 */
export declare function layoutCategoryAxis(labels: string[], positions: number[], spacing: number, leftRoom?: number): CategoryAxisLayout;
export interface CategoryValueLayoutOptions {
    rows: CategoryRow[];
    /** Value-axis domain (see valueDomain). */
    domain: [number, number];
    /** Full width and height of the SVG. */
    chartWidth: number;
    height: number;
    /** The visual's `chartMargin`; any side given is used exactly. */
    chartMargin?: Partial<ChartMargin>;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Category scale type and padding. */
    scale: CategoryScaleOptions;
}
export interface CategoryValueLayout {
    margin: ChartMargin;
    innerWidth: number;
    innerHeight: number;
    xScale: CategoryScale;
    yScale: ScaleLinear<number, number>;
    xTicks: AxisTick[];
    yTicks: AxisTick[];
    /** Pass to BottomAxis. */
    xRotate: boolean;
    xLabelOffset: number;
}
/**
 * Computes the whole layout of a chart with categories along the bottom and
 * values up the side: margins that fit the tick labels on both axes, the two
 * scales, and the ticks to draw.
 *
 * The order matters: value-tick text sets the left margin, which sets the
 * plot width, which decides how the category labels are laid out, which sets
 * the bottom margin and so the plot height.
 */
export declare function categoryValueLayout(options: CategoryValueLayoutOptions): CategoryValueLayout;
