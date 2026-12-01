import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderTemplate, TemplateContext } from '../../src/lib/template-utility';
import { Dataset } from '../../src/lib/types';

const emptyCtx: TemplateContext = { datasets: {} };

afterEach(() => {
    vi.restoreAllMocks();
});

describe('renderTemplate — dates', () => {
    const ctx: TemplateContext = {
        datasets: {},
        row: {
            orderDate: new Date('2026-02-01T00:00:00Z'),
            shippedAt: new Date('2026-02-01T14:30:05Z')
        }
    };

    it('prints a date-only value as YYYY-MM-DD, not as quoted JSON', () => {
        expect(renderTemplate('Ordered {{ row.orderDate }}', ctx)).toBe('Ordered 2026-02-01');
        expect(renderTemplate({ expr: 'row.orderDate' }, ctx)).toBe('2026-02-01');
    });

    it('adds the UTC time when it is not midnight', () => {
        expect(renderTemplate('{{ row.shippedAt }}', ctx)).toBe('2026-02-01 14:30:05');
    });

    it('still renders other values as before', () => {
        expect(renderTemplate('{{ 1 + 1 }}|{{ true }}|{{ null }}|{{ "a" }}|{{ [1, 2] }}|{{ ({ a: 1 }) }}', emptyCtx))
            .toBe('2|true||a|[1,2]|{"a":1}');
    });
});

describe('renderTemplate — formatCurrency', () => {
    // The decimal separator depends on the runtime locale.
    it('puts the minus sign before the symbol', () => {
        expect(renderTemplate('{{ formatCurrency(-90) }}', emptyCtx)).toMatch(/^-\$90[.,]00$/);
        expect(renderTemplate('{{ formatCurrency(-1.5, "€", 1) }}', emptyCtx)).toMatch(/^-€1[.,]5$/);
    });

    it('formats positive values as before', () => {
        expect(renderTemplate('{{ formatCurrency(90) }}', emptyCtx)).toMatch(/^\$90[.,]00$/);
        expect(renderTemplate('{{ formatCurrency("abc") }}', emptyCtx)).toBe('');
    });
});

describe('renderTemplate — placeholders containing "}}"', () => {
    it('evaluates an expression with a nested object literal', () => {
        expect(renderTemplate('{{ ({a:{b:1}}).a.b }}', emptyCtx)).toBe('1');
        expect(renderTemplate('x {{ ({a:{b:{c:2}}}).a.b.c }} y {{ 1 + 1 }} z', emptyCtx)).toBe('x 2 y 2 z');
    });

    it('evaluates an expression with "}}" inside a string', () => {
        expect(renderTemplate('{{ "a}}b" }}!', emptyCtx)).toBe('a}}b!');
    });

    it('keeps ordinary templates unchanged', () => {
        expect(renderTemplate('{{ 1 }} and {{ 2 }}', emptyCtx)).toBe('1 and 2');
        expect(renderTemplate('no placeholders', emptyCtx)).toBe('no placeholders');
        expect(renderTemplate('{{ }}|{{}}', emptyCtx)).toBe('|');
        expect(renderTemplate('open {{ 1 + 1', emptyCtx)).toBe('open {{ 1 + 1');
        expect(renderTemplate('a }} b {{ 3 }}', emptyCtx)).toBe('a }} b 3');
    });

    it('renders a broken placeholder as empty and carries on', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(renderTemplate('{{ 1 + }} b {{ 2 }}', emptyCtx)).toBe(' b 2');
        expect(renderTemplate('{{ missing.value }} c', emptyCtx)).toBe(' c');
        expect(warn).toHaveBeenCalledTimes(2);
        expect(warn.mock.calls[0][0]).toBe('Failed to evaluate template expression');
    });
});

describe('renderTemplate — min / max helpers on very large columns', () => {
    const ROWS = 500000;
    const big: Dataset = {
        id: 'big',
        format: 'table',
        columns: ['value'],
        dtypes: ['float'],
        data: Array.from({ length: ROWS }, (_, i) => [(i * 7919) % ROWS])
    };
    const ctx: TemplateContext = { datasets: { big } };

    it('computes min and max without overflowing the argument limit', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        expect(renderTemplate("{{ min('big', 'value') }}..{{ max('big', 'value') }}", ctx)).toBe(`0..${ROWS - 1}`);
        expect(warn).not.toHaveBeenCalled();
    });
});
