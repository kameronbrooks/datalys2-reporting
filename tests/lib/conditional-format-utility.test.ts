import { describe, it, expect, vi, afterEach } from 'vitest';
import { evaluateConditionalFormats } from '../../src/lib/conditional-format-utility';
import { Dataset } from '../../src/lib/types';

const dataset: Dataset = {
    id: 'sales',
    format: 'records',
    columns: ['region', 'amount'],
    dtypes: ['str', 'float'],
    data: [{ region: 'West', amount: 10 }, { region: 'East', amount: 20 }]
};

afterEach(() => {
    vi.restoreAllMocks();
});

describe('evaluateConditionalFormats — malformed "when"', () => {
    it('styles nothing (and does not throw) when the condition cannot be applied', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const rules: any[] = [
            { when: { column: 'region', op: 'in', values: 'West' }, style: 'error' },
            { when: { and: [null] }, target: 'row', style: 'muted' }
        ];

        for (const row of dataset.data) {
            expect(evaluateConditionalFormats(row, rules, dataset)).toBeNull();
        }
        // One warning per problem, not one per row.
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it('does not let a malformed rule shadow a later valid rule', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const rules: any[] = [
            { when: { column: 'amount', op: 'nin', values: 5 }, columns: ['amount'], style: 'error' },
            { when: { column: 'amount', op: 'gt', value: 15 }, style: 'success' }
        ];

        expect(evaluateConditionalFormats(dataset.data[0], rules, dataset)).toBeNull();
        expect(evaluateConditionalFormats(dataset.data[1], rules, dataset))
            .toEqual({ cells: { amount: { className: 'dl2-cf-success', style: undefined } } });
    });

    it('still applies the valid part of a compound condition', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const rules: any[] = [
            { when: { and: [undefined, { column: 'region', op: 'eq', value: 'West' }] }, target: 'row', style: 'info' }
        ];

        expect(evaluateConditionalFormats(dataset.data[0], rules, dataset))
            .toEqual({ row: { className: 'dl2-cf-info', style: undefined }, cells: {} });
        expect(evaluateConditionalFormats(dataset.data[1], rules, dataset)).toBeNull();
    });
});
