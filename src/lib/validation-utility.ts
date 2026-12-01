import { ApplicationData, Dataset, Layout, LayoutElement } from "./types";
import { resolveElementKind } from "./element-utility";
import { findPageIndexForTarget } from "./navigation-utility";
import { KNOWN_COLUMN_FORMATS } from "./format-utility";
import { KNOWN_CF_STYLES, ruleColumns } from "./conditional-format-utility";
import { aggregateOutputName } from "./aggregate-utility";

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

const WARN_PREFIX = '[datalys2]';

function warn(message: string): void {
    console.warn(`${WARN_PREFIX} ${message}`);
}

/**
 * Describes where in the config tree an element lives, for readable warnings.
 */
function describeElement(el: any, path: string): string {
    const id = el && el.id ? ` (id: "${el.id}")` : '';
    return `${path}${id}`;
}

/**
 * Returns the dataset when its column list is known. An empty column list
 * means the schema is unknown (e.g. a remote dataset whose fetch failed) —
 * checking column names against it would flag every column.
 */
function withKnownColumns(dataset: Dataset | undefined): Dataset | undefined {
    return dataset && Array.isArray(dataset.columns) && dataset.columns.length > 0 ? dataset : undefined;
}

/**
 * The dataset a visual sees after its own `aggregate`: group columns followed
 * by the aggregate output names (mirrors aggregateDataset, including the
 * cases where it leaves the dataset unchanged).
 */
function aggregatedView(dataset: Dataset | undefined, aggregate: any): Dataset | undefined {
    if (!dataset || !aggregate || typeof aggregate !== 'object') return dataset;
    if (dataset.format !== 'table' && dataset.format !== 'records') return dataset;
    if (!Array.isArray(aggregate.groupBy) || aggregate.groupBy.length === 0 || !Array.isArray(aggregate.aggregates)) return dataset;
    const groupColumns = aggregate.groupBy.map((col: any) => typeof col === 'string' ? col : (dataset.columns[col] ?? String(col)));
    return { ...dataset, columns: [...groupColumns, ...aggregateOutputNames(aggregate.aggregates, dataset)] };
}

/** Output column names of a list of aggregate specs (`as`, else `fn_column`). */
function aggregateOutputNames(aggregates: any, dataset: Dataset): string[] {
    if (!Array.isArray(aggregates)) return [];
    return aggregates
        .filter((agg: any) => agg && typeof agg === 'object')
        .map((agg: any) => aggregateOutputName(agg, dataset));
}

/**
 * Validates a filter expression shape (ops are checked loosely so new ops
 * added to filter-utility don't require a validator update to avoid warnings).
 */
const KNOWN_FILTER_OPS = [
    'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'nin',
    'contains', 'startsWith', 'endsWith', 'between', 'isNull', 'notNull'
];
const KNOWN_AGG_FNS = ['sum', 'avg', 'min', 'max', 'count', 'countDistinct', 'first', 'last'];

function validateFilterExpression(filter: any, dataset: Dataset | undefined, path: string): void {
    if (!filter || typeof filter !== 'object') {
        warn(`${path}: filter must be an object.`);
        return;
    }
    if (filter.and || filter.or) {
        const list = filter.and || filter.or;
        if (!Array.isArray(list)) {
            warn(`${path}: filter "${filter.and ? 'and' : 'or'}" must be an array.`);
            return;
        }
        list.forEach((sub: any, i: number) => validateFilterExpression(sub, dataset, `${path}.${filter.and ? 'and' : 'or'}[${i}]`));
        return;
    }
    if (filter.not) {
        validateFilterExpression(filter.not, dataset, `${path}.not`);
        return;
    }
    // Leaf condition
    if (filter.column === undefined) {
        warn(`${path}: filter condition is missing "column".`);
    } else if (dataset && typeof filter.column === 'string' && dataset.columns && !dataset.columns.includes(filter.column)) {
        warn(`${path}: filter references column "${filter.column}" which is not in dataset "${dataset.id}" (columns: ${dataset.columns.join(', ')}).`);
    }
    if (filter.op === undefined) {
        warn(`${path}: filter condition is missing "op". Valid ops: ${KNOWN_FILTER_OPS.join(', ')}.`);
    } else if (!KNOWN_FILTER_OPS.includes(filter.op)) {
        warn(`${path}: unknown filter op "${filter.op}". Valid ops: ${KNOWN_FILTER_OPS.join(', ')}.`);
    }
}

