import { describe, it, expect, vi, afterEach } from 'vitest';
import { validateAppData } from '../../src/lib/validation-utility';
import { resolveDerivedDatasets } from '../../src/lib/dataset-utility';
import { pendingPlaceholder } from '../../src/lib/remote-dataset-utility';
import { ApplicationData, Dataset } from '../../src/lib/types';

const registry = { knownVisualTypes: ['table', 'checklist', 'pie'], datasetlessTypes: [] };

function salesDataset(): Dataset {
    return {
        id: 'sales',
        format: 'records',
        columns: ['region', 'amount'],
        dtypes: ['str', 'float'],
        data: [{ region: 'West', amount: 10 }, { region: 'East', amount: 20 }]
    };
}

function report(datasets: Record<string, Dataset>, ...visuals: any[]): ApplicationData {
    return {
        pages: [{ title: 'Page', rows: [{ type: 'layout', direction: 'row', children: visuals } as any] }],
        datasets
    };
}

/** Runs the validator and returns the warnings it logged. */
function warningsFor(data: ApplicationData, declarations?: Record<string, Dataset>): string[] {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    validateAppData(data, registry, declarations ? { declarations } : undefined);
    const messages = warn.mock.calls.map(call => String(call[0]));
    warn.mockRestore();
    return messages;
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('derived dataset declarations', () => {
    const declarations = (): Record<string, Dataset> => ({
        sales: salesDataset(),
        west: {
            source: 'sales',
            filter: { column: 'regoin', op: 'eq', value: 'West' }
        } as any,
        totals: {
            source: 'sales',
            aggregate: { groupBy: ['region'], aggregates: [{ column: 'amount', fn: 'total' }, { column: 'amuont', fn: 'sum' }] }
        } as any
    });

    it('validates filter and aggregate of derived datasets when the declarations are passed', () => {
        const declared = declarations();
        const resolved = resolveDerivedDatasets(declared);
        // The resolved entries no longer say how they were derived.
        expect(resolved.west.source).toBeUndefined();

        const messages = warningsFor(report(resolved), declared);

        expect(messages).toContainEqual(expect.stringContaining('dataset "west".filter: filter references column "regoin"'));
        expect(messages).toContainEqual(expect.stringContaining('dataset "totals".aggregate.aggregates[0]: unknown aggregate fn "total"'));
        expect(messages).toContainEqual(expect.stringContaining('dataset "totals".aggregate.aggregates[1]: column "amuont" is not in dataset "sales"'));
        messages.forEach(message => expect(message).toMatch(/^\[datalys2\] /));
    });

    it('checks a chained derived dataset against its resolved source columns', () => {
        const declared: Record<string, Dataset> = {
            sales: salesDataset(),
            byRegion: { source: 'sales', aggregate: { groupBy: ['region'], aggregates: [{ column: 'amount', fn: 'sum', as: 'total' }] } } as any,
            bigRegions: { source: 'byRegion', filter: { column: 'total', op: 'gt', value: 15 } } as any,
            typo: { source: 'byRegion', filter: { column: 'amount', op: 'gt', value: 15 } } as any
        };
        const messages = warningsFor(report(resolveDerivedDatasets(declared)), declared);

        expect(messages.filter(m => m.includes('"bigRegions"'))).toEqual([]);
        expect(messages).toContainEqual(expect.stringContaining('dataset "typo".filter: filter references column "amount"'));
    });

    it('reports a missing source', () => {
        const declared: Record<string, Dataset> = { orphan: { source: 'nope' } as any };
        const messages = warningsFor(report(resolveDerivedDatasets(declared)), declared);
        expect(messages).toContainEqual(expect.stringContaining('Dataset "orphan": source dataset "nope" not found.'));
    });

    it('does not mutate the declarations or the resolved datasets', () => {
        const declared = declarations();
        const resolved = resolveDerivedDatasets(declared);
        const before = [JSON.stringify(declared), JSON.stringify(resolved)];
        warningsFor(report(resolved), declared);
        expect([JSON.stringify(declared), JSON.stringify(resolved)]).toEqual(before);
    });
});

describe('formats on a visual with an aggregate', () => {
    const aggregate = { groupBy: ['region'], aggregates: [{ column: 'amount', fn: 'sum', as: 'total' }, { column: 'amount', fn: 'avg' }] };

    it('accepts columnFormats keyed by aggregate output names', () => {
        const messages = warningsFor(report({ sales: salesDataset() }, {
            type: 'table',
            datasetId: 'sales',
            aggregate,
            columnFormats: { total: 'currency', avg_amount: { format: 'number', digits: 1 }, region: 'number' }
        }));
        expect(messages).toEqual([]);
    });

    it('accepts conditionalFormats on aggregate output columns', () => {
        const messages = warningsFor(report({ sales: salesDataset() }, {
            type: 'table',
            datasetId: 'sales',
            aggregate,
            conditionalFormats: [
                { when: { column: 'total', op: 'gt', value: 100 }, style: 'success' },
                { when: { and: [{ column: 'total', op: 'gt', value: 1 }] }, columns: ['avg_amount'], style: 'info' }
            ]
        }));
        expect(messages).toEqual([]);
    });

    it('flags names that exist only before the aggregate, or nowhere', () => {
        const messages = warningsFor(report({ sales: salesDataset() }, {
            type: 'table',
            datasetId: 'sales',
            aggregate,
            columnFormats: { amount: 'currency', totl: 'currency' }
        }));
        expect(messages).toHaveLength(2);
        expect(messages[0]).toContain('columnFormats key "amount" is not a column of dataset "sales" (columns: region, total, avg_amount)');
        expect(messages[1]).toContain('columnFormats key "totl"');
    });

    it('accepts columnFormats keyed by a group-aggregate name', () => {
        const messages = warningsFor(report({ sales: salesDataset() }, {
            type: 'table',
            datasetId: 'sales',
            groupBy: 'region',
            groupAggregates: [{ column: 'amount', fn: 'sum', as: 'subtotal' }, { column: 'amount', fn: 'max' }],
            columnFormats: { subtotal: 'currency', max_amount: 'currency', amount: 'currency' }
        }));
        expect(messages).toEqual([]);
    });

    it('still flags unknown columns on a plain visual', () => {
        const messages = warningsFor(report({ sales: salesDataset() }, {
            type: 'table',
            datasetId: 'sales',
            columnFormats: { total: 'currency' },
            conditionalFormats: [{ when: { column: 'total', op: 'gt', value: 1 }, style: 'success' }]
        }));
        expect(messages).toHaveLength(3);
        expect(messages[0]).toContain('columnFormats key "total"');
        expect(messages[1]).toContain('filter references column "total"');
        expect(messages[2]).toContain('columns entry "total"');
    });
});

describe('datasets with an unknown schema', () => {
    it('skips column checks against a remote dataset whose fetch failed', () => {
        // What index.tsx substitutes for a failed remote dataset: no columns.
        const failed = pendingPlaceholder({ url: 'https://example.invalid/orders.json' } as any, 'orders');
        expect(failed.columns).toEqual([]);

        const declared: Record<string, Dataset> = {
            orders: { url: 'https://example.invalid/orders.json' } as any,
            open: { source: 'orders', filter: { column: 'status', op: 'eq', value: 'open' } } as any
        };
        const datasets = { orders: failed, open: pendingPlaceholder(declared.open, 'open') };

        const messages = warningsFor(report(datasets, {
            type: 'table',
            datasetId: 'orders',
            filter: { column: 'status', op: 'eq', value: 'open' },
            aggregate: { groupBy: ['region'], aggregates: [{ column: 'amount', fn: 'sum' }] },
            columnFormats: { sum_amount: 'currency' }
        }, {
            type: 'table',
            datasetId: 'orders',
            columns: ['region', 'amount'],
            columnFormats: { amount: 'currency' },
            conditionalFormats: [{ when: { column: 'amount', op: 'lt', value: 0 }, style: 'error' }]
        }), declared);

        expect(messages).toEqual([]);
    });

    it('still reports shape problems that need no schema', () => {
        const failed = pendingPlaceholder({ url: 'https://example.invalid/orders.json' } as any, 'orders');
        const messages = warningsFor(report({ orders: failed }, {
            type: 'table',
            datasetId: 'orders',
            filter: { column: 'status', op: 'equals', value: 'open' },
            columnFormats: { amount: 'money' }
        }));
        expect(messages).toHaveLength(2);
        expect(messages[0]).toContain('unknown filter op "equals"');
        expect(messages[1]).toContain('unknown format "money"');
    });
});
