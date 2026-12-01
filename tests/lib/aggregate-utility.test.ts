import { describe, it, expect } from 'vitest';
import { aggregateDataset, computeAggregates } from '../../src/lib/aggregate-utility';
import { Dataset } from '../../src/lib/types';

describe('min / max on very large columns', () => {
    // Far beyond the number of arguments an engine accepts in one call.
    const ROWS = 500000;
    const dataset: Dataset = {
        id: 'big',
        format: 'table',
        columns: ['group', 'value'],
        dtypes: ['str', 'float'],
        data: Array.from({ length: ROWS }, (_, i) => ['all', (i * 7919) % ROWS])
    };

    it('computes min and max without overflowing the argument limit', () => {
        const result = computeAggregates(dataset.data, [
            { column: 'value', fn: 'min', as: 'lo' },
            { column: 'value', fn: 'max', as: 'hi' }
        ], dataset);
        expect(result).toEqual({ lo: 0, hi: ROWS - 1 });
    });

    it('aggregates a large group through aggregateDataset', () => {
        const result = aggregateDataset(dataset, {
            groupBy: ['group'],
            aggregates: [{ column: 'value', fn: 'max' }, { column: 'value', fn: 'min' }]
        });
        expect(result.data).toEqual([{ group: 'all', max_value: ROWS - 1, min_value: 0 }]);
        // The input dataset is left as it was.
        expect(dataset.data).toHaveLength(ROWS);
        expect(dataset.columns).toEqual(['group', 'value']);
    });
});

describe('min / max semantics', () => {
    const dataset: Dataset = {
        id: 'd',
        format: 'records',
        columns: ['when', 'n'],
        dtypes: ['date', 'float'],
        data: [
            { when: new Date('2026-03-01T00:00:00Z'), n: 5 },
            { when: null, n: null },
            { when: new Date('2026-01-01T00:00:00Z'), n: -2 },
            { when: new Date('2026-02-01T00:00:00Z'), n: 'x' }
        ]
    };

    it('ignores empty and non-numeric values', () => {
        const result = computeAggregates(dataset.data, [
            { column: 'n', fn: 'min' }, { column: 'n', fn: 'max' }
        ], dataset);
        expect(result).toEqual({ min_n: -2, max_n: 5 });
    });

    it('keeps min/max of a date column as dates', () => {
        const result = computeAggregates(dataset.data, [
            { column: 'when', fn: 'min' }, { column: 'when', fn: 'max' }
        ], dataset);
        expect(result.min_when.toISOString()).toBe('2026-01-01T00:00:00.000Z');
        expect(result.max_when.toISOString()).toBe('2026-03-01T00:00:00.000Z');
    });

    it('returns null when there is nothing to aggregate', () => {
        expect(computeAggregates([{ n: null }], [{ column: 'n', fn: 'max' }], dataset)).toEqual({ max_n: null });
    });
});
