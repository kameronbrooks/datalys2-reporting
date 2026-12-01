import { line, curveMonotoneX } from "d3";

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

/** Tolerance, in pixels, for "exactly on the threshold". Absorbs float error from scaling. */
const ON_LINE_EPSILON = 1e-6;

/** Whether a data value passes the threshold. `above` and `below` are inclusive. */
export function passesThreshold(value: number, threshold: number, mode: ThresholdMode = 'above'): boolean {
    switch (mode) {
        case 'below': return value <= threshold;
        case 'equals': return value === threshold;
        case 'above':
        default: return value >= threshold;
    }
}

/**
 * Whether a pixel y passes, given the threshold's pixel y. Pixel y grows
 * downward, so "above the threshold" means a smaller y. `yIncreasesWithValue`
 * is true only for inverted value axes.
 */
export function passesAtPixel(y: number, thresholdY: number, mode: ThresholdMode = 'above', yIncreasesWithValue = false): boolean {
    const onLine = Math.abs(y - thresholdY) <= ON_LINE_EPSILON;
    if (mode === 'equals') return onLine;
    if (onLine) return true;
    const valueIsHigher = yIncreasesWithValue ? y > thresholdY : y < thresholdY;
    return mode === 'below' ? !valueIsHigher : valueIsHigher;
}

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
export function flattenCurve(points: Point[], smooth: boolean, step = 2): Point[] {
    if (!smooth || points.length < 3) return points.map(p => ({ x: p.x, y: p.y }));

    const out: Point[] = [];
    let cursor: Point = { x: 0, y: 0 };
    const add = (p: Point) => {
        out.push(p);
        cursor = p;
    };
    const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) => {
        const u = 1 - t;
        return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
    };
    // A minimal canvas-like context: d3 writes the curve into it segment by segment.
    const context = {
        moveTo: (x: number, y: number) => add({ x, y }),
        lineTo: (x: number, y: number) => add({ x, y }),
        closePath: () => { /* open paths only */ },
        bezierCurveTo: (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
            const start = cursor;
            const samples = Math.max(2, Math.ceil(Math.abs(x - start.x) / Math.max(step, 0.5)));
            for (let i = 1; i <= samples; i++) {
                const t = i / samples;
                add({
                    x: i === samples ? x : cubic(start.x, x1, x2, x, t),
                    y: i === samples ? y : cubic(start.y, y1, y2, y, t)
                });
            }
        }
    };

    line<Point>()
        .x(p => p.x)
        .y(p => p.y)
        .curve(curveMonotoneX)
        .context(context as any)(points);

    return out;
}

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
export function findCrossings(polyline: Point[], thresholdY: number, mode: ThresholdMode = 'above', yIncreasesWithValue = false): Crossing[] {
    const crossings: Crossing[] = [];
    for (let i = 0; i < polyline.length - 1; i++) {
        const a = polyline[i];
        const b = polyline[i + 1];
        const aPass = passesAtPixel(a.y, thresholdY, mode, yIncreasesWithValue);
        const bPass = passesAtPixel(b.y, thresholdY, mode, yIncreasesWithValue);
        if (aPass === bPass) continue;

        const dy = b.y - a.y;
        // dy cannot be 0 here: equal y means equal state.
        const t = Math.min(1, Math.max(0, (thresholdY - a.y) / dy));
        crossings.push({ x: a.x + t * (b.x - a.x), toPass: bPass });
    }
    return crossings;
}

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
export function buildThresholdBands(
    polyline: Point[],
    thresholdY: number,
    blendHalfWidth: number,
    mode: ThresholdMode = 'above',
    yIncreasesWithValue = false
): ThresholdBand[] {
    if (polyline.length === 0) return [];
    const xStart = polyline[0].x;
    const xEnd = polyline[polyline.length - 1].x;
    const crossings = findCrossings(polyline, thresholdY, mode, yIncreasesWithValue);
    const half = Math.max(0, Number.isFinite(blendHalfWidth) ? blendHalfWidth : 0);

    const bands: ThresholdBand[] = [];
    let state = passesAtPixel(polyline[0].y, thresholdY, mode, yIncreasesWithValue);
    let cursor = xStart;

    const solid = (x0: number, x1: number, pass: boolean) => {
        if (x1 > x0) bands.push({ x0, x1, kind: 'solid', fromPass: pass, toPass: pass, gradientX0: x0, gradientX1: x1 });
    };

    crossings.forEach((crossing, index) => {
        let reach = half;
        if (index > 0) reach = Math.min(reach, (crossing.x - crossings[index - 1].x) / 2);
        if (index < crossings.length - 1) reach = Math.min(reach, (crossings[index + 1].x - crossing.x) / 2);
        reach = Math.max(0, reach);

        const left = Math.max(cursor, crossing.x - reach);
        const right = Math.min(xEnd, crossing.x + reach);

        solid(cursor, left, state);
        if (right > left) {
            bands.push({
                x0: left,
                x1: right,
                kind: 'blend',
                fromPass: state,
                toPass: crossing.toPass,
                gradientX0: crossing.x - reach,
                gradientX1: crossing.x + reach
            });
        }
        cursor = Math.max(cursor, right);
        state = crossing.toPass;
    });

    solid(cursor, xEnd, state);
    return bands;
}

