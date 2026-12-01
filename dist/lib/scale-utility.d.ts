/**
 * Shared scale helpers for charts: value-axis domains, tick text, and how
 * many category labels fit.
 */
export interface ValueDomainOptions {
    /** Explicit lower bound (the visual's `minY`/`minX`). Used exactly as given. */
    min?: number;
    /** Explicit upper bound (the visual's `maxY`/`maxX`). Used exactly as given. */
    max?: number;
    /** Extra values that must be inside the domain, e.g. a threshold. */
    include?: Array<number | null | undefined>;
    /**
     * Keep zero inside the automatic domain (default true). Bars and areas
     * are measured from zero, so they need it; scatter axes do not.
     */
    includeZero?: boolean;
    /** Target number of ticks used to round the automatic ends. Default 5. */
    tickCount?: number;
}
/**
 * Computes a value-axis domain from the data.
 *
 * - Only finite values count; missing values are ignored.
 * - Negative values extend the domain below zero instead of being cut off.
 * - Ends that were not given explicitly are rounded outward to a clean tick.
 * - The result is never empty: all-zero or single-value data still gets a
 *   domain with height, so a scale built from it never maps everything to
 *   the middle of the chart.
 */
export declare function valueDomain(values: Iterable<number | null | undefined>, options?: ValueDomainOptions): [number, number];
/**
 * Formats a number compactly: 15000 -> "15K", 1250000 -> "1.25M".
 * Values under 1,000 are returned with thousands separators and up to
 * `digits` decimals.
 */
export declare function compactNumber(value: number, digits?: number): string;
/**
 * Returns the tick formatter for a value axis with the given domain. One
 * style per axis: axes that reach 10,000 use compact text (0, 5K, 10K);
 * smaller axes print ticks in full (0, 500, 1,000).
 */
export declare function tickFormatter(domain: [number, number], tickCount?: number): (value: number) => string;
/**
 * How many category positions to advance between labels so labels of the
 * given width do not touch. 1 means every label is shown.
 * @param spacing Distance in pixels between neighbouring category positions.
 * @param labelWidth Width in pixels of the widest label.
 * @param gap Minimum clear space between two labels.
 */
export declare function labelStep(spacing: number, labelWidth: number, gap?: number): number;
/**
 * Shortens text to fit a pixel width, ending in an ellipsis. `measure`
 * returns the pixel width of a string.
 */
export declare function truncateToWidth(text: string, maxWidth: number, measure: (text: string) => number): string;
