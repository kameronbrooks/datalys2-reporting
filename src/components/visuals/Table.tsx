import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, AggregateColumn, AggFn, Dataset } from "../../lib/types";
import { isDate, printDate } from "../../lib/date-utility";
import { multiSort, SortKey } from "../../lib/sort-utility";
import { loadVisualState, saveVisualState, clearVisualState } from "../../lib/state-persistence";
import { computeAggregates } from "../../lib/aggregate-utility";
import { toCSV, toTSV, downloadCSV, copyTextToClipboard } from "../../lib/export-utility";
import { formatValue, resolveColumnFormats, ColumnFormatsProp, ColumnFormat } from "../../lib/format-utility";
import { ConditionalFormat, evaluateConditionalFormats } from "../../lib/conditional-format-utility";
import { toRecords } from "../../lib/dataset-utility";
import { ContextMenu, ContextMenuItem } from "../ContextMenu";
import { Dialog } from "../Dialog";
import { activateOnKey } from "../../lib/focus-utility";
import { VisualContainer } from "./VisualContainer";
import { datasetLoadState } from "./dataset-load-state";

export interface TableProps extends ReportVisual {
    columns?: string[]; // Optional: specific columns to show. If omitted, show all.
    pageSize?: number;
    tableStyle?: 'plain' | 'bordered' | 'alternating';
    showSearch?: boolean;
    title?: string;
    /** Enable click-to-sort on headers. Default true. */
    sortable?: boolean;
    /** Initial sort keys (multi-sort priority order). */
    defaultSort?: { column: string; direction: 'asc' | 'desc' }[];
    /** Columns hidden initially (user can re-show via the Columns menu). */
    hiddenColumns?: string[];
    /** Allow the user to hide/show columns at runtime. Default true. */
    allowColumnHiding?: boolean;
    /** Group rows by this column initially. */
    groupBy?: string;
    /** Aggregates shown in each group header row. */
    groupAggregates?: AggregateColumn[];
    /** Start with all groups collapsed. Default false. */
    groupsCollapsed?: boolean;
    /** Show the Export button / menu entries. Default true. */
    enableExport?: boolean;
    /** File name for CSV export. Default: title or datasetId. */
    exportFileName?: string;
    /** Enable the right-click context menu. Default true. */
    contextMenu?: boolean;
    /** Max body height in px; enables scrolling with a sticky header. */
    maxHeight?: number;
    /** Sticky header. Defaults to true when maxHeight is set. */
    stickyHeader?: boolean;
    /**
     * Grand-total row at the bottom (computed over the filtered data, all
     * pages). `true` sums every numeric column; or pass `{ label, fns }`
     * with per-column aggregate fns, e.g. { "fns": { "amount": "sum", "units": "avg" } }.
     */
    totalRow?: boolean | { label?: string; fns?: Record<string, AggFn> };
    /**
     * Per-row total column appended on the right. `true` sums every numeric
     * visible column; or pass `{ label, columns }` to control which columns
     * are summed.
     */
    totalColumn?: boolean | { label?: string; columns?: string[] };
    /**
     * Allow opening a row (double-click or context menu) in a detail modal
     * showing the row's values. Defaults to the visible columns; use
     * `rowModalColumns` to show any dataset columns instead.
     */
    rowModal?: boolean;
    /**
     * Open rows in a custom modal (from the report's `modals` array) instead
     * of the default detail view. Cards inside the modal can reference the
     * clicked row via {{ row.ColumnName }}. Implies `rowModal`.
     */
    rowModalId?: string;
    /** Columns shown in the DEFAULT row detail modal (may include hidden ones). */
    rowModalColumns?: string[];
    /** Title of the default row detail modal. Default: "Details". */
    rowModalTitle?: string;
    /**
     * Persist runtime view changes (sort, hidden columns, grouping) in the
     * browser so they survive reloads. Requires the visual to have an `id`.
     * Default true when an `id` is present. Reset via right-click →
     * "Reset view", or the report-wide reset in the headbar.
     */
    persistState?: boolean;
    /**
     * Per-column display formats, e.g.
     * { "amount": { "format": "currency", "digits": 0 }, "created": "date" }.
     * Applies to cells, totals, and group aggregates. Display-only — CSV
     * export keeps raw values (clipboard copy uses the formatted view).
     */
    columnFormats?: ColumnFormatsProp;
    /**
     * Cell/row highlight rules evaluated per data row with the standard
     * filter grammar, e.g.
     * [{ "when": { "column": "amount", "op": "gt", "value": 10000 }, "style": "success" }].
     * First matching rule wins per target; totals/aggregate rows are exempt.
     */
    conditionalFormats?: ConditionalFormat[];
}

