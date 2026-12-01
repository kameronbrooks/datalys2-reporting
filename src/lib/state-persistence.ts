/**
 * Persistent per-visual view state, stored in the browser's localStorage.
 *
 * Runtime changes a user makes to a visual (hidden columns, sorting,
 * grouping, active tab, ...) are saved under a key scoped to this report and
 * the visual's `id`, and restored on the next load. Each visual offers a
 * "Reset view" action, and the report headbar offers a reset for the whole
 * report.
 *
 * The report is identified by (first match wins):
 * 1. <meta name="report-id" content="...">
 * 2. document.title
 * 3. location.pathname
 */

/**
 * Storage keys are `dl2state2:<escaped namespace>:<visual id>`. The namespace
 * has its ':' escaped, so the first ':' after the prefix always ends it and
 * one report's keys can never be mistaken for another's ("Sales" versus
 * "Sales: EMEA").
 */
const PREFIX = 'dl2state2';

/**
 * Keys written before the namespace was escaped: `dl2state:<namespace>:<visual id>`.
 * A namespace containing ':' makes these ambiguous, so they are only ever
 * loaded or removed by exact key — never removed by prefix. See clearReportState.
 */
const LEGACY_PREFIX = 'dl2state';

/** Marks a report whose legacy keys were discarded by clearReportState. */
const LEGACY_CLEARED_PREFIX = 'dl2state2-legacy-cleared';

/** Window event fired whenever saved view state changes in this tab. */
export const STATE_CHANGED_EVENT = 'dl2-state-changed';

function notifyStateChanged(): void {
    try {
        window.dispatchEvent(new Event(STATE_CHANGED_EVENT));
    } catch {
        // ignore
    }
}

let cachedReportKey: string | null = null;

/** The storage namespace for this report. */
export function getReportKey(): string {
    if (cachedReportKey !== null) return cachedReportKey;
    const meta = document.querySelector('meta[name="report-id"]')?.getAttribute('content');
    const raw = meta || document.title || location.pathname || 'report';
    cachedReportKey = raw.trim().slice(0, 120);
    return cachedReportKey;
}

/** The report namespace with '%' and ':' escaped, so it contains no ':'. */
function escapedReportKey(): string {
    return getReportKey().replace(/[%:]/g, ch => (ch === '%' ? '%25' : '%3A'));
}

/** Key prefix shared by every saved state of this report (and of no other report). */
function reportPrefix(): string {
    return `${PREFIX}:${escapedReportKey()}:`;
}

function storageKey(visualId: string): string {
    return `${reportPrefix()}${visualId}`;
}

function legacyStorageKey(visualId: string): string {
    return `${LEGACY_PREFIX}:${getReportKey()}:${visualId}`;
}

function legacyClearedKey(): string {
    return `${LEGACY_CLEARED_PREFIX}:${escapedReportKey()}`;
}

/**
 * Looks for legacy-format keys under this report's namespace (none once they
 * were discarded by clearReportState).
 * - `any`: at least one key starts with the legacy prefix. It may belong to a
 *   report with a longer namespace ("Sales: EMEA" when this one is "Sales").
 * - `own`: how many of them have no further ':' after the prefix, which a
 *   longer namespace would leave — these are this report's.
 */
function scanLegacyKeys(storage: Storage): { any: boolean; own: number } {
    const result = { any: false, own: 0 };
    if (storage.getItem(legacyClearedKey()) !== null) return result;
    const prefix = `${LEGACY_PREFIX}:${getReportKey()}:`;
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (!key || !key.startsWith(prefix)) continue;
        result.any = true;
        if (!key.slice(prefix.length).includes(':')) result.own++;
    }
    return result;
}

function getStorage(): Storage | null {
    try {
        // Touch localStorage — throws in some privacy modes.
        const storage = window.localStorage;
        return storage;
    } catch {
        return null;
    }
}

/**
 * Loads the saved view state for a visual.
 * @returns The saved state object, or null when none exists (or storage is unavailable).
 */
export function loadVisualState<T = Record<string, any>>(visualId: string): T | null {
    const storage = getStorage();
    if (!storage || !visualId) return null;
    try {
        let raw = storage.getItem(storageKey(visualId));
        // State saved under the legacy key format still loads, until the
        // visual saves again or the report is reset.
        if (raw === null && storage.getItem(legacyClearedKey()) === null) {
            raw = storage.getItem(legacyStorageKey(visualId));
        }
        return raw ? JSON.parse(raw) as T : null;
    } catch {
        return null;
    }
}

/**
 * Saves the view state for a visual (merged replace — pass the full state).
 */
export function saveVisualState(visualId: string, state: Record<string, any>): void {
    const storage = getStorage();
    if (!storage || !visualId) return;
    try {
        storage.setItem(storageKey(visualId), JSON.stringify(state));
        storage.removeItem(legacyStorageKey(visualId));
        notifyStateChanged();
    } catch {
        // Quota exceeded or serialization issue — persistence is best-effort.
    }
}

/**
 * Removes the saved view state for one visual.
 */
export function clearVisualState(visualId: string): void {
    const storage = getStorage();
    if (!storage || !visualId) return;
    try {
        storage.removeItem(storageKey(visualId));
        storage.removeItem(legacyStorageKey(visualId));
        notifyStateChanged();
    } catch {
        // ignore
    }
}

/**
 * Removes ALL saved view state for this report.
 *
 * Legacy-format keys cannot be attributed to one report by prefix (a report
 * named "Sales" would also match "Sales: EMEA"), so they are not deleted
 * here: the report is marked instead, and its legacy keys are ignored from
 * then on. Another report's legacy state is never touched.
 * @returns The number of entries discarded (removed, or legacy entries now ignored).
 */
export function clearReportState(): number {
    const storage = getStorage();
    if (!storage) return 0;
    const prefix = reportPrefix();
    const doomed: string[] = [];
    let legacyCount = 0;
    try {
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i);
            if (key && key.startsWith(prefix)) doomed.push(key);
        }
        doomed.forEach(key => storage.removeItem(key));
        const legacy = scanLegacyKeys(storage);
        legacyCount = legacy.own;
        if (legacy.any) storage.setItem(legacyClearedKey(), '1');
        if (doomed.length + legacyCount > 0) notifyStateChanged();
    } catch {
        // ignore
    }
    return doomed.length + legacyCount;
}

/**
 * Whether any view state is saved for this report.
 */
export function hasReportState(): boolean {
    const storage = getStorage();
    if (!storage) return false;
    const prefix = reportPrefix();
    try {
        for (let i = 0; i < storage.length; i++) {
            const key = storage.key(i);
            if (key && key.startsWith(prefix)) return true;
        }
        // Legacy-format state still loads (see loadVisualState), so it counts.
        if (scanLegacyKeys(storage).own > 0) return true;
    } catch {
        // ignore
    }
    return false;
}
