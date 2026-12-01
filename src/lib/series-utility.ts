import { Dataset } from "./types";
import { findColumnIndex } from "./dataset-utility";
import { isDate, printDate, printDatetime } from "./date-utility";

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
export function toNumber(raw: unknown): number | null {
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
    if (typeof raw === 'boolean') return raw ? 1 : 0;
    if (isDate(raw)) {
        const time = raw.getTime();
        return Number.isFinite(time) ? time : null;
    }
    if (typeof raw === 'string') {
        const text = raw.trim();
        if (text === '') return null;
        const n = Number(text);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}

/**
 * Reads one cell from a row, whatever shape the row has: an array (table
 * format), an object keyed by column name (records format), or a bare value
 * (list format, column 0 only). Looking at the row itself is more reliable
 * than trusting `dataset.format`.
 */
export function getCell(dataset: Pick<Dataset, 'columns'>, row: any, columnIndex: number | undefined): any {
    if (columnIndex === undefined || row === null || row === undefined) return undefined;
    if (Array.isArray(row)) return row[columnIndex];
    if (typeof row === 'object' && !isDate(row)) {
        const name = dataset.columns?.[columnIndex];
        return name === undefined ? undefined : row[name];
    }
    return columnIndex === 0 ? row : undefined;
}

const warned = new Set<string>();

/** Logs a `[datalys2]` warning once per distinct message. */
export function warnOnce(message: string): void {
    if (warned.has(message)) return;
    warned.add(message);
    console.warn(`[datalys2] ${message}`);
}

/**
 * Resolves a column reference (name or index) to an index, or undefined when
 * the dataset has no such column. An unknown column is reported once in the
 * console; it is never silently replaced by another column.
 */
export function resolveColumn(dataset: Dataset | undefined, column: string | number | undefined, role = 'column'): number | undefined {
    if (!dataset || column === undefined || column === null) return undefined;
    const index = findColumnIndex(column, dataset);
    if (index === undefined && Array.isArray(dataset.columns) && dataset.columns.length > 0) {
        warnOnce(`${role} ${JSON.stringify(column)} is not a column of dataset "${dataset.id ?? ''}". Available columns: ${dataset.columns.join(', ')}`);
    }
    return index;
}

/**
 * Builds the function that labels category values for one axis. Dates print
 * as `YYYY-MM-DD`. Only when two different moments on the axis fall on the
 * same day do all of them print with hours and minutes, so intraday points
 * stay distinguishable without adding a time to ordinary daily data.
 */
export function categoryLabeller(rawValues: unknown[]): (raw: unknown) => string {
    const timesByDay = new Map<string, number>();
    let withTime = false;
    for (const value of rawValues) {
        if (!isDate(value) || isNaN(value.getTime())) continue;
        const day = printDate(value, undefined, true);
        const seen = timesByDay.get(day);
        if (seen === undefined) {
            timesByDay.set(day, value.getTime());
        } else if (seen !== value.getTime()) {
            withTime = true;
            break;
        }
    }
    return (raw: unknown): string => {
        if (raw === null || raw === undefined) return '';
        if (isDate(raw)) {
            if (isNaN(raw.getTime())) return '';
            return withTime ? printDatetime(raw, 'YYYY-MM-DD hh:mm', true) : printDate(raw, undefined, true);
        }
        return String(raw);
    };
}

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
export const ROW_KEY_PREFIX = '\u0000row:';

/**
 * Reads a dataset into category rows for charts with a category x-axis and
 * one or more numeric series (line, area, clustered and stacked bars).
 *
 * @param dataset The dataset, or undefined.
 * @param xColumn Category column (name or index). An unknown name falls back to the first column, with a warning.
 * @param yColumns Value column(s). Unknown columns are skipped with a warning.
 */
export function buildCategorySeries(
    dataset: Dataset | undefined,
    xColumn: string | number,
    yColumns: string | number | Array<string | number>
): CategorySeries {
    if (!dataset || !Array.isArray(dataset.data) || !Array.isArray(dataset.columns)) return { rows: [], keys: [] };

    const xIndex = resolveColumn(dataset, xColumn, 'xColumn') ?? 0;
    const requested = Array.isArray(yColumns) ? yColumns : [yColumns];

    const series: Array<{ key: string; index: number }> = [];
    for (const column of requested) {
        const index = resolveColumn(dataset, column, 'yColumns entry');
        if (index === undefined) continue;
        const key = dataset.columns[index];
        if (!series.some(entry => entry.key === key)) series.push({ key, index });
    }

    const rawCategories = dataset.data.map(row => getCell(dataset, row, xIndex));
    const label = categoryLabeller(rawCategories);

    const rows: CategoryRow[] = dataset.data.map((row, rowIndex) => {
        const values: Record<string, number | null> = {};
        for (const entry of series) {
            values[entry.key] = toNumber(getCell(dataset, row, entry.index));
        }
        return {
            key: `${ROW_KEY_PREFIX}${rowIndex}`,
            label: label(rawCategories[rowIndex]),
            raw: rawCategories[rowIndex],
            values
        };
    });

    return { rows, keys: series.map(entry => entry.key) };
}

/** Sum of a series over all rows, ignoring missing values. */
export function seriesTotal(rows: CategoryRow[], key: string): number {
    return rows.reduce((sum, row) => sum + (row.values[key] ?? 0), 0);
}
