import { scaleLinear } from "d3";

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
export function valueDomain(values: Iterable<number | null | undefined>, options: ValueDomainOptions = {}): [number, number] {
    const { min, max, include = [], includeZero = true, tickCount = 5 } = options;

    let lo = Infinity;
    let hi = -Infinity;
    const take = (value: number | null | undefined) => {
        if (typeof value !== 'number' || !Number.isFinite(value)) return;
        if (value < lo) lo = value;
        if (value > hi) hi = value;
    };
    for (const value of values) take(value);
    for (const value of include) take(value);

    if (lo === Infinity) {
        lo = 0;
        hi = 0;
    }
    if (includeZero) {
        lo = Math.min(lo, 0);
        hi = Math.max(hi, 0);
    }

    const hasMin = typeof min === 'number' && Number.isFinite(min);
    const hasMax = typeof max === 'number' && Number.isFinite(max);
    let d0 = hasMin ? (min as number) : lo;
    let d1 = hasMax ? (max as number) : hi;

    if (d1 <= d0) {
        // Give the domain height without moving an end the config fixed.
        const pad = d0 === 0 ? 1 : Math.abs(d0) * 0.1 || 1;
        if (!hasMax) d1 = d0 + pad;
        else if (!hasMin) d0 = d1 - pad;
        else d1 = d0 + pad;
    }

    const niced = scaleLinear().domain([d0, d1]).nice(tickCount).domain();
    return [hasMin ? d0 : niced[0], hasMax ? d1 : niced[1]];
}

/** Trims trailing zeros: 12.50 -> "12.5", 3.00 -> "3". */
const trim = (n: number, digits: number): string => String(Number(n.toFixed(digits)));

/**
 * Formats a number compactly: 15000 -> "15K", 1250000 -> "1.25M".
 * Values under 1,000 are returned with thousands separators and up to
 * `digits` decimals.
 */
export function compactNumber(value: number, digits = 2): string {
    if (!Number.isFinite(value)) return '';
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}${trim(abs / 1e12, digits)}T`;
    if (abs >= 1e9) return `${sign}${trim(abs / 1e9, digits)}B`;
    if (abs >= 1e6) return `${sign}${trim(abs / 1e6, digits)}M`;
    if (abs >= 1e3) return `${sign}${trim(abs / 1e3, digits)}K`;
    return value.toLocaleString(undefined, { maximumFractionDigits: digits });
}

/**
 * Returns the tick formatter for a value axis with the given domain. One
 * style per axis: axes that reach 10,000 use compact text (0, 5K, 10K);
 * smaller axes print ticks in full (0, 500, 1,000).
 */
export function tickFormatter(domain: [number, number], tickCount = 5): (value: number) => string {
    const scale = scaleLinear().domain(domain);
    const format = scale.tickFormat(tickCount);
    // d3 writes negatives with a typographic minus; keep the plain hyphen used elsewhere.
    const full = (value: number) => format(value).replace('−', '-');

    const reach = Math.max(Math.abs(domain[0]), Math.abs(domain[1]));
    if (reach < 10000) return full;

    // Compact text must still tell the ticks apart: a narrow range of large
    // values (1,000,000 to 1,000,500) would otherwise print "1M" on every
    // tick. Add decimals until the labels differ, and print in full if even
    // that is not enough.
    const ticks = scale.ticks(tickCount);
    for (const digits of [2, 3, 4]) {
        const labels = ticks.map(tick => compactNumber(tick, digits));
        if (new Set(labels).size === labels.length) return (value: number) => compactNumber(value, digits);
    }
    return full;
}

/**
 * How many category positions to advance between labels so labels of the
 * given width do not touch. 1 means every label is shown.
 * @param spacing Distance in pixels between neighbouring category positions.
 * @param labelWidth Width in pixels of the widest label.
 * @param gap Minimum clear space between two labels.
 */
export function labelStep(spacing: number, labelWidth: number, gap = 8): number {
    if (!(spacing > 0)) return 1;
    return Math.max(1, Math.ceil((labelWidth + gap) / spacing));
}

/**
 * Shortens text to fit a pixel width, ending in an ellipsis. `measure`
 * returns the pixel width of a string.
 */
export function truncateToWidth(text: string, maxWidth: number, measure: (text: string) => number): string {
    if (measure(text) <= maxWidth) return text;
    let end = text.length;
    while (end > 1 && measure(text.slice(0, end) + '…') > maxWidth) end--;
    return text.slice(0, end) + '…';
}
