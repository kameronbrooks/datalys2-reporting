import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type StateModule = typeof import('../../src/lib/state-persistence');

/** A minimal in-memory stand-in for window.localStorage. */
function createStorage(initial: Record<string, string> = {}): Storage {
    const items = new Map<string, string>(Object.entries(initial));
    return {
        get length() { return items.size; },
        key: (index: number) => Array.from(items.keys())[index] ?? null,
        getItem: (key: string) => (items.has(key) ? items.get(key)! : null),
        setItem: (key: string, value: string) => { items.set(key, String(value)); },
        removeItem: (key: string) => { items.delete(key); },
        clear: () => items.clear()
    } as Storage;
}

let storage: Storage;

/**
 * Loads a fresh copy of the module as it would run inside a report with the
 * given title (the namespace is cached per page load). All reports share
 * `storage`, as reports on one origin do.
 */
async function openReport(title: string): Promise<StateModule> {
    vi.resetModules();
    vi.stubGlobal('document', { title, querySelector: () => null });
    vi.stubGlobal('location', { pathname: '/report.html' });
    vi.stubGlobal('window', { localStorage: storage, dispatchEvent: () => true });
    return import('../../src/lib/state-persistence');
}

const keys = () => Array.from({ length: storage.length }, (_, i) => storage.key(i)!);

beforeEach(() => {
    storage = createStorage();
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('report namespaces that are a prefix of one another', () => {
    it('does not see or clear the state of "Sales: EMEA" from "Sales"', async () => {
        const emea = await openReport('Sales: EMEA');
        emea.saveVisualState('orders', { sortKeys: ['amount'] });
        expect(emea.hasReportState()).toBe(true);

        const sales = await openReport('Sales');
        expect(sales.hasReportState()).toBe(false);
        expect(sales.loadVisualState('orders')).toBeNull();
        expect(sales.clearReportState()).toBe(0);

        const emeaAgain = await openReport('Sales: EMEA');
        expect(emeaAgain.loadVisualState('orders')).toEqual({ sortKeys: ['amount'] });
    });

    it('clears only its own state', async () => {
        const sales = await openReport('Sales');
        sales.saveVisualState('orders', { a: 1 });
        sales.saveVisualState(' EMEA:orders', { a: 2 });
        const emea = await openReport('Sales: EMEA');
        emea.saveVisualState('orders', { b: 1 });

        const salesAgain = await openReport('Sales');
        expect(salesAgain.clearReportState()).toBe(2);
        expect(salesAgain.hasReportState()).toBe(false);

        const emeaAgain = await openReport('Sales: EMEA');
        expect(emeaAgain.hasReportState()).toBe(true);
        expect(emeaAgain.loadVisualState('orders')).toEqual({ b: 1 });
    });

    it('keeps visual ids containing ":" apart from namespaces containing ":"', async () => {
        const a = await openReport('A');
        a.saveVisualState('B:c', { from: 'A' });
        const ab = await openReport('A:B');
        expect(ab.loadVisualState('c')).toBeNull();
        ab.saveVisualState('c', { from: 'A:B' });

        const aAgain = await openReport('A');
        expect(aAgain.loadVisualState('B:c')).toEqual({ from: 'A' });
    });
});

describe('state saved under the legacy key format', () => {
    it('is not wiped or counted by a report whose name is a prefix', async () => {
        storage = createStorage({ 'dl2state:Sales: EMEA:orders': JSON.stringify({ sortKeys: ['amount'] }) });

        const sales = await openReport('Sales');
        expect(sales.hasReportState()).toBe(false);
        expect(sales.clearReportState()).toBe(0);
        expect(storage.getItem('dl2state:Sales: EMEA:orders')).not.toBeNull();

        const emea = await openReport('Sales: EMEA');
        expect(emea.loadVisualState('orders')).toEqual({ sortKeys: ['amount'] });
    });

    it('still loads, and counts as saved state', async () => {
        storage = createStorage({ 'dl2state:Orders:table': JSON.stringify({ hiddenCols: ['id'] }) });
        const report = await openReport('Orders');
        expect(report.loadVisualState('table')).toEqual({ hiddenCols: ['id'] });
        expect(report.hasReportState()).toBe(true);
    });

    it('moves to the new key format on the next save', async () => {
        storage = createStorage({ 'dl2state:Orders:table': JSON.stringify({ hiddenCols: ['id'] }) });
        const report = await openReport('Orders');
        report.saveVisualState('table', { hiddenCols: [] });

        expect(storage.getItem('dl2state:Orders:table')).toBeNull();
        expect(keys()).toHaveLength(1);
        expect(report.loadVisualState('table')).toEqual({ hiddenCols: [] });
    });

    it('is removed by a per-visual reset', async () => {
        storage = createStorage({ 'dl2state:Orders:table': JSON.stringify({ hiddenCols: ['id'] }) });
        const report = await openReport('Orders');
        report.clearVisualState('table');
        expect(report.loadVisualState('table')).toBeNull();
        expect(report.hasReportState()).toBe(false);
    });

    it('is discarded by a report reset, including visuals that have not loaded yet', async () => {
        storage = createStorage({
            'dl2state:Orders:table': JSON.stringify({ hiddenCols: ['id'] }),
            'dl2state:Orders:tabs': JSON.stringify({ activeTab: 2 })
        });
        const report = await openReport('Orders');
        report.saveVisualState('table', { hiddenCols: [] });

        // One new-format entry removed, one legacy entry discarded.
        expect(report.clearReportState()).toBe(2);
        expect(report.hasReportState()).toBe(false);

        const reloaded = await openReport('Orders');
        expect(reloaded.loadVisualState('table')).toBeNull();
        expect(reloaded.loadVisualState('tabs')).toBeNull();
        expect(reloaded.hasReportState()).toBe(false);

        // New state saved after the reset works normally.
        reloaded.saveVisualState('tabs', { activeTab: 1 });
        expect(reloaded.loadVisualState('tabs')).toEqual({ activeTab: 1 });
        expect(reloaded.hasReportState()).toBe(true);
    });
});
