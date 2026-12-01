import { describe, it, expect, vi } from 'vitest';
import { buildCategorySeries, categoryLabeller, getCell, resolveColumn, seriesTotal, toNumber } from '../../src/lib/series-utility';
import { compactNumber, labelStep, tickFormatter, truncateToWidth, valueDomain } from '../../src/lib/scale-utility';
import type { Dataset } from '../../src/lib/types';

const table = (columns: string[], data: any[][], id = 'd'): Dataset =>
    ({ id, columns, dtypes: columns.map(() => 'str'), format: 'table', data });

describe('toNumber', () => {
    it('reads numbers and numeric strings', () => {
        expect(toNumber(12.5)).toBe(12.5);
        expect(toNumber(' 42 ')).toBe(42);
        expect(toNumber(-3)).toBe(-3);
        expect(toNumber(0)).toBe(0);
    });

    it('treats missing and non-numeric cells as null, never 0 or NaN', () => {
        expect(toNumber(null)).toBeNull();
        expect(toNumber(undefined)).toBeNull();
        expect(toNumber('')).toBeNull();
        expect(toNumber('   ')).toBeNull();
        expect(toNumber('N/A')).toBeNull();
        expect(toNumber('1,234')).toBeNull();
        expect(toNumber(NaN)).toBeNull();
        expect(toNumber(Infinity)).toBeNull();
        expect(toNumber({})).toBeNull();
    });
});

describe('getCell', () => {
    const columns = ['a', 'b'];
    it('reads array rows, object rows and bare values', () => {
        expect(getCell({ columns }, [1, 2], 1)).toBe(2);
        expect(getCell({ columns }, { a: 1, b: 2 }, 1)).toBe(2);
        expect(getCell({ columns }, 7, 0)).toBe(7);
        expect(getCell({ columns }, 7, 1)).toBeUndefined();
        expect(getCell({ columns }, null, 0)).toBeUndefined();
        expect(getCell({ columns }, [1, 2], undefined)).toBeUndefined();
    });
});