/**
 * Returns the part of a polyline between two x positions, with interpolated
 * end points. The polyline must be in x order.
 */
export function slicePolyline(polyline: Point[], x0: number, x1: number): Point[] {
    const out: Point[] = [];
    const push = (p: Point) => {
        const last = out[out.length - 1];
        if (!last || last.x !== p.x || last.y !== p.y) out.push(p);
    };

    for (let i = 0; i < polyline.length - 1; i++) {
        const a = polyline[i];
        const b = polyline[i + 1];
        if (b.x < x0 || a.x > x1) continue;

        const dx = b.x - a.x;
        if (dx === 0) {
            // A vertical step lies entirely at one x inside the range.
            push(a);
            push(b);
            continue;
        }
        const t0 = Math.max(0, (x0 - a.x) / dx);
        const t1 = Math.min(1, (x1 - a.x) / dx);
        if (t0 > t1) continue;
        push({ x: a.x + t0 * dx, y: a.y + t0 * (b.y - a.y) });
        push({ x: a.x + t1 * dx, y: a.y + t1 * (b.y - a.y) });
    }
    return out;
}

/** Number formatting for path data: enough precision for sub-pixel accuracy, no float noise. */
const fmt = (n: number): string => String(Math.round(n * 100) / 100);

/** SVG path for an open polyline. Empty string when there is nothing to draw. */
export function polylinePath(points: Point[]): string {
    if (points.length < 2) return '';
    return 'M' + points.map(p => `${fmt(p.x)},${fmt(p.y)}`).join('L');
}

/** SVG path for the closed region between a polyline and a horizontal baseline. */
export function areaPath(points: Point[], baselineY: number): string {
    if (points.length < 2) return '';
    const first = points[0];
    const last = points[points.length - 1];
    return `${polylinePath(points)}L${fmt(last.x)},${fmt(baselineY)}L${fmt(first.x)},${fmt(baselineY)}Z`;
}

/**
 * Splits series points into runs of consecutive drawable points. A missing
 * value (null) ends a run, so the series shows a gap there instead of a line
 * through a made-up value.
 */
export function splitRuns<T>(items: T[], isDefined: (item: T) => boolean): T[][] {
    const runs: T[][] = [];
    let current: T[] = [];
    for (const item of items) {
        if (isDefined(item)) {
            current.push(item);
        } else if (current.length) {
            runs.push(current);
            current = [];
        }
    }
    if (current.length) runs.push(current);
    return runs;
}
