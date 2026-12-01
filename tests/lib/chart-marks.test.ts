import { describe, it, expect } from 'vitest';
import { barPath, barSlots } from '../../src/components/visuals/chart/Bar';
import { chartTheme } from '../../src/components/visuals/chart/chart-theme';
import { DEFAULT_SERIES_COLOR, DEFAULT_SERIES_COLORS, getColor, seriesColors } from '../../src/lib/color-utility';
import { numericColumnSet } from '../../src/components/visuals/Table';
import type { Dataset } from '../../src/lib/types';

describe('barPath', () => {
    it('is a plain rectangle when no end is rounded', () => {
        expect(barPath(10, 20, 30, 40, 'none')).toBe('M10,20H40V60H10Z');
    });

    it('rounds only the top of a bar that rises from the baseline', () => {
        const path = barPath(0, 0, 20, 50, 'top', 4);
        // Starts and ends square on the baseline (y = 50), with two arcs at the top.
        expect(path.startsWith('M0,50V4')).toBe(true);
        expect(path.endsWith('V50Z')).toBe(true);
        expect(path.match(/A4,4/g)).toHaveLength(2);
    });

    it('rounds only the bottom of a bar that hangs below the baseline', () => {
        const path = barPath(0, 0, 20, 50, 'bottom', 4);
        expect(path.startsWith('M0,0H20V46')).toBe(true);
        expect(path.match(/A4,4/g)).toHaveLength(2);
    });

    it('shrinks the radius to fit a thin or short bar', () => {
        expect(barPath(0, 0, 4, 50, 'top', 4)).toContain('A2,2');
        expect(barPath(0, 0, 20, 1, 'top', 4)).toContain('A1,1');
        // Nothing to round: no arcs, no NaN.
        expect(barPath(0, 0, 0, 0, 'top', 4)).toBe('M0,0H0V0H0Z');
    });
});

describe('barSlots', () => {
    it('splits a band between bars with a gap, filling it when the bars are under the cap', () => {
        const slots = barSlots(62, 2);
        expect(slots.barWidth).toBe(30);
        expect(slots.offset(0)).toBe(0);
        expect(slots.offset(1)).toBe(30 + chartTheme.barGap);
    });

    it('caps the bar width and centres the group in a wide band', () => {
        const slots = barSlots(400, 1);
        expect(slots.barWidth).toBe(chartTheme.maxBarWidth);
        expect(slots.offset(0)).toBe((400 - chartTheme.maxBarWidth) / 2);
    });

    it('drops the gap when the bars are too thin to spare it', () => {
        const slots = barSlots(6, 3);
        expect(slots.barWidth).toBe(2);
        expect(slots.offset(2)).toBe(4);
    });

    it('is safe for an empty or collapsed band', () => {
        expect(barSlots(0, 3).barWidth).toBe(0);
        expect(barSlots(100, 0).barWidth).toBe(0);
    });
});

describe('default series colors', () => {
    it('uses the configured colors when there are any', () => {
        expect(seriesColors(['red', 'blue'])).toEqual(['red', 'blue']);
        expect(seriesColors('Tableau10')).toHaveLength(10);
    });

    it('falls back to the theme variables, each with a literal fallback', () => {
        const colors = seriesColors(undefined);
        expect(colors).toEqual([...DEFAULT_SERIES_COLORS]);
        expect(colors).toHaveLength(8);
        for (const [index, color] of colors.entries()) {
            expect(color).toMatch(new RegExp(`^var\\(--dl2-series-${index + 1}, #[0-9a-f]{6}\\)$`));
        }
    });

    it('gives single-series marks the first series color', () => {
        expect(getColor([], 3)).toBe(DEFAULT_SERIES_COLOR);
        expect(getColor(['red', 'blue'], 3)).toBe('blue');
    });
});

describe('numericColumnSet', () => {
    const dataset = (dtypes: string[]): Dataset =>
        ({ id: 'd', columns: ['a', 'b', 'c'], dtypes, format: 'table', data: [] } as unknown as Dataset);
    const records = [
        { a: 1, b: 'x', c: '10' },
        { a: null, b: 'y', c: '20' },
        { a: 3, b: 'z', c: '' }
    ];

    it('follows a number, currency or percent format, and never a date format', () => {
        const numeric = numericColumnSet(['a', 'b', 'c'], undefined, records, {
            b: { format: 'currency' } as any,
            a: { format: 'date' } as any
        });
        expect([...numeric]).toEqual(['b']);
    });

    it('follows the declared column type', () => {
        const numeric = numericColumnSet(['a', 'b', 'c'], dataset(['str', 'float', 'int']), records, {});
        expect([...numeric].sort()).toEqual(['b', 'c']);
    });

    it('otherwise looks at the values: every non-empty value must be a number', () => {
        const numeric = numericColumnSet(['a', 'b', 'c'], undefined, records, {});
        // "c" holds numeric-looking strings, which are text.
        expect([...numeric]).toEqual(['a']);
    });

    it('does not call an empty column numeric', () => {
        expect(numericColumnSet(['a'], undefined, [{ a: null }, { a: '' }], {}).size).toBe(0);
    });
});
