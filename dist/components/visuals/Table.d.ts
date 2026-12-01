import React from "react";
import type { ReportVisual, AggregateColumn, AggFn, Dataset } from "../../lib/types";
import { ColumnFormatsProp, ColumnFormat } from "../../lib/format-utility";
import { ConditionalFormat } from "../../lib/conditional-format-utility";
export interface TableProps extends ReportVisual {
    columns?: string[];
    pageSize?: number;
    tableStyle?: 'plain' | 'bordered' | 'alternating';
    showSearch?: boolean;
    title?: string;
    /** Enable click-to-sort on headers. Default true. */
    sortable?: boolean;
    /** Initial sort keys (multi-sort priority order). */
    defaultSort?: {
        column: string;
        direction: 'asc' | 'desc';
    }[];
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
    totalRow?: boolean | {
        label?: string;
        fns?: Record<string, AggFn>;
    };
    /**
     * Per-row total column appended on the right. `true` sums every numeric
     * visible column; or pass `{ label, columns }` to control which columns
     * are summed.
     */
    totalColumn?: boolean | {
        label?: string;
        columns?: string[];
    };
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
/** Joins the truthy class names; undefined when none apply. */
export declare const classNames: (...names: (string | false | null | undefined)[]) => string | undefined;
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
export declare function numericColumnSet(columns: string[], dataset: Dataset | undefined, records: Record<string, any>[], formats: Record<string, ColumnFormat>): Set<string>;
export declare const Table: React.FC<TableProps>;
