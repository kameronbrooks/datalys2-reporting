import React from "react";
import type { ReportVisual, ColorProperty } from "../../lib/types";
export type CalendarView = 'month' | 'week' | 'day';
export interface CalendarProps extends ReportVisual {
    title?: string;
    /**
     * Single date/datetime column — each row becomes a one-day (or one-time)
     * event. Use `startColumn`/`endColumn` instead for spanning events.
     */
    dateColumn?: string | number;
    /** Event start column. Combine with `endColumn` for spanning events. */
    startColumn?: string | number;
    /** Event end column. Optional; a missing/invalid end falls back to the start. */
    endColumn?: string | number;
    /**
     * Column shown as the event title. Default: the first dataset column not
     * used by another mapping.
     */
    titleColumn?: string | number;
    /** Category/tag column — colors events and drives the legend. */
    categoryColumn?: string | number;
    /** Initial view. Default 'month'. */
    defaultView?: CalendarView;
    /** Initial anchor date (ISO string, e.g. "2026-08-01"). Default: today. */
    defaultDate?: string;
    /** First day of the week: 0 = Sunday (default), 1 = Monday. */
    weekStartsOn?: 0 | 1;
    /** Show Saturday/Sunday columns in month/week views. Default true. */
    showWeekends?: boolean;
    /** Week/day views: first visible hour (0-23). Default 0. */
    dayStartHour?: number;
    /** Week/day views: last visible hour (1-24, exclusive). Default 24. */
    dayEndHour?: number;
    /** Pixel height of one hour row in week/day views. Default 48. */
    hourHeight?: number;
    /** Max stacked events per month cell before "+N more". Default 3. */
    maxEventsPerDay?: number;
    /** Time label format on events and the hour gutter. Default '12h'. */
    timeFormat?: '12h' | '24h';
    /** Max height in px of the scrollable week/day time grid. Default 560. */
    maxHeight?: number;
    /** Note shown when the dataset yields no valid events. Default "No events." */
    emptyLabel?: string;
    /** Category palette: scheme name, single color, or color array. Default: the theme's series colors. */
    color?: ColorProperty;
    /** Show the category legend. Default: true when `categoryColumn` is set. */
    showLegend?: boolean;
    /** Legend title. Default "Legend". */
    legendTitle?: string;
    /** Enable the right-click context menu. Default true. */
    contextMenu?: boolean;
    /**
     * Allow opening an event (double-click or context menu) in a detail modal
     * showing the row's values. Defaults to all dataset columns; use
     * `rowModalColumns` to control which are shown.
     */
    rowModal?: boolean;
    /**
     * Open events in a custom modal (from the report's `modals` array) instead
     * of the default detail view. Cards inside the modal can reference the
     * clicked row via {{ row.ColumnName }}. Implies `rowModal`.
     */
    rowModalId?: string;
    /** Columns shown in the DEFAULT event detail modal. */
    rowModalColumns?: string[];
    /** Title of the default event detail modal. Default: "Details". */
    rowModalTitle?: string;
    /**
     * Persist runtime view changes (active month/week/day view) in the
     * browser so they survive reloads. Requires the visual to have an `id`.
     * Default true when an `id` is present. Reset via right-click →
     * "Reset view", or the report-wide reset in the headbar.
     */
    persistState?: boolean;
}
export declare const Calendar: React.FC<CalendarProps>;
