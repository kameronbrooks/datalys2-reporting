import { scaleBand, scalePoint } from "d3";
import { isDate } from "../../../lib/date-utility";
import { categoryLabeller, CategoryRow } from "../../../lib/series-utility";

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
export function buildCategoryScale(rows: CategoryRow[], extent: number, options: CategoryScaleOptions): CategoryScale {
    const keys = rows.map(row => row.key);
    const isBand = options.type === 'band';
    const scale = isBand
        ? scaleBand<string>().domain(keys).range([0, extent]).padding(options.padding ?? 0.2)
        : scalePoint<string>().domain(keys).range([0, extent]).padding(options.padding ?? 0.5);

    const bandwidth = isBand ? (scale as ReturnType<typeof scaleBand<string>>).bandwidth() : 0;
    const step = scale.step();
    const start = (index: number) => scale(keys[index]) ?? NaN;
    const center = (index: number) => start(index) + bandwidth / 2;

    // Markers and reference lines name a category by its label (or by the
    // raw value, e.g. a Date). Resolve to the first row carrying that label.
    const labelOf = categoryLabeller(rows.map(row => row.raw));
    const indexByKey = new Map(keys.map((key, index) => [key, index]));
    const indexByLabel = new Map<string, number>();
    rows.forEach((row, index) => {
        if (!indexByLabel.has(row.label)) indexByLabel.set(row.label, index);
    });

    const lookup = (value: unknown): number => {
        if (typeof value === 'string' && indexByKey.has(value)) return start(indexByKey.get(value)!);
        const label = isDate(value) ? labelOf(value) : String(value);
        let index = indexByLabel.get(label);
        // A date-only string names a day even when the axis prints times.
        if (index === undefined && typeof value === 'string') {
            index = rows.findIndex(row => row.label.startsWith(value));
            if (index < 0) index = undefined;
        }
        return index === undefined ? NaN : start(index);
    };

    const byLabel = lookup as LabelScale;
    byLabel.domain = () => keys;
    if (isBand) byLabel.bandwidth = () => bandwidth;

    return { start, center, bandwidth, step, byLabel };
}
