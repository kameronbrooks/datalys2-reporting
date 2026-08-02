import { Dataset } from "./types";
/**
 * Utilities for datasets fetched from a URL at load time.
 *
 * A remote dataset is declared with a `url`; its `data` (and usually
 * `columns`/`dtypes`/`format`) arrive from the response. Fetching never
 * mutates the declaration — hydration always produces a new Dataset object,
 * because visuals memoize on dataset identity.
 */
/** True when the dataset declares a remote `url`. */
export declare function isRemoteDataset(dataset: Dataset | undefined): boolean;
/**
 * Walks a dot-path into an object, e.g. extractPath({a: {b: 1}}, "a.b") === 1.
 * Returns undefined when any segment is missing.
 * @param obj The object to walk.
 * @param path Dot-separated property path.
 */
export declare function extractPath(obj: any, path: string): any;
/**
 * Expands a set of unavailable dataset ids to include every derived dataset
 * that depends on them (transitively), so a visual bound to a dataset derived
 * from a pending/failed remote source is treated as pending/failed too.
 * @param datasets All dataset declarations.
 * @param roots Ids that are pending or failed.
 * @returns The transitive closure of affected ids.
 */
export declare function remotePendingIds(datasets: Record<string, Dataset>, roots: Iterable<string>): Set<string>;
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
export declare function pendingPlaceholder(decl: Dataset, id: string): Dataset;
/**
 * Fetches one remote dataset declaration and returns a new, fully-formed
 * Dataset (dates already parsed). The declaration is never mutated.
 * @param decl The dataset declaration carrying `url`.
 * @param signal Optional abort signal.
 * @throws Error with a human-readable message on HTTP or parse failure.
 */
export declare function fetchRemoteDataset(decl: Dataset, signal?: AbortSignal): Promise<Dataset>;
/**
 * Fetches every remote dataset in parallel.
 * @param datasets All dataset declarations.
 * @param signal Optional abort signal shared by all requests.
 * @returns Hydrated datasets keyed by id, plus error messages for failures.
 */
export declare function hydrateRemoteDatasets(datasets: Record<string, Dataset>, signal?: AbortSignal): Promise<{
    hydrated: Record<string, Dataset>;
    errors: Record<string, string>;
}>;