function validateAggregateSpec(aggregate: any, dataset: Dataset | undefined, path: string): void {
    if (!aggregate || typeof aggregate !== 'object') {
        warn(`${path}: aggregate must be an object.`);
        return;
    }
    if (!Array.isArray(aggregate.groupBy) || aggregate.groupBy.length === 0) {
        warn(`${path}: aggregate is missing a non-empty "groupBy" array.`);
    } else if (dataset && dataset.columns) {
        aggregate.groupBy.forEach((col: any) => {
            if (typeof col === 'string' && !dataset.columns.includes(col)) {
                warn(`${path}: aggregate groupBy column "${col}" is not in dataset "${dataset.id}".`);
            }
        });
    }
    if (!Array.isArray(aggregate.aggregates)) {
        warn(`${path}: aggregate is missing an "aggregates" array.`);
    } else {
        aggregate.aggregates.forEach((agg: any, i: number) => {
            if (agg.fn && !KNOWN_AGG_FNS.includes(agg.fn)) {
                warn(`${path}.aggregates[${i}]: unknown aggregate fn "${agg.fn}". Valid fns: ${KNOWN_AGG_FNS.join(', ')}.`);
            }
            if (dataset && dataset.columns && typeof agg.column === 'string' && !dataset.columns.includes(agg.column) && agg.fn !== 'count') {
                warn(`${path}.aggregates[${i}]: column "${agg.column}" is not in dataset "${dataset.id}".`);
            }
        });
    }
}

/**
 * Validates a `columnFormats` prop: keys must be dataset columns, values a
 * known format kind (shorthand string) or an object with one.
 * @param extraKeys Non-column names that may also be formatted (the table's
 * group-aggregate output names).
 */
function validateColumnFormats(columnFormats: any, dataset: Dataset | undefined, path: string, extraKeys: string[] = []): void {
    if (typeof columnFormats !== 'object' || Array.isArray(columnFormats)) {
        warn(`${path}: columnFormats must be an object keyed by column name.`);
        return;
    }
    for (const col in columnFormats) {
        if (dataset && dataset.columns && !dataset.columns.includes(col) && !extraKeys.includes(col)) {
            warn(`${path}: columnFormats key "${col}" is not a column of dataset "${dataset.id}" (columns: ${dataset.columns.join(', ')}).`);
        }
        const spec = columnFormats[col];
        const kind = typeof spec === 'string' ? spec : spec?.format;
        if (!kind || !KNOWN_COLUMN_FORMATS.includes(kind)) {
            warn(`${path}: columnFormats["${col}"] has unknown format "${kind}". Valid formats: ${KNOWN_COLUMN_FORMATS.join(', ')}.`);
        }
    }
}

/**
 * Validates a `conditionalFormats` prop: an array of rules with a filter
 * `when`, an optional 'cell'/'row' target, and a preset `style` or inline `css`.
 */
function validateConditionalFormats(rules: any, dataset: Dataset | undefined, path: string): void {
    if (!Array.isArray(rules)) {
        warn(`${path}: conditionalFormats must be an array of rules.`);
        return;
    }
    rules.forEach((rule: any, i: number) => {
        const rulePath = `${path}.conditionalFormats[${i}]`;
        if (!rule || typeof rule !== 'object') {
            warn(`${rulePath}: rule must be an object.`);
            return;
        }
        if (!rule.when) {
            warn(`${rulePath}: rule is missing "when" (a filter expression).`);
        } else {
            validateFilterExpression(rule.when, dataset, `${rulePath}.when`);
        }
        if (rule.target !== undefined && !['cell', 'row'].includes(rule.target)) {
            warn(`${rulePath}: unknown target "${rule.target}" (expected "cell" or "row").`);
        }
        if (rule.style === undefined && rule.css === undefined) {
            warn(`${rulePath}: rule has no effect — set "style" (${KNOWN_CF_STYLES.join(', ')}) and/or "css".`);
        } else if (rule.style !== undefined && !KNOWN_CF_STYLES.includes(rule.style)) {
            warn(`${rulePath}: unknown style preset "${rule.style}". Valid presets: ${KNOWN_CF_STYLES.join(', ')}.`);
        }
        if (rule.target !== 'row') {
            const cols = ruleColumns(rule);
            if (cols.length === 0) {
                warn(`${rulePath}: cell-target rule with a compound "when" needs an explicit "columns" array.`);
            } else if (dataset && dataset.columns) {
                cols.forEach(col => {
                    if (!dataset.columns.includes(col)) {
                        warn(`${rulePath}: columns entry "${col}" is not a column of dataset "${dataset.id}".`);
                    }
                });
            }
        }
    });
}

