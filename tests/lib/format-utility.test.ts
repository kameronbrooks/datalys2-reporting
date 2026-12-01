import { describe, it, expect } from 'vitest';
import { formatValue } from '../../src/lib/format-utility';

// Separators depend on the runtime locale, so the assertions accept either
// "." or "," where a separator appears.

describe('formatValue — number', () => {
    it('keeps up to 4 decimals when no digits are given', () => {
        expect(formatValue(1.23456, { format: 'number' })).toMatch(/^1[.,]2346$/);
        expect(formatValue(0.1234, { format: 'number' })).toMatch(/^0[.,]1234$/);
        expect(formatValue('2.71828', { format: 'number' })).toMatch(/^2[.,]7183$/);
    });

    it('does not pad short values', () => {
        expect(formatValue(1234.5, { format: 'number' })).toMatch(/^1[.,\s  ]?234[.,]5$/);
        expect(formatValue(42, { format: 'number' })).toBe('42');
    });

    it('uses exactly `digits` decimals when given', () => {
        expect(formatValue(1.23456, { format: 'number', digits: 2 })).toMatch(/^1[.,]23$/);
    });
});

describe('formatValue — values that are not numbers', () => {
    const date = new Date('2026-02-01T00:00:00Z');

    it.each(['number', 'currency', 'percent', 'hms'] as const)('prints a Date as a date under %s', format => {
        expect(formatValue(date, { format })).toBe('2026-02-01');
    });

    it.each(['number', 'currency', 'percent', 'hms'] as const)('leaves a whitespace-only string alone under %s', format => {
        expect(formatValue('   ', { format })).toBe('   ');
    });

    it('still formats real zeros and numeric strings', () => {
        expect(formatValue(0, { format: 'number' })).toBe('0');
        expect(formatValue(' 7 ', { format: 'number' })).toBe('7');
        expect(formatValue(-90, { format: 'currency' })).toMatch(/^-\$90[.,]00$/);
        expect(formatValue(3725, { format: 'hms' })).toBe('01:02:05');
    });

    it('renders empty values as an empty string and other text as-is', () => {
        expect(formatValue(null, { format: 'number' })).toBe('');
        expect(formatValue('', { format: 'currency' })).toBe('');
        expect(formatValue('n/a', { format: 'percent' })).toBe('n/a');
    });
});

describe('formatValue — date', () => {
    it('reads zone-less date-time strings as UTC', () => {
        expect(formatValue('2026-02-01T23:30:00', { format: 'date' })).toBe('2026-02-01');
        expect(formatValue('2026-02-01T00:30:00', { format: 'date' })).toBe('2026-02-01');
    });

    it('keeps accepting dates, date-only strings and timestamps', () => {
        expect(formatValue(new Date('2026-06-01T00:00:00Z'), { format: 'date' })).toBe('2026-06-01');
        expect(formatValue('2026-06-01', { format: 'date' })).toBe('2026-06-01');
        expect(formatValue(Date.UTC(2026, 5, 1), { format: 'date' })).toBe('2026-06-01');
        expect(formatValue('soon', { format: 'date' })).toBe('soon');
    });
});
