import { CategoryRow } from "../../../lib/series-utility";
/**
 * A scale addressed by category label, in the shape the visual-elements
 * layer (markers, axis lines, labels, trends) expects from a d3 scale.
 */
export type LabelScale = ((value: unknown) => number) & {
    domain: () => string[];
    bandwidth?: () => number;
};
export interface CategoryScale {
    /** Left edge (band scales) or position (point scales) of the row at `index`. */
    start: (index: number) => number;
    /** Centre of the row at `index`. */
    center: (index: number) => number;
    /** Width of one band; 0 for point scales. */
    bandwidth: number;
    /** Distance between neighbouring rows. */
    step: number;
    /** The same scale addressed by category label, for the elements layer. */
    byLabel: LabelScale;
}
export interface CategoryScaleOptions {
    /** 'band' for bars, 'point' for lines and areas. */
    type: 'band' | 'point';
    /** Outer/inner padding as a fraction of the step. */
    padding?: number;
}
/**
 * Builds the x-scale for a category axis.
 *
 * Positions are keyed by row, not by label, so two rows with the same label
 * (or two timestamps on the same day) each get their own slot instead of
 * being drawn on top of each other.
 */
export declare function buildCategoryScale(rows: CategoryRow[], extent: number, options: CategoryScaleOptions): CategoryScale;