function validateElement(
    el: LayoutElement,
    data: ApplicationData,
    registry: ValidationRegistryInfo,
    path: string
): void {
    if (!el || typeof el !== 'object') {
        warn(`${path}: element is not an object.`);
        return;
    }

    const resolved = resolveElementKind(el);

    if (resolved.kind === 'layout') {
        const layout = el as Layout;
        if (!Array.isArray(layout.children) || layout.children.length === 0) {
            warn(`${describeElement(el, path)}: layout has no children.`);
            return;
        }
        if (layout.direction && !['row', 'column', 'grid'].includes(layout.direction)) {
            warn(`${describeElement(el, path)}: unknown layout direction "${layout.direction}" (expected row, column, or grid).`);
        }
        layout.children.forEach((child, i) => validateElement(child, data, registry, `${path}.children[${i}]`));
        return;
    }

    if (resolved.kind === 'modal') {
        const modalId = (el as any).id;
        if (modalId && data.modals && !data.modals.some(m => m.id === modalId) && (el as any).rows === undefined) {
            warn(`${describeElement(el, path)}: modal trigger references modal "${modalId}" which is not defined in "modals".`);
        }
        return;
    }

    // Visual
    const visualType = resolved.visualType;
    const desc = describeElement(el, path);
    if (!visualType) {
        warn(`${desc}: element has no "type". Add e.g. "type": "table".`);
        return;
    }
    if (!registry.knownVisualTypes.includes(visualType)) {
        warn(`${desc}: unknown visual type "${visualType}". Known types: ${registry.knownVisualTypes.join(', ')}.`);
        return;
    }

    const anyEl = el as any;
    const needsDataset = !registry.datasetlessTypes.includes(visualType);
    // Column checks need a known schema — a dataset with no columns (e.g. a
    // remote dataset whose fetch failed) is treated as unknown.
    const dataset: Dataset | undefined = withKnownColumns(anyEl.datasetId ? data.datasets?.[anyEl.datasetId] : undefined);

    if (needsDataset) {
        if (!anyEl.datasetId) {
            warn(`${desc}: visual "${visualType}" is missing "datasetId".`);
        } else if (data.datasets && !data.datasets[anyEl.datasetId]) {
            warn(`${desc}: datasetId "${anyEl.datasetId}" not found. Available datasets: ${Object.keys(data.datasets).join(', ') || '(none)'}.`);
        }
    }

    if (anyEl.filter) validateFilterExpression(anyEl.filter, dataset, `${desc}.filter`);
    if (anyEl.aggregate) validateAggregateSpec(anyEl.aggregate, dataset, `${desc}.aggregate`);

    if (anyEl.rowModalId && !(data.modals || []).some(m => m.id === anyEl.rowModalId)) {
        warn(`${desc}: rowModalId "${anyEl.rowModalId}" is not defined in "modals".`);
    }

    if (visualType === 'link') {
        if (!anyEl.targetId && !anyEl.href) {
            warn(`${desc}: link visual needs a "targetId" (visual id) or "href" (external URL).`);
        } else if (anyEl.targetId && findPageIndexForTarget(data.pages || [], anyEl.targetId) < 0) {
            warn(`${desc}: link targetId "${anyEl.targetId}" does not match any visual id in the report.`);
        }
    }

    // Formats apply to what the visual renders: with an `aggregate`, that is
    // the aggregated dataset (group columns + aggregate outputs), not the base.
    const viewDataset = aggregatedView(dataset, anyEl.aggregate);
    if (anyEl.columnFormats) {
        // Group-header aggregates are formatted by their output name.
        const groupAggregateNames = viewDataset ? aggregateOutputNames(anyEl.groupAggregates, viewDataset) : [];
        validateColumnFormats(anyEl.columnFormats, viewDataset, desc, groupAggregateNames);
    }
    if (anyEl.conditionalFormats) validateConditionalFormats(anyEl.conditionalFormats, viewDataset, desc);

    // Column-name references common across visuals
    const columnProps = ['xColumn', 'yColumn', 'valueColumn', 'labelColumn', 'categoryColumn', 'groupBy', 'statusColumn', 'warningColumn', 'dateColumn', 'startColumn', 'endColumn', 'titleColumn'];
    // Note: when filter/aggregate is present the effective columns may differ
    // (aggregates emit renamed columns), so skip column checks in that case.
    if (dataset && !anyEl.aggregate) {
        columnProps.forEach(prop => {
            const val = anyEl[prop];
            if (typeof val === 'string' && val.length > 0 && !dataset.columns.includes(val)) {
                warn(`${desc}: ${prop} "${val}" is not a column of dataset "${dataset.id}" (columns: ${dataset.columns.join(', ')}).`);
            }
        });
        const columnListProps = ['yColumns', 'columns', 'hiddenColumns', 'rowModalColumns'];
        columnListProps.forEach(prop => {
            const val = anyEl[prop];
            if (Array.isArray(val)) {
                val.forEach((col: any) => {
                    if (typeof col === 'string' && !dataset.columns.includes(col)) {
                        warn(`${desc}: ${prop} entry "${col}" is not a column of dataset "${dataset.id}".`);
                    }
                });
            }
        });
    }

    // Calendar: mapping and view-config sanity checks
    if (visualType === 'calendar') {
        if (anyEl.dateColumn === undefined && anyEl.startColumn === undefined) {
            warn(`${desc}: calendar needs a "dateColumn" (single date) or a "startColumn" (with optional "endColumn").`);
        }
        if (anyEl.dateColumn !== undefined && anyEl.startColumn !== undefined) {
            warn(`${desc}: calendar has both "dateColumn" and "startColumn" — "dateColumn" wins and "startColumn"/"endColumn" are ignored.`);
        }
        if (anyEl.endColumn !== undefined && anyEl.startColumn === undefined) {
            warn(`${desc}: calendar "endColumn" has no effect without "startColumn".`);
        }
        if (dataset && dataset.columns && dataset.dtypes && !anyEl.aggregate) {
            ['dateColumn', 'startColumn', 'endColumn'].forEach(prop => {
                const val = anyEl[prop];
                if (typeof val === 'string' && dataset.columns.includes(val)) {
                    const dtype = dataset.dtypes[dataset.columns.indexOf(val)];
                    if (dtype !== 'date' && dtype !== 'datetime') {
                        warn(`${desc}: ${prop} "${val}" has dtype "${dtype}" — values will be parsed as dates at runtime; declare the column as "date" or "datetime" for reliable behavior.`);
                    }
                }
            });
        }
        if (anyEl.defaultView !== undefined && !['month', 'week', 'day'].includes(anyEl.defaultView)) {
            warn(`${desc}: unknown defaultView "${anyEl.defaultView}" (expected "month", "week", or "day") — falling back to "month".`);
        }
        if (anyEl.defaultDate !== undefined && isNaN(new Date(anyEl.defaultDate).getTime())) {
            warn(`${desc}: defaultDate "${anyEl.defaultDate}" is not a parseable date — falling back to today.`);
        }
        const sh = anyEl.dayStartHour;
        const eh = anyEl.dayEndHour;
        if (sh !== undefined && (typeof sh !== 'number' || sh < 0 || sh > 23)) {
            warn(`${desc}: dayStartHour must be a number between 0 and 23 — the calendar clamps it.`);
        }
        if (eh !== undefined && (typeof eh !== 'number' || eh < 1 || eh > 24)) {
            warn(`${desc}: dayEndHour must be a number between 1 and 24 — the calendar clamps it.`);
        }
        if (typeof sh === 'number' && typeof eh === 'number' && eh <= sh) {
            warn(`${desc}: dayEndHour (${eh}) must be greater than dayStartHour (${sh}) — the calendar clamps it.`);
        }
    }

    // Tabs container: validate children recursively
    if ((visualType === 'tabs' || visualType === 'tabgroup')) {
        if (!Array.isArray(anyEl.tabs) || anyEl.tabs.length === 0) {
            warn(`${desc}: tabs visual is missing a non-empty "tabs" array.`);
        } else {
            anyEl.tabs.forEach((tab: any, i: number) => {
                if (!tab || typeof tab !== 'object') {
                    warn(`${desc}.tabs[${i}]: tab must be an object with a "title" and "children" or "layout".`);
                    return;
                }
                if (tab.layout) {
                    validateElement({ ...tab.layout, type: 'layout' } as any, data, registry, `${desc}.tabs[${i}].layout`);
                } else if (Array.isArray(tab.children)) {
                    tab.children.forEach((child: any, j: number) => validateElement(child, data, registry, `${desc}.tabs[${i}].children[${j}]`));
                } else {
                    warn(`${desc}.tabs[${i}] ("${tab.title || 'untitled'}"): tab has no "children" or "layout".`);
                }
            });
        }
    }
}

