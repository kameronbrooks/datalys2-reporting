import { ApplicationData, Dataset } from "./types";
/**
 * Information the validator needs about the visual registry.
 */
export interface ValidationRegistryInfo {
    /** All registered visual type keys (e.g. 'table', 'pie', ...). */
    knownVisualTypes: string[];
    /** Visual types that do not require a datasetId (e.g. 'card', 'tabs'). */
    datasetlessTypes: string[];
}
/**
 * Optional extras for validateAppData.
 */
export interface ValidationOptions {
    /**
     * The dataset declarations as written in the config, keyed by id.
     * `data.datasets` normally holds the RESOLVED datasets, where a derived
     * dataset no longer carries its `source`/`filter`/`aggregate`; pass the
     * declarations so those can be validated too.
     */
    declarations?: Record<string, Dataset>;
}
/**
 * Walks the parsed application data and emits console warnings for common
 * config mistakes: unknown visual types, missing datasets, bad column names,
 * empty layouts, malformed filters, etc.
 *
 * Warnings only — never throws and never blocks rendering.
 * @param data The parsed report config.
 * @param registry Known visual types and which of them need no dataset.
 * @param options Optional extras — pass `declarations` (the datasets as
 * declared, before derived datasets were resolved) so derived-dataset
 * `filter`/`aggregate` definitions are validated.
 */
export declare function validateAppData(data: ApplicationData, registry: ValidationRegistryInfo, options?: ValidationOptions): void;
