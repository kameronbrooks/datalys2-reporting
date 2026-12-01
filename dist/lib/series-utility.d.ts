import { Dataset } from "./types";
/**
 * Shared data access for charts: one way to read a cell, one way to turn it
 * into a number, one way to label a category.
 */
/**
 * Converts a cell to a finite number, or null when it has no numeric value.
 *
 * Missing cells (null, undefined, blank strings) and non-numeric text are
 * null — never 0 and never NaN — so charts can leave a gap instead of
 * drawing a made-up value.
 */
export declare function toNumber(raw: unknown): number | null;
/**
 * Reads one cell from a row, whatever shape the row has: an array (table
 * format), an object keyed by column name (records format), or a bare value
 * (list format, column 0 only). Looking at the row itself is more reliable
 * than trusting `dataset.format`.
 */
export declare function getCell(dataset: Pick<Dataset, 'columns'>, row: any, columnIndex: number | undefined): any;
/** Logs a `[datalys2]` warning once per distinct message. */
export declare function warnOnce(message: string): void;
/**
 * Resolves a column reference (name or index) to an index, or undefined when
 * the dataset has no such column. An unknown column is reported once in the
 * console; it is never silently replaced by another column.
 */
export declare function resolveColumn(dataset: Dataset | undefined, column: string | number | undefined, role?: string): number | undefined;
/**
 * Builds the function that labels category values for one axis. Dates print
 * as `YYYY-MM-DD`. Only when two different moments on the axis fall on the
 * same day do all of them print with hours and minutes, so intraday points
 * stay distinguishable without adding a time to ordinary daily data.
 */
export declare function categoryLabeller(rawValues: unknown[]): (raw: unknown) => string;
export interface CategoryRow {
    /** Unique per row, so repeated labels still get their own position. */
    key: string;
    /** Text shown on the axis and in tooltips. */
    label: string;
    /** The untouched category cell. */
    raw: unknown;
    /** One entry per series key; null where the row has no numeric value. */
    values: Record<string, number | null>;
}
export interface CategorySeries {
    rows: CategoryRow[];
    /** Series names, in the order they were asked for. */
    keys: string[];
}
/** Prefix for row keys, chosen so a key can never equal a real category label. */
export declare const ROW_KEY_PREFIX = "\0row:";
/**
 * Reads a dataset into category rows for charts with a category x-axis and
 * one or more numeric series (line, area, clustered and stacked bars).
 *
 * @param dataset The dataset, or undefined.
 * @param xColumn Category column (name or index). An unknown name falls back to the first column, with a warning.
 * @param yColumns Value column(s). Unknown columns are skipped with a warning.
 */
export declare function buildCategorySeries(dataset: Dataset | undefined, xColumn: string | number, yColumns: string | number | Array<string | number>): CategorySeries;
/** Sum of a series over all rows, ignoring missing values. */
export declare function seriesTotal(rows: CategoryRow[], key: string): number;