/**
 * Validates derived dataset definitions (datasets with a "source") and
 * remote dataset definitions (datasets with a "url").
 * @param declarations The datasets as declared in the config. Resolved
 * derived datasets no longer carry `source`/`filter`/`aggregate`, so those
 * are read from here when given; columns still come from `data.datasets`.
 */
function validateDatasets(data: ApplicationData, declarations?: Record<string, Dataset>): void {
    const resolved = data.datasets || {};
    const datasets = declarations || resolved;
    for (const id in datasets) {
        const ds: any = datasets[id];
        if (ds.source) {
            const sourceDs = resolved[ds.source] ?? datasets[ds.source];
            if (!sourceDs) {
                warn(`Dataset "${id}": source dataset "${ds.source}" not found.`);
            }
            const sourceSchema = withKnownColumns(sourceDs);
            if (ds.filter) validateFilterExpression(ds.filter, sourceSchema, `dataset "${id}".filter`);
            if (ds.aggregate) validateAggregateSpec(ds.aggregate, sourceSchema, `dataset "${id}".aggregate`);
        }

        if (ds.url !== undefined) {
            if (typeof ds.url !== 'string' || ds.url.length === 0) {
                warn(`Dataset "${id}": url must be a non-empty string.`);
            }
            if (ds.source) {
                warn(`Dataset "${id}": declares both "url" and "source" — a dataset is either fetched or derived, not both. The url is used.`);
            }
            if (ds.responseType !== undefined && !['json', 'csv'].includes(ds.responseType)) {
                warn(`Dataset "${id}": unknown responseType "${ds.responseType}" (expected "json" or "csv"). Defaulting to json.`);
            }
            if (ds.extract !== undefined && ds.responseType === 'csv') {
                warn(`Dataset "${id}": "extract" only applies to JSON responses — ignored for csv.`);
            }
            if (ds.refreshInterval !== undefined && (typeof ds.refreshInterval !== 'number' || ds.refreshInterval < 0)) {
                warn(`Dataset "${id}": refreshInterval must be a positive number of seconds (or 0 to fetch once).`);
            }
            if (ds.headers !== undefined
                && (typeof ds.headers !== 'object' || Array.isArray(ds.headers)
                    || Object.values(ds.headers).some(v => typeof v !== 'string'))) {
                warn(`Dataset "${id}": headers must be an object of string values, e.g. { "Authorization": "Bearer ..." }.`);
            }
        } else {
            const remoteOnly = ['extract', 'responseType', 'headers', 'refreshInterval'].filter(p => ds[p] !== undefined);
            if (remoteOnly.length > 0) {
                warn(`Dataset "${id}": ${remoteOnly.join(', ')} ${remoteOnly.length === 1 ? 'has' : 'have'} no effect without a "url".`);
            }
        }
    }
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
export function validateAppData(data: ApplicationData, registry: ValidationRegistryInfo, options?: ValidationOptions): void {
    try {
        if (!data || typeof data !== 'object') {
            warn('Report data is empty or not an object.');
            return;
        }
        if (!Array.isArray(data.pages) || data.pages.length === 0) {
            warn('Report has no pages.');
        }

        validateDatasets(data, options?.declarations);

        // Duplicate visual ids break anchors and view-state persistence.
        const idCounts = new Map<string, number>();
        const collectIds = (node: any): void => {
            if (!node || typeof node !== 'object') return;
            // Count visuals only — modal triggers intentionally repeat modal ids.
            if (typeof node.id === 'string' && node.id && resolveElementKind(node).kind === 'visual') {
                idCounts.set(node.id, (idCounts.get(node.id) || 0) + 1);
            }
            if (Array.isArray(node.children)) node.children.forEach(collectIds);
            if (Array.isArray(node.tabs)) node.tabs.forEach((tab: any) => {
                if (tab?.layout) collectIds(tab.layout);
                if (Array.isArray(tab?.children)) tab.children.forEach(collectIds);
            });
        };
        (data.pages || []).forEach(page => (page.rows || []).forEach(collectIds));
        idCounts.forEach((count, id) => {
            if (count > 1) {
                warn(`Visual id "${id}" is used ${count} times — ids must be unique for links and view-state persistence to work correctly.`);
            }
        });

        (data.pages || []).forEach((page, p) => {
            const pagePath = `pages[${p}] ("${page.title || 'untitled'}")`;
            if (!Array.isArray(page.rows) || page.rows.length === 0) {
                warn(`${pagePath}: page has no rows.`);
                return;
            }
            page.rows.forEach((row, r) => {
                validateElement({ ...(row as any), type: (row as any).type || 'layout' }, data, registry, `${pagePath}.rows[${r}]`);
            });
        });

        (data.modals || []).forEach((modal, m) => {
            const modalPath = `modals[${m}] ("${modal.title || modal.id || 'untitled'}")`;
            (modal.rows || []).forEach((row, r) => {
                validateElement({ ...(row as any), type: (row as any).type || 'layout' }, data, registry, `${modalPath}.rows[${r}]`);
            });
        });
    } catch (error) {
        // The validator itself must never break the app.
        console.warn(`${WARN_PREFIX} Config validation failed unexpectedly:`, error);
    }
}
