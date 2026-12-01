import { csvParse, autoType } from "d3-dsv";
import { Dataset } from "./types";
import { processDatasetDates } from "./dataset-utility";
import { fromISOString, isDate } from "./date-utility";

/**
 * Utilities for datasets fetched from a URL at load time.
 *
 * A remote dataset is declared with a `url`; its `data` (and usually
 * `columns`/`dtypes`/`format`) arrive from the response. Fetching never
 * mutates the declaration — hydration always produces a new Dataset object,
 * because visuals memoize on dataset identity.
 */

/** True when the dataset declares a remote `url`. */
export function isRemoteDataset(dataset: Dataset | undefined): boolean {
    return !!dataset && typeof dataset.url === 'string' && dataset.url.length > 0;
}

/**
 * Walks a dot-path into an object, e.g. extractPath({a: {b: 1}}, "a.b") === 1.
 * Returns undefined when any segment is missing.
 * @param obj The object to walk.
 * @param path Dot-separated property path.
 */
export function extractPath(obj: any, path: string): any {
    if (!path) return obj;
    return path.split('.').reduce((acc: any, key: string) => {
        if (acc === null || acc === undefined) return undefined;
        return acc[key];
    }, obj);
}

/**
 * Expands a set of unavailable dataset ids to include every derived dataset
 * that depends on them (transitively), so a visual bound to a dataset derived
 * from a pending/failed remote source is treated as pending/failed too.
 * @param datasets All dataset declarations.
 * @param roots Ids that are pending or failed.
 * @returns The transitive closure of affected ids.
 */
export function remotePendingIds(datasets: Record<string, Dataset>, roots: Iterable<string>): Set<string> {
    const affected = new Set<string>(roots);
    // Repeat until no new dependents are discovered — chains resolve in order.
    let changed = true;
    while (changed) {
        changed = false;
        for (const id in datasets) {
            const source = datasets[id]?.source;
            if (source && affected.has(source) && !affected.has(id)) {
                affected.add(id);
                changed = true;
            }
        }
    }
    return affected;
}

/**
 * An empty stand-in for a dataset whose data has not arrived yet.
 *
 * Visuals evaluate their hooks (column lookups, scales, aggregates) before
 * reaching the guard that renders the loading state, so a placeholder must be
 * a structurally complete dataset — a declaration with no `columns`/`data`
 * would crash those hooks.
 * @param decl The dataset declaration.
 * @param id The dataset's key.
 */
export function pendingPlaceholder(decl: Dataset, id: string): Dataset {
    return {
        ...decl,
        id: decl.id || id,
        data: [],
        columns: decl.columns ?? [],
        dtypes: decl.dtypes ?? [],
        format: decl.format ?? 'records'
    };
}

/** Infers a dtype string from a sample value (used when a CSV declares none). */
function inferDtype(value: any): string {
    if (isDate(value)) return 'datetime';
    if (typeof value === 'number') return 'float';
    if (typeof value === 'boolean') return 'bool';
    return 'str';
}

/**
 * Infers a column's dtype from its first non-empty cell. The first row alone
 * is not enough: a date or number column whose first cell is blank would be
 * typed 'str'.
 */
function inferColumnDtype(rows: any[], column: string): string {
    for (const row of rows) {
        const value = row?.[column];
        if (value !== null && value !== undefined && value !== '') return inferDtype(value);
    }
    return 'str';
}

/**
 * Builds columns/dtypes/format for a payload that arrived as a bare array of
 * rows (the declaration supplies whatever it declared).
 */
function shapeFromRows(rows: any[], decl: Dataset): Partial<Dataset> {
    const first = rows.find(r => r !== null && r !== undefined);
    const isArrayRows = Array.isArray(first);
    const format = decl.format ?? (isArrayRows ? 'table' : 'records');
    const columns = decl.columns
        ?? (isArrayRows ? undefined : (first ? Object.keys(first) : []));
    const dtypes = decl.dtypes
        ?? (columns && !isArrayRows && first ? columns.map(c => inferColumnDtype(rows, c)) : undefined);
    return { format, columns, dtypes };
}