/** The slice of table view state that persists across reloads. */
interface PersistedTableState {
    sortKeys?: SortKey[];
    hiddenCols?: string[];
    groupByCol?: string | null;
}

interface MenuState {
    position: { x: number; y: number };
    items: ContextMenuItem[];
}

/** Joins the truthy class names; undefined when none apply. */
export const classNames = (...names: (string | false | null | undefined)[]): string | undefined =>
    names.filter(Boolean).join(' ') || undefined;

/** Dtypes that settle a column's alignment. Any other dtype is informational. */
const NUMERIC_DTYPES = ['int', 'float', 'number'];
const NON_NUMERIC_DTYPES = ['str', 'bool', 'date', 'datetime'];

/**
 * The columns whose cells line up on the right (`dl2-table-cell--numeric`).
 * Display only: totals keep their own numeric test. Decided per column, in
 * this order:
 *   1. a `columnFormats` entry — number/currency/percent is numeric, date is not;
 *   2. the dataset's declared dtype — int/float/number is numeric,
 *      str/bool/date/datetime is not;
 *   3. the values — numeric when the column has a value and every non-empty
 *      one is a JS number (numeric-looking strings, dates and booleans are not).
 * Scans every row, not the visible page, so paging and searching never
 * change a column's alignment.
 */
export function numericColumnSet(
    columns: string[],
    dataset: Dataset | undefined,
    records: Record<string, any>[],
    formats: Record<string, ColumnFormat>
): Set<string> {
    const numeric = new Set<string>();
    columns.forEach(col => {
        const format = formats[col]?.format;
        if (format === 'number' || format === 'currency' || format === 'percent') {
            numeric.add(col);
            return;
        }
        if (format === 'date') return;

        const index = dataset?.columns ? dataset.columns.indexOf(col) : -1;
        const dtype = index >= 0 ? dataset?.dtypes?.[index] : undefined;
        if (dtype && NUMERIC_DTYPES.includes(dtype)) {
            numeric.add(col);
            return;
        }
        if (dtype && NON_NUMERIC_DTYPES.includes(dtype)) return;

        let hasValue = false;
        for (const row of records) {
            const value = row?.[col];
            if (value === null || value === undefined || value === '') continue;
            if (typeof value !== 'number') return;
            hasValue = true;
        }
        if (hasValue) numeric.add(col);
    });
    return numeric;
}