describe('resolveColumn', () => {
    it('resolves names and indexes, and never substitutes another column', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const dataset = table(['Month', 'Sales'], []);
        expect(resolveColumn(dataset, 'Sales')).toBe(1);
        expect(resolveColumn(dataset, 0)).toBe(0);
        expect(resolveColumn(dataset, 'Slaes')).toBeUndefined();
        expect(resolveColumn(dataset, 9)).toBeUndefined();
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('categoryLabeller', () => {
    it('prints date-only values as dates', () => {
        const values = [new Date('2024-03-01'), new Date('2024-03-02')];
        expect(values.map(categoryLabeller(values))).toEqual(['2024-03-01', '2024-03-02']);
    });

    it('adds the time only when two moments share a day', () => {
        const intraday = [new Date('2024-03-01T00:00:00Z'), new Date('2024-03-01T13:30:00Z')];
        expect(intraday.map(categoryLabeller(intraday))).toEqual(['2024-03-01 00:00', '2024-03-01 13:30']);

        // One timestamp per day keeps plain dates, even with a time of day.
        const daily = [new Date('2024-03-01T22:13:00Z'), new Date('2024-03-02T02:00:00Z')];
        expect(daily.map(categoryLabeller(daily))).toEqual(['2024-03-01', '2024-03-02']);

        // The same moment repeated is still one moment.
        const repeated = [new Date('2024-03-01T08:00:00Z'), new Date('2024-03-01T08:00:00Z')];
        expect(repeated.map(categoryLabeller(repeated))).toEqual(['2024-03-01', '2024-03-01']);
    });

    it('labels missing categories as empty text, not "null"', () => {
        const label = categoryLabeller([null, 'A']);
        expect(label(null)).toBe('');
        expect(label(undefined)).toBe('');
        expect(label('A')).toBe('A');
        expect(label(5)).toBe('5');
    });
});

describe('buildCategorySeries', () => {
    it('reads table and records rows the same way', () => {
        const fromTable = buildCategorySeries(table(['m', 'v'], [['Jan', 1], ['Feb', 2]]), 'm', ['v']);
        const fromRecords = buildCategorySeries(
            { id: 'd', columns: ['m', 'v'], dtypes: [], format: 'records', data: [{ m: 'Jan', v: 1 }, { m: 'Feb', v: 2 }] },
            'm', ['v']);
        expect(fromTable.keys).toEqual(['v']);
        expect(fromTable.rows.map(r => [r.label, r.values.v])).toEqual([['Jan', 1], ['Feb', 2]]);
        expect(fromRecords.rows.map(r => [r.label, r.values.v])).toEqual([['Jan', 1], ['Feb', 2]]);
    });

    it('gives repeated labels their own rows', () => {
        const { rows } = buildCategorySeries(table(['m', 'v'], [['A', 1], ['A', 2], ['B', 3]]), 0, 1);
        expect(rows.map(r => r.label)).toEqual(['A', 'A', 'B']);
        expect(new Set(rows.map(r => r.key)).size).toBe(3);
    });

    it('keeps missing values missing', () => {
        const { rows } = buildCategorySeries(table(['m', 'v'], [['A', null], ['B', ''], ['C', 'x'], ['D', 0]]), 'm', 'v');
        expect(rows.map(r => r.values.v)).toEqual([null, null, null, 0]);
    });

    it('skips unknown value columns instead of plotting another column', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const series = buildCategorySeries(table(['m', 'v'], [['A', 1]]), 'm', ['v', 'typo']);
        expect(series.keys).toEqual(['v']);
        warn.mockRestore();
    });

    it('does not mutate the dataset', () => {
        const dataset = table(['m', 'v'], [['A', '5']]);
        const snapshot = JSON.stringify(dataset);
        buildCategorySeries(dataset, 'm', 'v');
        expect(JSON.stringify(dataset)).toBe(snapshot);
    });

    it('returns nothing for a missing dataset', () => {
        expect(buildCategorySeries(undefined, 0, 1)).toEqual({ rows: [], keys: [] });
    });

    it('totals a series ignoring missing values', () => {
        const { rows } = buildCategorySeries(table(['m', 'v'], [['A', 2], ['B', null], ['C', 3]]), 'm', 'v');
        expect(seriesTotal(rows, 'v')).toBe(5);
    });
});

describe('valueDomain', () => {
    it('starts at zero and rounds the top to a clean tick', () => {
        expect(valueDomain([12400, 16100])).toEqual([0, 20000]);
        expect(valueDomain([10, 25, 15])).toEqual([0, 25]);
    });

    it('extends below zero for negative values', () => {
        const [lo, hi] = valueDomain([-5, 10]);
        expect(lo).toBeLessThanOrEqual(-5);
        expect(hi).toBeGreaterThanOrEqual(10);
    });

    it('covers all-negative data without inverting', () => {
        const [lo, hi] = valueDomain([-30, -10]);
        expect(lo).toBeLessThanOrEqual(-30);
        expect(hi).toBe(0);
    });

    it('never collapses for all-zero, single-value or empty data', () => {
        for (const values of [[0, 0, 0], [], [null, undefined]] as Array<Array<number | null | undefined>>) {
            const [lo, hi] = valueDomain(values);
            expect(lo).toBe(0);
            expect(hi).toBeGreaterThan(lo);
        }
    });

    it('uses explicit bounds exactly', () => {
        expect(valueDomain([12, 87], { min: 10, max: 90 })).toEqual([10, 90]);
        expect(valueDomain([12, 87], { min: 3 })[0]).toBe(3);
        expect(valueDomain([12, 87], { max: 93 })[1]).toBe(93);
    });

    it('keeps the threshold inside the domain', () => {
        expect(valueDomain([20, 80], { include: [100] })[1]).toBeGreaterThanOrEqual(100);
        expect(valueDomain([20, 80], { include: [-10] })[0]).toBeLessThanOrEqual(-10);
    });

    it('ignores non-finite values', () => {
        expect(valueDomain([NaN, 5, Infinity, null, 10])).toEqual([0, 10]);
    });

    it('can leave zero out for scatter-style axes', () => {
        const [lo, hi] = valueDomain([40, 60], { includeZero: false });
        expect(lo).toBeGreaterThan(0);
        expect(lo).toBeLessThanOrEqual(40);
        expect(hi).toBeGreaterThanOrEqual(60);
    });

    it('still has height when explicit bounds are equal or reversed', () => {
        const [lo, hi] = valueDomain([1, 2], { min: 5, max: 5 });
        expect(hi).toBeGreaterThan(lo);
    });
});

describe('tick text', () => {
    it('formats compactly', () => {
        expect(compactNumber(15000)).toBe('15K');
        expect(compactNumber(12500)).toBe('12.5K');
        expect(compactNumber(1250000)).toBe('1.25M');
        expect(compactNumber(-2000000000)).toBe('-2B');
        expect(compactNumber(950)).toBe('950');
    });

    it('uses one style per axis', () => {
        const big = tickFormatter([0, 20000]);
        expect([0, 5000, 20000].map(big)).toEqual(['0', '5K', '20K']);
        const small = tickFormatter([0, 2000]);
        expect([0, 500, 2000].map(small)).toEqual(['0', '500', '2,000']);
        const fractional = tickFormatter([0, 1]);
        expect([0, 0.2, 1].map(fractional)).toEqual(['0.0', '0.2', '1.0']);
        const negative = tickFormatter([-10, 10]);
        expect(negative(-5)).toBe('-5');
    });

    it('keeps ticks distinct on a narrow range of large values', () => {
        const narrow = tickFormatter([1000000, 1000500]);
        const labels = [1000000, 1000100, 1000200, 1000300, 1000400, 1000500].map(narrow);
        expect(new Set(labels).size).toBe(labels.length);
        const medium = tickFormatter([1000000, 1050000]);
        expect([1000000, 1010000, 1020000].map(medium)).toEqual(['1M', '1.01M', '1.02M']);
    });
});

describe('label fitting', () => {
    it('shows every label when they fit and skips when they do not', () => {
        expect(labelStep(100, 40)).toBe(1);
        expect(labelStep(30, 52)).toBe(2);
        expect(labelStep(10, 52)).toBe(6);
        expect(labelStep(0, 52)).toBe(1);
    });

    it('truncates with an ellipsis to a pixel width', () => {
        const measure = (text: string) => text.length * 10;
        expect(truncateToWidth('short', 100, measure)).toBe('short');
        expect(truncateToWidth('a very long label', 60, measure)).toBe('a ver…');
    });
});