/**
 * Fetches one remote dataset declaration and returns a new, fully-formed
 * Dataset (dates already parsed). The declaration is never mutated.
 * @param decl The dataset declaration carrying `url`.
 * @param signal Optional abort signal.
 * @throws Error with a human-readable message on HTTP or parse failure.
 */
export async function fetchRemoteDataset(decl: Dataset, signal?: AbortSignal): Promise<Dataset> {
    const response = await fetch(decl.url as string, {
        headers: decl.headers,
        signal
    });
    if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    let hydrated: Dataset;

    if (decl.responseType === 'csv') {
        const text = await response.text();
        // autoType converts numeric/date-looking cells; declared dtypes still
        // drive the house date conversion below.
        const rows = csvParse(text, raw => {
            const typed: Record<string, any> = autoType({ ...raw });
            // autoType builds dates with the Date constructor, which reads
            // zone-less date-times as local time; re-read them with the
            // dataset date parser (UTC), like inline datasets.
            for (const key in typed) {
                const source = raw[key];
                if (isDate(typed[key]) && typeof source === 'string') {
                    const date = fromISOString(source.trim());
                    if (isDate(date)) typed[key] = date;
                }
            }
            return typed;
        }) as any[];
        const columns = decl.columns ?? (rows as any).columns ?? [];
        const first = rows[0];
        hydrated = {
            ...decl,
            data: rows.map(r => ({ ...r })),
            columns,
            dtypes: decl.dtypes ?? (first ? columns.map((c: string) => inferColumnDtype(rows, c)) : []),
            format: 'records'
        };
    } else {
        const payload = extractPath(await response.json(), decl.extract || '');
        if (payload === null || payload === undefined) {
            throw new Error(decl.extract
                ? `response has no data at extract path "${decl.extract}"`
                : 'response body is empty');
        }
        if (Array.isArray(payload)) {
            hydrated = { ...decl, ...shapeFromRows(payload, decl), data: payload } as Dataset;
        } else if (Array.isArray(payload.data)) {
            // Full dataset shape: response fields win over the declaration.
            hydrated = {
                ...decl,
                data: payload.data,
                columns: payload.columns ?? decl.columns,
                dtypes: payload.dtypes ?? decl.dtypes,
                format: payload.format ?? decl.format ?? (Array.isArray(payload.data[0]) ? 'table' : 'records')
            } as Dataset;
            if (!hydrated.columns && hydrated.format === 'records' && hydrated.data[0]) {
                hydrated.columns = Object.keys(hydrated.data[0]);
            }
        } else {
            throw new Error('response is not an array of rows or an object with a "data" array');
        }
    }

    hydrated.compression = 'none';
    hydrated.compressedData = undefined;
    processDatasetDates(hydrated);
    return hydrated;
}

/**
 * Fetches every remote dataset in parallel.
 * @param datasets All dataset declarations.
 * @param signal Optional abort signal shared by all requests.
 * @returns Hydrated datasets keyed by id, plus error messages for failures.
 */
export async function hydrateRemoteDatasets(
    datasets: Record<string, Dataset>,
    signal?: AbortSignal
): Promise<{ hydrated: Record<string, Dataset>; errors: Record<string, string> }> {
    const ids = Object.keys(datasets).filter(id => isRemoteDataset(datasets[id]));
    const hydrated: Record<string, Dataset> = {};
    const errors: Record<string, string> = {};

    await Promise.all(ids.map(async id => {
        try {
            hydrated[id] = await fetchRemoteDataset(datasets[id], signal);
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            errors[id] = message;
            console.warn(`[datalys2] Failed to fetch dataset "${id}" from ${datasets[id].url}: ${message}`);
        }
    }));

    return { hydrated, errors };
}
