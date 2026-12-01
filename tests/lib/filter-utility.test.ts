import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyFilter, rowMatches } from '../../src/lib/filter-utility';
import { Dataset } from '../../src/lib/types';

function makeDataset(): Dataset {
    return {
        id: 'sales',
        format: 'records',
        columns: ['region', 'amount'],
        dtypes: ['str', 'float'],
        data: [
            { region: 'West', amount: 10 },
            { region: 'East', amount: 20 },
            { region: 'North', amount: 30 }
        ]
    };
}

const regions = (dataset: Dataset) => dataset.data.map(r => r.region);

afterEach(() => {
    vi.restoreAllMocks();
});

describe('applyFilter — malformed filters never throw', () => {
    it('skips an "in" condition whose "values" is not an array, warning once', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const filter: any = { column: 'region', op: 'in', values: 'West' };

        const result = applyFilter(makeDataset(), filter);

        // Condition not applied: every row is kept.
        expect(regions(result)).toEqual(['West', 'East', 'North']);
        // One warning for the filter, not one per row.
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toMatch(/^\[datalys2\] /);
        expect(warn.mock.calls[0][0]).toContain('"values"');

        // Evaluating the same filter again stays quiet.
        applyFilter(makeDataset(), filter);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('skips a "nin" condition whose "values" is not an array', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const filter: any = { column: 'amount', op: 'nin', values: 10 };
        expect(regions(applyFilter(makeDataset(), filter))).toEqual(['West', 'East', 'North']);
    });

    it('skips null members of an "and" group, warning once', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const filter: any = { and: [null] };

        expect(regions(applyFilter(makeDataset(), filter))).toEqual(['West', 'East', 'North']);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn.mock.calls[0][0]).toMatch(/^\[datalys2\] /);
    });

    it('still applies the valid members of a group', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const valid = { column: 'amount', op: 'gt', value: 15 };

        expect(regions(applyFilter(makeDataset(), { and: [null, valid] } as any))).toEqual(['East', 'North']);
        // A skipped member must not make an "or" match everything.
        expect(regions(applyFilter(makeDataset(), { or: [null, valid] } as any))).toEqual(['East', 'North']);
        expect(regions(applyFilter(makeDataset(), { or: [undefined] } as any))).toEqual(['West', 'East', 'North']);
    });

    it('skips a "not" around a malformed condition instead of inverting it', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const filter: any = { not: { column: 'region', op: 'in', values: { a: 1 } } };
        expect(regions(applyFilter(makeDataset(), filter))).toEqual(['West', 'East', 'North']);
    });

    it('does not throw from rowMatches either', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const dataset = makeDataset();
        expect(() => rowMatches(dataset.data[0], null as any, dataset)).not.toThrow();
        expect(() => rowMatches(dataset.data[0], { and: 'x', not: { column: 'region', op: 'eq', value: 'West' } } as any, dataset)).not.toThrow();
    });
});

describe('applyFilter — well-formed filters are unchanged', () => {
    it('applies in / nin with a values list, an array value, or a scalar value', () => {
        expect(regions(applyFilter(makeDataset(), { column: 'region', op: 'in', values: ['West', 'North'] }))).toEqual(['West', 'North']);
        expect(regions(applyFilter(makeDataset(), { column: 'region', op: 'in', value: ['East'] }))).toEqual(['East']);
        expect(regions(applyFilter(makeDataset(), { column: 'region', op: 'in', value: 'West' }))).toEqual(['West']);
        expect(regions(applyFilter(makeDataset(), { column: 'region', op: 'nin', values: ['West'] }))).toEqual(['East', 'North']);
    });

    it('applies and / or / not groups', () => {
        const big = { column: 'amount', op: 'gte', value: 20 } as const;
        const west = { column: 'region', op: 'eq', value: 'West' } as const;
        expect(regions(applyFilter(makeDataset(), { and: [big, { not: west }] }))).toEqual(['East', 'North']);
        expect(regions(applyFilter(makeDataset(), { or: [big, west] }))).toEqual(['West', 'East', 'North']);
        expect(regions(applyFilter(makeDataset(), { not: big }))).toEqual(['West']);
        expect(regions(applyFilter(makeDataset(), { and: [] }))).toEqual(['West', 'East', 'North']);
        expect(regions(applyFilter(makeDataset(), { or: [] }))).toEqual([]);
    });

    it('treats an unknown op as matching nothing, warning once', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(regions(applyFilter(makeDataset(), { column: 'region', op: 'equals', value: 'West' } as any))).toEqual([]);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('does not mutate the dataset or the filter', () => {
        const dataset = makeDataset();
        const snapshot = JSON.stringify(dataset);
        const filter: any = { and: [null, { column: 'region', op: 'in', values: 'West' }] };
        const filterSnapshot = JSON.stringify(filter);
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        const result = applyFilter(dataset, filter);

        expect(result).not.toBe(dataset);
        expect(JSON.stringify(dataset)).toBe(snapshot);
        expect(JSON.stringify(filter)).toBe(filterSnapshot);
    });
});
