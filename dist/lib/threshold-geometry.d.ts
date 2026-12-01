/**
 * Geometry for pass/fail (threshold) coloring of line and area series.
 *
 * A series is colored along x by whether it passes the threshold at that x.
 * Instead of one gradient with a stop list covering the whole series, the
 * series is cut into bands along x. Each band is one simple shape: either a
 * single flat color, or a two-stop blend centred on a threshold crossing.
 *
 * Everything here works in pixel space (x right, y down) and is free of DOM
 * and React, so it can be unit tested.
 */
export interface Point {
    x: number;
    y: number;
}
export type ThresholdMode = 'above' | 'below' | 'equals';
/** Whether a data value passes the threshold. `above` and `below` are inclusive. */
export declare function passesThreshold(value: number, threshold: number, mode?: ThresholdMode): boolean;
/**
 * Whether a pixel y passes, given the threshold's pixel y. Pixel y grows
 * downward, so "above the threshold" means a smaller y. `yIncreasesWithValue`
 * is true only for inverted value axes.
 */
export declare function passesAtPixel(y: number, thresholdY: number, mode?: ThresholdMode, yIncreasesWithValue?: boolean): boolean;
/**
 * Turns series points into the polyline that is actually drawn.
 *
 * Straight series are returned as they are. Smooth series are drawn with a
 * monotone cubic curve, so the curve is sampled about every `step` pixels;
 * crossings found on the result then sit on the visible curve, not on the
 * straight chord between two data points.
 *
 * @param points Series points in pixel space, in x order.
 * @param smooth Whether the series is drawn with the smooth curve.
 * @param step Approximate sampling distance in pixels along x.
 */
export declare function flattenCurve(points: Point[], smooth: boolean, step?: number): Point[];
export interface Crossing {
    /** Pixel x where the polyline meets the threshold. */
    x: number;
    /** State on the right of the crossing. */
    toPass: boolean;
}
/**
 * Finds where a polyline changes between passing and failing.
 * @param polyline Points in x order (pixel space).
 * @param thresholdY Pixel y of the threshold.
 * @param mode Pass condition.
 * @param yIncreasesWithValue True only for inverted value axes.
 */
export declare function findCrossings(polyline: Point[], thresholdY: number, mode?: ThresholdMode, yIncreasesWithValue?: boolean): Crossing[];
export interface ThresholdBand {
    /** Left and right extent of the band's shape. */
    x0: number;
    x1: number;
    /** 'solid' bands have one color; 'blend' bands fade from `fromPass` to `toPass`. */
    kind: 'solid' | 'blend';
    fromPass: boolean;
    toPass: boolean;
    /**
     * Blend bands only: where the fade starts and ends. This can extend past
     * x0/x1 when the series ends inside the fade, so the fade stays centred
     * on the crossing instead of being squeezed.
     */
    gradientX0: number;
    gradientX1: number;
}
/**
 * Cuts one run of a series into bands along x.
 *
 * Each crossing gets a blend band of `blendHalfWidth` on either side. Where
 * two crossings are closer than that, each fade is shortened to half the gap,
 * so blend bands never overlap.
 *
 * @param polyline The drawn polyline for one unbroken run, in x order.
 * @param thresholdY Pixel y of the threshold.
 * @param blendHalfWidth Fade distance on each side of a crossing, in pixels. 0 gives hard edges.
 * @param mode Pass condition.
 * @param yIncreasesWithValue True only for inverted value axes.
 */
export declare function buildThresholdBands(polyline: Point[], thresholdY: number, blendHalfWidth: number, mode?: ThresholdMode, yIncreasesWithValue?: boolean): ThresholdBand[];
/**
 * Returns the part of a polyline between two x positions, with interpolated
 * end points. The polyline must be in x order.
 */
export declare function slicePolyline(polyline: Point[], x0: number, x1: number): Point[];
/** SVG path for an open polyline. Empty string when there is nothing to draw. */
export declare function polylinePath(points: Point[]): string;
/** SVG path for the closed region between a polyline and a horizontal baseline. */
export declare function areaPath(points: Point[], baselineY: number): string;
/**
 * Splits series points into runs of consecutive drawable points. A missing
 * value (null) ends a run, so the series shows a gap there instead of a line
 * through a made-up value.
 */
export declare function splitRuns<T>(items: T[], isDefined: (item: T) => boolean): T[][];
