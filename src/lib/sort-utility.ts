import { isDate } from "./date-utility";

export interface SortKey {
    key: string;
    direction: 'asc' | 'desc';
    /** Dataset dtype for the column (enables type-aware comparison). */
    dtype?: string;
}

function isEmptyValue(value: any): boolean {
    return value === null || value === undefined || value === '';
}

/**
 * The number a value sorts by, or undefined when it sorts as text.
 * Dates sort by time, booleans as 0/1, numbers and numeric-looking strings
 * (or anything Number() accepts under a numeric dtype) by value.
 */
function numericSortKey(value: any, numericDtype: boolean): number | undefined {
    if (isDate(value)) return (value as Date).getTime();
    const n = Number(value);
    if (isNaN(n)) return undefined;
    return numericDtype || String(value).trim() !== '' ? n : undefined;
}

/**
 * Type-aware comparison for table sorting.
 * Rules: nulls/empty last, Dates by time, numbers numerically,
 * numeric-looking strings numerically, other strings via localeCompare
 * (case-insensitive, natural number handling). In a mixed column every
 * value that sorts by number (dates included) comes before the values
 * that sort as text, so the ordering is total.
 * @returns negative / 0 / positive for ascending order.
 */
export function compareValues(a: any, b: any, dtype?: string): number {
    const aNull = isEmptyValue(a);
    const bNull = isEmptyValue(b);
    if (aNull && bNull) return 0;
    if (aNull) return 1;  // nulls last
    if (bNull) return -1;

    const numericDtype = dtype === 'int' || dtype === 'float' || dtype === 'number';
    const aNum = numericSortKey(a, numericDtype);
    const bNum = numericSortKey(b, numericDtype);
    if (aNum !== undefined && bNum !== undefined) return aNum - bNum;
    if (aNum !== undefined) return -1;  // numbers and dates before text
    if (bNum !== undefined) return 1;

    return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Stable multi-key sort. Returns a new sorted array.
 * @param rows Records (objects keyed by column name).
 * @param keys Sort keys in priority order.
 */
export function multiSort<T extends Record<string, any>>(rows: T[], keys: SortKey[]): T[] {
    if (!keys || keys.length === 0) return rows;
    // Array.prototype.sort is stable in all modern engines.
    return [...rows].sort((a, b) => {
        for (const sortKey of keys) {
            const aValue = a[sortKey.key];
            const bValue = b[sortKey.key];
            // Empty values sort last in both directions, so they are placed
            // before the direction is applied.
            const aEmpty = isEmptyValue(aValue);
            const bEmpty = isEmptyValue(bValue);
            if (aEmpty || bEmpty) {
                if (aEmpty && bEmpty) continue;
                return aEmpty ? 1 : -1;
            }
            const result = compareValues(aValue, bValue, sortKey.dtype);
            if (result !== 0) {
                return sortKey.direction === 'asc' ? result : -result;
            }
        }
        return 0;
    });
}