export const Table: React.FC<TableProps> = ({
    datasetId,
    columns,
    pageSize = 10,
    tableStyle = 'plain',
    showSearch = true,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    sortable = true,
    defaultSort,
    hiddenColumns: initialHiddenColumns,
    allowColumnHiding = true,
    groupBy: initialGroupBy,
    groupAggregates,
    groupsCollapsed = false,
    enableExport = true,
    exportFileName,
    contextMenu = true,
    maxHeight,
    stickyHeader,
    totalRow,
    totalColumn,
    rowModal,
    rowModalId,
    rowModalColumns,
    rowModalTitle,
    persistState,
    columnFormats,
    conditionalFormats,
    id
}) => {
    const ctx = useContext(AppContext);
    const dataset = ctx.datasets[datasetId];
    const rowOpenEnabled = rowModal === true || !!rowModalId;

    // View-state persistence: on by default when the visual has an id.
    const persistenceEnabled = (persistState ?? true) && !!id;
    const savedState = useMemo<PersistedTableState | null>(
        () => persistenceEnabled ? loadVisualState<PersistedTableState>(id!) : null,
        // Load once per mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );

    const [currentPage, setCurrentPage] = useState(1);
    const [searchTerm, setSearchTerm] = useState("");
    const [sortKeys, setSortKeys] = useState<SortKey[]>(
        () => savedState?.sortKeys
            ?? (defaultSort || []).map(s => ({ key: s.column, direction: s.direction }))
    );
    const [hiddenCols, setHiddenCols] = useState<string[]>(
        () => savedState?.hiddenCols ?? (initialHiddenColumns || [])
    );
    const [groupByCol, setGroupByCol] = useState<string | null>(
        () => savedState?.groupByCol !== undefined ? savedState.groupByCol : (initialGroupBy || null)
    );
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
    const [allCollapsed] = useState(groupsCollapsed);
    const [menu, setMenu] = useState<MenuState | null>(null);
    const [detailRow, setDetailRow] = useState<any | null>(null);

    const useStickyHeader = stickyHeader ?? (maxHeight !== undefined);

    // Bumped by "Reset view" so the save effect can tell a reset apart from
    // a user change.
    const [resetCount, setResetCount] = useState(0);
    const handledResetRef = useRef(0);

    // Save view state on change (skipping the initial render so untouched
    // tables leave no storage entries behind).
    const didMountRef = useRef(false);
    useEffect(() => {
        if (!didMountRef.current) {
            didMountRef.current = true;
            return;
        }
        // A reset just cleared the saved state — don't write the defaults
        // straight back. Nothing is saved until the user changes something.
        if (handledResetRef.current !== resetCount) {
            handledResetRef.current = resetCount;
            return;
        }
        if (!persistenceEnabled) return;
        saveVisualState(id!, { sortKeys, hiddenCols, groupByCol } satisfies PersistedTableState);
    }, [persistenceEnabled, id, sortKeys, hiddenCols, groupByCol, resetCount]);

    /** Clears saved state and restores the config-defined defaults. */
    const resetViewState = () => {
        if (persistenceEnabled) clearVisualState(id!);
        setResetCount(count => count + 1);
        setSortKeys((defaultSort || []).map(s => ({ key: s.column, direction: s.direction })));
        setHiddenCols(initialHiddenColumns || []);
        setGroupByCol(initialGroupBy || null);
        setCollapsedGroups({});
        setSearchTerm("");
        setCurrentPage(1);
    };

    /** Opens the detail view for a row — custom modal if configured, else the built-in one. */
    const openRowDetails = (row: any) => {
        if (!rowOpenEnabled) return;
        if (rowModalId) {
            ctx.openModal(rowModalId, { row, datasetId });
        } else {
            setDetailRow(row);
        }
    };

    /**
     * Normalizes the dataset into an array of objects (records).
     * Handles both array-of-arrays and array-of-objects formats.
     */
    const normalizedData = useMemo(() => toRecords(dataset), [dataset]);

    const colFormats = useMemo(() => resolveColumnFormats(columnFormats), [columnFormats]);

    /**
     * All columns the table could display (before hiding).
     * Priority: Props.columns > Dataset.columns > Object keys.
     */
    const allColumns = useMemo(() => {
        if (columns && columns.length > 0) return columns;
        if (dataset && dataset.columns) return dataset.columns;
        if (normalizedData.length > 0) return Object.keys(normalizedData[0]);
        return [];
    }, [columns, dataset, normalizedData]);

    /** Columns currently visible. */
    const displayColumns = useMemo(
        () => allColumns.filter(col => !hiddenCols.includes(col)),
        [allColumns, hiddenCols]
    );

    /** Right-aligned columns (alignment only — see numericColumnSet). */
    const numericCols = useMemo(
        () => numericColumnSet(allColumns, dataset, normalizedData, colFormats),
        [allColumns, dataset, normalizedData, colFormats]
    );

    /**
     * Applies filtering (search) and sorting to the normalized data.
     */
    const processedData = useMemo(() => {
        /** Dtype lookup for type-aware sorting. */
        const dtypeOf = (col: string): string | undefined => {
            if (!dataset || !dataset.columns || !dataset.dtypes) return undefined;
            const index = dataset.columns.indexOf(col);
            return index >= 0 ? dataset.dtypes[index] : undefined;
        };

        let data = [...normalizedData];

        // 1. Filter based on search term across all display columns
        if (searchTerm) {
            const lowerTerm = searchTerm.toLowerCase();
            data = data.filter(row =>
                displayColumns.some(col => {
                    const val = row[col];
                    // Empty cells render blank, so they match nothing (not
                    // the text "null"/"undefined").
                    if (val === null || val === undefined) return false;
                    const stringVal = isDate(val) ? printDate(val, undefined, true) : String(val);
                    if (stringVal.toLowerCase().includes(lowerTerm)) return true;
                    // Also match the formatted text shown on screen.
                    const fmt = colFormats[col];
                    return fmt ? formatValue(val, fmt).toLowerCase().includes(lowerTerm) : false;
                })
            );
        }

        // 2. Sort (multi-key, type-aware)
        if (sortKeys.length > 0) {
            data = multiSort(data, sortKeys.map(k => ({ ...k, dtype: dtypeOf(k.key) })));
        }

        return data;
    }, [normalizedData, searchTerm, sortKeys, displayColumns, dataset, colFormats]);

    /**
     * Groups the processed data when grouping is active.
     */
    const groupedData = useMemo(() => {
        if (!groupByCol) return null;
        const groups = new Map<string, { key: any; rows: any[] }>();
        processedData.forEach(row => {
            const value = row[groupByCol];
            const keyString = isDate(value) ? printDate(value, undefined, true) : String(value);
            let group = groups.get(keyString);
            if (!group) {
                group = { key: value, rows: [] };
                groups.set(keyString, group);
            }
            group.rows.push(row);
        });
        return Array.from(groups.entries()).map(([keyString, group]) => ({
            keyString,
            key: group.key,
            rows: group.rows,
            aggregates: groupAggregates && groupAggregates.length > 0 && dataset
                ? computeAggregates(group.rows, groupAggregates, dataset)
                : null
        }));
    }, [processedData, groupByCol, groupAggregates, dataset]);

    // --- Totals ---------------------------------------------------------
    const totalRowCfg = totalRow === true ? {} : (totalRow || null);
    const totalColCfg = totalColumn === true ? {} : (totalColumn || null);

    /** Whether a column holds numeric data (by dtype, falling back to values). */
    const isNumericColumn = (col: string): boolean => {
        if (dataset && dataset.columns && dataset.dtypes) {
            const index = dataset.columns.indexOf(col);
            if (index >= 0 && dataset.dtypes[index]) {
                return ['int', 'float', 'number'].includes(dataset.dtypes[index]);
            }
        }
        const sample = normalizedData.find(row => row[col] !== null && row[col] !== undefined);
        return sample ? typeof sample[col] === 'number' : false;
    };

    /** Columns included in the per-row total column. */
    const totalColSourceColumns = useMemo(() => {
        if (!totalColCfg) return [];
        if (totalColCfg.columns && totalColCfg.columns.length > 0) return totalColCfg.columns;
        return displayColumns.filter(isNumericColumn);
    }, [totalColCfg, displayColumns, dataset, normalizedData]);

    const rowTotal = (row: any): number =>
        totalColSourceColumns.reduce((acc, col) => {
            const val = row[col];
            return acc + (typeof val === 'number' && !isNaN(val) ? val : 0);
        }, 0);

    /** Grand-total values per visible column (over ALL filtered rows). */
    const totalRowValues = useMemo(() => {
        if (!totalRowCfg || !dataset) return null;
        const fns = totalRowCfg.fns;
        const specs: AggregateColumn[] = displayColumns
            .filter(col => fns ? fns[col] !== undefined : isNumericColumn(col))
            .map(col => ({ column: col, fn: (fns ? fns[col] : 'sum') as AggFn, as: col }));
        if (specs.length === 0) return null;
        return computeAggregates(processedData, specs, dataset);
    }, [totalRowCfg, displayColumns, processedData, dataset]);

    const totalColLabel = totalColCfg?.label ?? 'Total';
    const totalRowLabel = totalRowCfg?.label ?? 'Total';
    /** Total number of rendered columns incl. the virtual total column. */
    const renderColumnCount = displayColumns.length + (totalColCfg ? 1 : 0);

    /**
     * Format for the per-row total column: used when every summed source
     * column shares the same column format (e.g. all currency).
     */
    const totalColFormat = useMemo<ColumnFormat | undefined>(() => {
        if (totalColSourceColumns.length === 0) return undefined;
        const first = colFormats[totalColSourceColumns[0]];
        if (!first) return undefined;
        const same = totalColSourceColumns.every(
            col => JSON.stringify(colFormats[col]) === JSON.stringify(first)
        );
        return same ? first : undefined;
    }, [totalColSourceColumns, colFormats]);

    const formatTotal = (value: any, fmt?: ColumnFormat): string => {
        if (value === null || value === undefined) return '';
        if (fmt) return formatValue(value, fmt);
        if (typeof value === 'number') return (+value.toFixed(4)).toLocaleString();
        return isDate(value) ? printDate(value, undefined, true) : String(value);
    };

    // Pagination: by rows normally, by groups when grouped.
    // Printing shows every row and expands every group — paper has no
    // "next page" button and no disclosure triangles.
    const printMode = !!ctx.printMode;
    // A pageSize that is not a positive number falls back to the default (10).
    const requestedPageSize = Number(pageSize);
    const rowsPerPage = Number.isFinite(requestedPageSize) && requestedPageSize >= 1
        ? Math.floor(requestedPageSize)
        : 10;
    const effectivePageSize = printMode ? Number.MAX_SAFE_INTEGER : rowsPerPage;
    const totalPages = Math.max(1, Math.ceil(
        (groupedData ? groupedData.length : processedData.length) / effectivePageSize
    ));
    // Clamp to the pages that exist: a search, a hidden column, or a data
    // refresh can shrink the result set underneath the current page.
    const effectivePage = printMode ? 1 : Math.min(Math.max(currentPage, 1), totalPages);
    useEffect(() => {
        // Keep the stored page in step with the clamped one (not while
        // printing, so the on-screen page survives the print).
        if (!printMode && currentPage !== effectivePage) setCurrentPage(effectivePage);
    }, [printMode, currentPage, effectivePage]);
    const paginatedData = processedData.slice((effectivePage - 1) * effectivePageSize, effectivePage * effectivePageSize);
    const paginatedGroups = groupedData
        ? groupedData.slice((effectivePage - 1) * effectivePageSize, effectivePage * effectivePageSize)
        : null;

    const isGroupCollapsed = (keyString: string): boolean =>
        printMode ? false : (collapsedGroups[keyString] ?? allCollapsed);

    const toggleGroup = (keyString: string) => {
        setCollapsedGroups(prev => ({ ...prev, [keyString]: !isGroupCollapsed(keyString) }));
    };

    /**
     * Header click: plain click replaces the sort (asc → desc → clear);
     * Shift+click appends/toggles the column as an additional sort key.
     */
    const handleSort = (key: string, additive: boolean) => {
        if (!sortable) return;
        setCurrentPage(1);
        setSortKeys(prev => {
            const existing = prev.find(k => k.key === key);
            if (additive && prev.length > 0) {
                if (!existing) return [...prev, { key, direction: 'asc' }];
                if (existing.direction === 'asc') {
                    return prev.map(k => k.key === key ? { ...k, direction: 'desc' as const } : k);
                }
                return prev.filter(k => k.key !== key);
            }
            // Replace-sort cycle: asc → desc → clear
            if (existing && prev.length === 1) {
                if (existing.direction === 'asc') return [{ key, direction: 'desc' }];
                return [];
            }
            return [{ key, direction: 'asc' }];
        });
    };

    const setSort = (key: string, direction: 'asc' | 'desc') => {
        setSortKeys([{ key, direction }]);
        setCurrentPage(1);
    };

    const hideColumn = (col: string) => {
        setHiddenCols(prev => prev.includes(col) ? prev : [...prev, col]);
    };

    const toggleColumn = (col: string) => {
        setHiddenCols(prev => prev.includes(col) ? prev.filter(c => c !== col) : [...prev, col]);
    };

    const setGrouping = (col: string | null) => {
        setGroupByCol(col);
        setCollapsedGroups({});
        setCurrentPage(1);
    };

    const doExportCSV = () => {
        downloadCSV(
            exportFileName || title || datasetId || 'table',
            toCSV(displayColumns, processedData)
        );
    };

    const doCopyTable = () => {
        // Clipboard copies match the on-screen (formatted) view; CSV export
        // above intentionally keeps raw values.
        copyTextToClipboard(toTSV(displayColumns, processedData.map(row => {
            const display: Record<string, string> = {};
            displayColumns.forEach(col => { display[col] = cellText(row[col], col); });
            return display;
        })));
    };

    /** Builds the context menu for a header cell. */
    const openHeaderMenu = (e: React.MouseEvent, col: string) => {
        if (!contextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        const items: ContextMenuItem[] = [];
        if (sortable) {
            const current = sortKeys.length === 1 ? sortKeys.find(k => k.key === col) : undefined;
            items.push(
                { label: 'Sort ascending', onClick: () => setSort(col, 'asc'), checked: current?.direction === 'asc' },
                { label: 'Sort descending', onClick: () => setSort(col, 'desc'), checked: current?.direction === 'desc' },
                { label: 'Clear sort', onClick: () => setSortKeys([]), disabled: sortKeys.length === 0 },
                { separator: true }
            );
        }
        if (allowColumnHiding) {
            items.push({ label: `Hide "${col}"`, onClick: () => hideColumn(col), disabled: displayColumns.length <= 1 });
        }
        items.push(
            groupByCol === col
                ? { label: 'Ungroup', onClick: () => setGrouping(null) }
                : { label: `Group by "${col}"`, onClick: () => setGrouping(col) }
        );
        if (enableExport) {
            items.push(
                { separator: true },
                { label: 'Export CSV', onClick: doExportCSV },
                { label: 'Copy table to clipboard', onClick: doCopyTable }
            );
        }
        items.push(
            { separator: true },
            { label: 'Reset view', onClick: resetViewState }
        );
        setMenu({ position: { x: e.clientX, y: e.clientY }, items });
    };

    /** Builds the context menu for a body cell. */
    const openCellMenu = (e: React.MouseEvent, row: any, col: string) => {
        if (!contextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        const items: ContextMenuItem[] = [];
        if (rowOpenEnabled) {
            items.push(
                { label: 'Open details', onClick: () => openRowDetails(row) },
                { separator: true }
            );
        }
        items.push(
            { label: 'Copy cell', onClick: () => copyTextToClipboard(cellText(row[col], col)) },
            { label: 'Copy row', onClick: () => copyTextToClipboard(displayColumns.map(c => cellText(row[c], c)).join('\t')) },
        );
        if (enableExport) {
            items.push(
                { separator: true },
                { label: 'Export CSV', onClick: doExportCSV }
            );
        }
        setMenu({ position: { x: e.clientX, y: e.clientY }, items });
    };

    /** Opens the Columns visibility menu from the toolbar button. */
    const openColumnsMenu = (e: React.MouseEvent) => {
        e.preventDefault();
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setMenu({
            position: { x: rect.left, y: rect.bottom + 2 },
            items: allColumns.map(col => ({
                label: col,
                checked: !hiddenCols.includes(col),
                disabled: !hiddenCols.includes(col) && displayColumns.length <= 1,
                onClick: () => toggleColumn(col)
            }))
        });
    };

    const loadState = datasetLoadState(ctx, datasetId);
    if (loadState || !dataset) {
        return loadState ?? <div className="dl2-chart-empty dl2-dataset-error">Dataset '{datasetId}' not found.</div>;
    }

    const sortIndicator = (col: string) => {
        const index = sortKeys.findIndex(k => k.key === col);
        if (index < 0) return null;
        const key = sortKeys[index];
        return (
            <span className="dl2-table-sort-indicator">
                {key.direction === 'asc' ? '▲' : '▼'}
                {sortKeys.length > 1 && <sup className="dl2-table-sort-order">{index + 1}</sup>}
            </span>
        );
    };

    /** `aria-sort` of a header: the direction on the primary sort column, "none" on the others. */
    const ariaSort = (col: string): 'ascending' | 'descending' | 'none' | undefined => {
        if (!sortable) return undefined;
        if (sortKeys[0]?.key !== col) return 'none';
        return sortKeys[0].direction === 'asc' ? 'ascending' : 'descending';
    };

    /** Classes shared by a column's header, body and total cells. */
    const columnClass = (col: string) => numericCols.has(col) ? 'dl2-table-cell--numeric' : undefined;

    /** Header cell classes: alignment, sticky positioning, active sort. */
    const headerClass = (col: string) => classNames(
        columnClass(col),
        useStickyHeader && 'dl2-table-th--sticky',
        sortKeys.some(k => k.key === col) && 'dl2-table-th--sorted'
    );

    const renderCell = (val: any) =>
        val === null || val === undefined ? '' : (isDate(val) ? printDate(val, undefined, true) : String(val));

    /** Cell display text: column format when configured, default rendering otherwise. */
    const cellText = (val: any, col: string) =>
        colFormats[col] ? formatValue(val, colFormats[col]) : renderCell(val);

    const renderDataRow = (row: any, i: number, indent: boolean = false) => {
        const cf = evaluateConditionalFormats(row, conditionalFormats, dataset);
        const rowClasses = [
            rowOpenEnabled ? 'dl2-table-row--openable' : '',
            cf?.row?.className || ''
        ].filter(Boolean).join(' ');
        return (
            <tr
                key={i}
                className={rowClasses || undefined}
                style={cf?.row?.style as React.CSSProperties | undefined}
                onDoubleClick={rowOpenEnabled ? () => openRowDetails(row) : undefined}
                tabIndex={rowOpenEnabled ? 0 : undefined}
                onKeyDown={rowOpenEnabled ? activateOnKey(() => openRowDetails(row)) : undefined}
                title={rowOpenEnabled ? 'Double-click or press Enter to open details' : undefined}
            >
                {displayColumns.map((col, colIndex) => {
                    const cellCf = cf?.cells[col];
                    return (
                        <td
                            key={col}
                            className={classNames(
                                columnClass(col),
                                indent && colIndex === 0 && 'dl2-table-cell--indent',
                                cellCf?.className
                            )}
                            style={cellCf?.style as React.CSSProperties | undefined}
                            onContextMenu={(e) => openCellMenu(e, row, col)}
                        >
                            {cellText(row[col], col)}
                        </td>
                    );
                })}
                {totalColCfg && (
                    <td className="dl2-table-total-col dl2-table-cell--numeric">{formatTotal(rowTotal(row), totalColFormat)}</td>
                )}
            </tr>
        );
    };

    return (
        <VisualContainer
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            title={title}
            description={description}
        >
            {/* Table Controls: Search, Grouping chip, Columns, Export, Record Count */}
            <div className="dl2-table-controls">
                {showSearch && (
                    <input
                        type="text"
                        placeholder="Search..."
                        aria-label="Search this table"
                        className="dl2-table-search"
                        value={searchTerm}
                        onChange={(e) => {
                            setSearchTerm(e.target.value);
                            setCurrentPage(1); // Reset to first page on search
                        }}
                    />
                )}
                <div className="dl2-table-controls-actions">
                    {groupByCol && (
                        <span className="dl2-table-group-chip">
                            Grouped by <b>{groupByCol}</b>
                            <button
                                className="dl2-table-toolbar-btn"
                                title="Remove grouping"
                                aria-label="Remove grouping"
                                onClick={() => setGrouping(null)}
                            >
                                ✕
                            </button>
                        </span>
                    )}
                    {allowColumnHiding && (
                        <button className="dl2-table-toolbar-btn" onClick={openColumnsMenu} title="Show or hide columns">
                            Columns ▾
                        </button>
                    )}
                    {enableExport && (
                        <button className="dl2-table-toolbar-btn" onClick={doExportCSV} title="Download visible data as CSV">
                            Export
                        </button>
                    )}
                    <div className="dl2-table-count">
                        {groupedData
                            ? `${groupedData.length} groups · ${processedData.length} records`
                            : `Showing ${processedData.length} records`}
                    </div>
                </div>
            </div>

            {/* Main Table Rendering */}
            <div
                className="dl2-table-container"
                style={maxHeight !== undefined ? { maxHeight, overflow: 'auto' } : undefined}
            >
                <table className={`dl2-table ${tableStyle}`}>
                    <thead>
                        <tr>
                            {displayColumns.map(col => (
                                <th
                                    key={col}
                                    className={headerClass(col)}
                                    // Reachable by Tab when it does something: Enter/Space sorts,
                                    // Shift+F10 (or the Menu key) opens the header menu.
                                    tabIndex={sortable || contextMenu ? 0 : undefined}
                                    aria-sort={ariaSort(col)}
                                    onClick={(e) => handleSort(col, e.shiftKey)}
                                    onKeyDown={sortable ? activateOnKey((e: React.KeyboardEvent) => handleSort(col, e.shiftKey)) : undefined}
                                    onContextMenu={(e) => openHeaderMenu(e, col)}
                                    title={sortable ? 'Click to sort · Shift+click for multi-sort · Right-click for options' : undefined}
                                >
                                    {col}
                                    {sortIndicator(col)}
                                </th>
                            ))}
                            {totalColCfg && (
                                <th
                                    className={classNames(
                                        'dl2-table-total-col',
                                        'dl2-table-cell--numeric',
                                        useStickyHeader && 'dl2-table-th--sticky'
                                    )}
                                >
                                    {totalColLabel}
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {paginatedGroups ? (
                            paginatedGroups.map(group => (
                                <React.Fragment key={group.keyString}>
                                    <tr
                                        className="dl2-table-group-row"
                                        tabIndex={0}
                                        aria-expanded={!isGroupCollapsed(group.keyString)}
                                        onClick={() => toggleGroup(group.keyString)}
                                        onKeyDown={activateOnKey(() => toggleGroup(group.keyString))}
                                    >
                                        <td colSpan={renderColumnCount}>
                                            <span className="dl2-table-group-caret">
                                                {isGroupCollapsed(group.keyString) ? '▸' : '▾'}
                                            </span>
                                            <b>{groupByCol}:</b> {groupByCol ? cellText(group.key, groupByCol) : renderCell(group.key)}
                                            <span className="dl2-table-group-count">
                                                ({group.rows.length} {group.rows.length === 1 ? 'row' : 'rows'})
                                            </span>
                                            {group.aggregates && Object.entries(group.aggregates).map(([name, value]) => (
                                                <span key={name} className="dl2-table-group-agg">
                                                    {name}: <b>{colFormats[name]
                                                        ? formatValue(value, colFormats[name])
                                                        : (typeof value === 'number' ? +value.toFixed(4) : renderCell(value))}</b>
                                                </span>
                                            ))}
                                        </td>
                                    </tr>
                                    {!isGroupCollapsed(group.keyString) && group.rows.map((row, i) => renderDataRow(row, i, true))}
                                </React.Fragment>
                            ))
                        ) : (
                            paginatedData.map((row, i) => renderDataRow(row, i))
                        )}
                        {((paginatedGroups && paginatedGroups.length === 0) || (!paginatedGroups && paginatedData.length === 0)) && (
                            <tr>
                                <td colSpan={renderColumnCount} className="dl2-table-empty">
                                    No data found
                                </td>
                            </tr>
                        )}
                    </tbody>
                    {(totalRowValues || (totalColCfg && totalRowCfg)) && processedData.length > 0 && (
                        <tfoot>
                            <tr className={`dl2-table-total-row${useStickyHeader ? ' dl2-table-total-row--sticky' : ''}`}>
                                {displayColumns.map((col, colIndex) => {
                                    const value = totalRowValues?.[col];
                                    if (value !== undefined && value !== null) {
                                        return <td key={col} className={columnClass(col)}>{formatTotal(value, colFormats[col])}</td>;
                                    }
                                    // The label cell stays left-aligned even over a numeric column.
                                    return <td key={col}>{colIndex === 0 ? totalRowLabel : ''}</td>;
                                })}
                                {totalColCfg && (
                                    <td className="dl2-table-total-col dl2-table-cell--numeric">
                                        {formatTotal(processedData.reduce((acc, row) => acc + rowTotal(row), 0), totalColFormat)}
                                    </td>
                                )}
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div className="dl2-table-pagination">
                    <button
                        onClick={() => setCurrentPage(Math.max(1, effectivePage - 1))}
                        disabled={effectivePage === 1}
                    >
                        Previous
                    </button>

                    <span className="dl2-table-page-status">
                        Page {effectivePage} of {totalPages}{groupedData ? ' (by group)' : ''}
                    </span>

                    <button
                        onClick={() => setCurrentPage(Math.min(totalPages, effectivePage + 1))}
                        disabled={effectivePage === totalPages}
                    >
                        Next
                    </button>
                </div>
            )}

            {menu && (
                <ContextMenu
                    items={menu.items}
                    position={menu.position}
                    onClose={() => setMenu(null)}
                />
            )}

            {/* Built-in row detail modal (used when no rowModalId is configured) */}
            {detailRow && (
                <Dialog
                    title={rowModalTitle || 'Details'}
                    className="dl2-row-detail-modal"
                    onClose={() => setDetailRow(null)}
                >
                    <table className="dl2-table dl2-row-detail-table">
                        <tbody>
                            {(rowModalColumns && rowModalColumns.length > 0 ? rowModalColumns : displayColumns).map(col => (
                                <tr key={col}>
                                    <th scope="row">{col}</th>
                                    <td>{cellText(detailRow[col], col)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Dialog>
            )}
        </VisualContainer>
    );
};
