import { describe, it, expect } from 'vitest';
import { compareValues, multiSort } from '../../src/lib/sort-utility';

describe('multiSort — empty values', () => {
    const rows = [{ a: null }, { a: 1 }, { a: 3 }, { a: '' }, { a: undefined }, { a: 2 }];

    it('puts null/undefined/empty last when ascending', () => {
        expect(multiSort(rows, [{ key: 'a', direction: 'asc' }]).map(r => r.a))
            .toEqual([1, 2, 3, null, '', undefined]);
    });

    it('puts null/undefined/empty last when descending', () => {
        expect(multiSort(rows, [{ key: 'a', direction: 'desc' }]).map(r => r.a))
            .toEqual([3, 2, 1, null, '', undefined]);
    });

    it('falls through to the next key when both values are empty', () => {
        const data = [
            { a: null, b: 1 },
            { a: 5, b: 0 },
            { a: undefined, b: 3 },
            { a: '', b: 2 }
        ];
        const sorted = multiSort(data, [{ key: 'a', direction: 'desc' }, { key: 'b', direction: 'desc' }]);
        expect(sorted.map(r => r.b)).toEqual([0, 3, 2, 1]);
    });

    it('does not mutate the input array', () => {
        const before = [...rows];
        multiSort(rows, [{ key: 'a', direction: 'desc' }]);
        expect(rows).toEqual(before);
    });
});

describe('compareValues — mixed columns', () => {
    // Midday UTC keeps the local weekday the same in every timezone: the old
    // comparison fell back to the Date's toString ("Thu Jan 01 ..."), so a
    // string could sort between two dates depending on their weekday.
    const thursday = new Date('2026-01-01T12:00:00Z');
    const monday = new Date('2026-01-05T12:00:00Z');

    it('orders every valid date before every unparseable string', () => {
        for (const text of ['Pending', 'n/a', 'TBD', 'a', 'z']) {
            expect(compareValues(thursday, text)).toBeLessThan(0);
            expect(compareValues(monday, text)).toBeLessThan(0);
            expect(compareValues(text, thursday)).toBeGreaterThan(0);
            expect(compareValues(text, monday)).toBeGreaterThan(0);
        }
    });

    it('gives the same order whatever order the rows start in', () => {
        const values = [thursday, 'Pending', monday, 'n/a', 'TBD'];
        const expected = [thursday, monday, 'n/a', 'Pending', 'TBD'];
        const permutations: any[][] = [
            [0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [1, 0, 3, 2, 4], [2, 4, 0, 1, 3], [3, 2, 4, 0, 1], [1, 2, 0, 4, 3]
        ].map(order => order.map(i => values[i]));
        for (const permutation of permutations) {
            const sorted = multiSort(permutation.map(v => ({ v })), [{ key: 'v', direction: 'asc', dtype: 'date' }]);
            expect(sorted.map(r => r.v)).toEqual(expected);
        }
    });

    it('is transitive for numeric-looking and plain strings', () => {
        // "1e1" (= 10), "5x" and "9" formed a cycle when each pair chose its
        // own comparison: 9 < 1e1 numerically, 1e1 < 5x and 5x < 9 as text.
        const values = ['1e1', '5x', '9'];
        const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
        const results = orders.map(order =>
            multiSort(order.map(i => ({ v: values[i] })), [{ key: 'v', direction: 'asc' }]).map(r => r.v));
        results.forEach(result => expect(result).toEqual(['9', '1e1', '5x']));
    });

    it('keeps the existing same-type comparisons', () => {
        expect(compareValues(monday, thursday)).toBeGreaterThan(0);
        expect(compareValues(2, 10)).toBeLessThan(0);
        expect(compareValues('2', '10')).toBeLessThan(0);
        expect(compareValues(false, true)).toBeLessThan(0);
        expect(compareValues('item2', 'item10')).toBeLessThan(0);
        expect(compareValues('apple', 'Apple')).toBe(0);
    });

    it('keeps equal rows in their original order (stable)', () => {
        const data = [{ k: 'b', n: 1 }, { k: 'a', n: 2 }, { k: 'b', n: 3 }, { k: 'a', n: 4 }];
        expect(multiSort(data, [{ key: 'k', direction: 'desc' }]).map(r => r.n)).toEqual([1, 3, 2, 4]);
    });
});
