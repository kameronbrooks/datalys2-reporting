import { describe, it, expect, vi, afterEach } from 'vitest';
import { fetchRemoteDataset } from '../../src/lib/remote-dataset-utility';
import { Dataset } from '../../src/lib/types';

/** Makes the next fetch() resolve with the given body. */
function respondWith(body: string): void {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { status: 200 })));
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('fetchRemoteDataset — CSV dtype inference', () => {
    it('infers each dtype from the first non-empty cell, not the first row', async () => {
        respondWith([
            'task,due,hours,done,note',
            'Write spec,,,,',
            'Review,2026-03-01,2.5,true,',
            'Ship,2026-03-05,4,false,'
        ].join('\n'));
        const decl = { id: 'tasks', url: 'https://example.invalid/tasks.csv', responseType: 'csv' } as Dataset;

        const dataset = await fetchRemoteDataset(decl);

        expect(dataset.columns).toEqual(['task', 'due', 'hours', 'done', 'note']);
        // `note` is empty in every row, so it stays a string column.
        expect(dataset.dtypes).toEqual(['str', 'datetime', 'float', 'bool', 'str']);
        expect(dataset.data[1].due.toISOString()).toBe('2026-03-01T00:00:00.000Z');
        expect(dataset.data[0].due).toBeNull();
    });

    it('keeps declared dtypes and leaves the declaration untouched', async () => {
        respondWith('task,due\nWrite spec,\nReview,2026-03-01\n');
        const decl = {
            id: 'tasks', url: 'https://example.invalid/tasks.csv', responseType: 'csv', dtypes: ['str', 'date']
        } as Dataset;
        const snapshot = JSON.stringify(decl);

        const dataset = await fetchRemoteDataset(decl);

        expect(dataset.dtypes).toEqual(['str', 'date']);
        expect(dataset).not.toBe(decl);
        expect(JSON.stringify(decl)).toBe(snapshot);
        expect(decl.data).toBeUndefined();
    });

    it('reads zone-less date-times as UTC', async () => {
        respondWith([
            'event,at',
            'start,2026-02-01T00:00:00',
            'end,2026-02-01T23:30',
            'zoned,2026-02-01T12:00:00-05:00',
            'day,2026-02-01'
        ].join('\n'));
        const decl = { id: 'events', url: 'https://example.invalid/events.csv', responseType: 'csv' } as Dataset;

        const dataset = await fetchRemoteDataset(decl);

        expect(dataset.data.map((r: any) => r.at.toISOString())).toEqual([
            '2026-02-01T00:00:00.000Z',
            '2026-02-01T23:30:00.000Z',
            '2026-02-01T17:00:00.000Z',
            '2026-02-01T00:00:00.000Z'
        ]);
    });
});

describe('fetchRemoteDataset — JSON rows dtype inference', () => {
    it('infers each dtype from the first non-empty cell', async () => {
        respondWith(JSON.stringify([
            { name: 'a', score: null, active: null },
            { name: 'b', score: 4.5, active: true }
        ]));
        const decl = { id: 'scores', url: 'https://example.invalid/scores.json' } as Dataset;

        const dataset = await fetchRemoteDataset(decl);

        expect(dataset.columns).toEqual(['name', 'score', 'active']);
        expect(dataset.dtypes).toEqual(['str', 'float', 'bool']);
    });
});
