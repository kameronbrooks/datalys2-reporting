import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ColorProperty, Dataset } from "../../lib/types";
import {
    isDate, printDate,
    MONTH_NAMES, MONTH_NAMES_SHORT, WEEKDAY_NAMES, WEEKDAY_NAMES_SHORT,
    startOfUTCDay, addUTCDays, addUTCMonths, startOfUTCWeek, startOfUTCMonth, endOfUTCMonth,
    isSameUTCDay, dateKeyUTC, diffUTCDays, formatTimeUTC, formatHourLabel
} from "../../lib/date-utility";
import { findColumnIndex, toRecords, convertToDate } from "../../lib/dataset-utility";
import { seriesColors, getColor } from "../../lib/color-utility";
import { loadVisualState, saveVisualState, clearVisualState } from "../../lib/state-persistence";
import { ContextMenu, ContextMenuItem } from "../ContextMenu";
import { Dialog } from "../Dialog";
import { activateOnKey } from "../../lib/focus-utility";
import { VisualContainer, DEFAULT_CARD_PADDING } from "./VisualContainer";
import { datasetLoadState } from "./dataset-load-state";
import { VisualLegend, VisualLegendItem } from "./VisualLegend";
import { ChartTooltip, type ChartTooltipRow } from "./chart/ChartTooltip";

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

/** The slice of calendar view state that persists across reloads. */
interface PersistedCalendarState {
    view?: CalendarView;
}

interface MenuState {
    position: { x: number; y: number };
    items: ContextMenuItem[];
}

/** A dataset row normalized into a renderable calendar event. */
interface CalendarEvent {
    /** The original record, passed untouched to detail modals. */
    row: Record<string, any>;
    title: string;
    /** Event start. All-day events are normalized to UTC midnight. */
    start: Date;
    /** Event end (>= start). Inclusive day for all-day events; instant for timed. */
    end: Date;
    allDay: boolean;
    multiDay: boolean;
    categoryKey: string | null;
    color: string;
}

/** A bar segment of an event clipped to one week row of visible days. */
interface BarSegment {
    event: CalendarEvent;
    /** Index of the first covered day within the week's visible days. */
    startIdx: number;
    /** Index of the last covered day (inclusive). */
    endIdx: number;
    continuesLeft: boolean;
    continuesRight: boolean;
    lane: number;
}

/** A timed event clipped to one day column of the week/day time grid. */
interface TimedSegment {
    event: CalendarEvent;
    /** Minutes from the day's UTC midnight, clamped to the visible hour range. */
    startMin: number;
    endMin: number;
    /** True when the event extends past the visible range at that edge. */
    clippedTop: boolean;
    clippedBottom: boolean;
    col: number;
    colCount: number;
}

interface HoverState {
    x: number;
    y: number;
    event: CalendarEvent;
}

const CATEGORY_NONE = '(none)';
const DAY_NUMBER_HEIGHT = 26;
const LANE_PITCH = 24;
const BAR_HEIGHT = 20;
const MORE_ROW_HEIGHT = 20;
const ALLDAY_MAX_LANES = 3;
const MIN_TIMED_BLOCK_PX = 20;
/** Display duration (minutes) for point-in-time events in the time grid. */
const POINT_EVENT_MINUTES = 30;

/** Translucent fill derived from the event color; legible on light and dark. */
function tintColor(color: string): string {
    const c = d3.color(color);
    // A CSS variable (the theme's series colors) cannot be parsed here; the browser mixes it instead.
    if (!c) return `color-mix(in srgb, ${color} 16%, transparent)`;
    c.opacity = 0.16;
    return c.formatRgb();
}

/** Coerces a cell value to a valid Date, or null. */
function coerceDate(value: any): Date | null {
    if (isDate(value)) return value;
    const converted = convertToDate(value);
    return isDate(converted) ? converted : null;
}

function isMidnightUTC(d: Date): boolean {
    return d.getUTCHours() === 0 && d.getUTCMinutes() === 0
        && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0;
}

/**
 * Last UTC day a timed event occupies. An end at exactly midnight belongs to
 * the previous day (an event ending 00:00 Aug 5 runs through the Aug 4 night).
 */
function lastOccupiedDay(event: CalendarEvent): Date {
    if (event.allDay) return startOfUTCDay(event.end);
    if (isMidnightUTC(event.end) && event.end.getTime() > event.start.getTime()) {
        return addUTCDays(startOfUTCDay(event.end), -1);
    }
    return startOfUTCDay(event.end);
}

/**
 * Assigns lanes to the events overlapping one week row of visible days.
 * Spanning (all-day/multi-day) events claim lanes first, then single-day
 * timed chips fill in — the standard month-grid stacking order.
 */
function layoutWeekLanes(events: CalendarEvent[], days: Date[]): BarSegment[] {
    if (days.length === 0) return [];
    const first = days[0];
    const last = days[days.length - 1];
    const segments: BarSegment[] = [];

    for (const event of events) {
        const eventStart = startOfUTCDay(event.start);
        const eventEnd = lastOccupiedDay(event);
        const startIdx = Math.max(0, diffUTCDays(first, eventStart));
        const endIdx = Math.min(days.length - 1, diffUTCDays(first, eventEnd));
        if (endIdx < 0 || startIdx > days.length - 1 || endIdx < startIdx) continue;
        segments.push({
            event,
            startIdx,
            endIdx,
            continuesLeft: eventStart.getTime() < first.getTime(),
            continuesRight: eventEnd.getTime() > last.getTime(),
            lane: 0
        });
    }

    const isSpanning = (s: BarSegment) => s.event.allDay || s.event.multiDay;
    segments.sort((a, b) =>
        Number(isSpanning(b)) - Number(isSpanning(a))
        || a.startIdx - b.startIdx
        || (b.endIdx - b.startIdx) - (a.endIdx - a.startIdx)
        || a.event.start.getTime() - b.event.start.getTime()
        || a.event.title.localeCompare(b.event.title)
    );

    const lanes: BarSegment[][] = [];
    for (const seg of segments) {
        let lane = 0;
        while (lanes[lane] && lanes[lane].some(s => seg.startIdx <= s.endIdx && seg.endIdx >= s.startIdx)) {
            lane++;
        }
        (lanes[lane] = lanes[lane] || []).push(seg);
        seg.lane = lane;
    }
    return segments;
}

/**
 * Side-by-side layout for overlapping timed events in one day column:
 * transitively-overlapping events form a cluster; within a cluster each event
 * takes the first free column and all share the cluster's column count.
 */
function layoutOverlaps(segments: TimedSegment[]): void {
    segments.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
    const clusters: TimedSegment[][] = [];
    let cluster: TimedSegment[] = [];
    let clusterEnd = -1;
    for (const seg of segments) {
        if (cluster.length > 0 && seg.startMin >= clusterEnd) {
            clusters.push(cluster);
            cluster = [];
            clusterEnd = -1;
        }
        cluster.push(seg);
        clusterEnd = Math.max(clusterEnd, seg.endMin);
    }
    if (cluster.length > 0) clusters.push(cluster);

    for (const group of clusters) {
        const columnEnds: number[] = [];
        for (const seg of group) {
            let col = columnEnds.findIndex(end => end <= seg.startMin);
            if (col < 0) {
                col = columnEnds.length;
                columnEnds.push(seg.endMin);
            } else {
                columnEnds[col] = seg.endMin;
            }
            seg.col = col;
        }
        group.forEach(seg => { seg.colCount = columnEnds.length; });
    }
}

/** Resolves a column mapping to the column's name, or undefined. */
function mappedColumnName(column: string | number | undefined, dataset: Dataset): string | undefined {
    if (column === undefined || column === null || column === '') return undefined;
    const idx = findColumnIndex(column, dataset);
    return idx === undefined ? undefined : dataset.columns[idx];
}

export const Calendar: React.FC<CalendarProps> = ({
    datasetId,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    dateColumn,
    startColumn,
    endColumn,
    titleColumn,
    categoryColumn,
    defaultView = 'month',
    defaultDate,
    weekStartsOn = 0,
    showWeekends = true,
    dayStartHour = 0,
    dayEndHour = 24,
    hourHeight = 48,
    maxEventsPerDay = 3,
    timeFormat = '12h',
    maxHeight = 560,
    emptyLabel = 'No events.',
    color,
    showLegend,
    legendTitle,
    contextMenu = true,
    rowModal,
    rowModalId,
    rowModalColumns,
    rowModalTitle,
    persistState,
    id
}) => {
    const ctx = useContext(AppContext);
    const dataset = ctx.datasets[datasetId];
    const rowOpenEnabled = rowModal === true || !!rowModalId;

    // Printing shows every event: the lane caps that produce "+N more" would
    // otherwise leave those events out of the printed page entirely.
    const printMode = !!ctx.printMode;
    const eventLaneCap = printMode ? Number.MAX_SAFE_INTEGER : maxEventsPerDay;
    const allDayLaneCap = printMode ? Number.MAX_SAFE_INTEGER : ALLDAY_MAX_LANES;

    const weekStart: 0 | 1 = weekStartsOn === 1 ? 1 : 0;
    const startHour = Math.max(0, Math.min(23, Math.floor(dayStartHour)));
    const endHour = Math.max(startHour + 1, Math.min(24, Math.ceil(dayEndHour)));
    const visibleStartMin = startHour * 60;
    const visibleEndMin = endHour * 60;

    const initialView: CalendarView =
        defaultView === 'week' || defaultView === 'day' ? defaultView : 'month';
    const initialAnchor = useMemo(() => {
        if (defaultDate) {
            const parsed = new Date(defaultDate);
            if (isDate(parsed)) return startOfUTCDay(parsed);
        }
        return startOfUTCDay(new Date());
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // View-state persistence: on by default when the visual has an id.
    const persistenceEnabled = (persistState ?? true) && !!id;
    const savedState = useMemo<PersistedCalendarState | null>(
        () => persistenceEnabled ? loadVisualState<PersistedCalendarState>(id!) : null,
        // Load once per mount.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );

    const [view, setView] = useState<CalendarView>(() => {
        const saved = savedState?.view;
        return saved === 'month' || saved === 'week' || saved === 'day' ? saved : initialView;
    });
    const [anchor, setAnchor] = useState<Date>(initialAnchor);
    const [menu, setMenu] = useState<MenuState | null>(null);
    const [detailRow, setDetailRow] = useState<any | null>(null);
    const [hover, setHover] = useState<HoverState | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    // Bumped by "Reset view" so the save effect can tell a reset apart from
    // a user change.
    const [resetCount, setResetCount] = useState(0);
    const handledResetRef = useRef(0);

    // Save view state on change (skipping the initial render so untouched
    // calendars leave no storage entries behind).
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
        saveVisualState(id!, { view } satisfies PersistedCalendarState);
    }, [persistenceEnabled, id, view, resetCount]);

    /** Clears saved state and restores the config-defined defaults. */
    const resetViewState = () => {
        if (persistenceEnabled) clearVisualState(id!);
        setResetCount(count => count + 1);
        setView(initialView);
        setAnchor(initialAnchor);
    };

    /** Opens the detail view for an event — custom modal if configured, else the built-in one. */
    const openRowDetails = (row: any) => {
        if (!rowOpenEnabled) return;
        if (rowModalId) {
            ctx.openModal(rowModalId, { row, datasetId });
        } else {
            setDetailRow(row);
        }
    };

    // Re-render every minute so the current-time indicator stays honest.
    const [, setNowTick] = useState(0);
    useEffect(() => {
        if (view === 'month') return;
        const timer = window.setInterval(() => setNowTick(n => n + 1), 60000);
        return () => window.clearInterval(timer);
    }, [view]);

    const startColName = dataset
        ? (mappedColumnName(dateColumn, dataset) ?? mappedColumnName(startColumn, dataset))
        : undefined;
    // endColumn only applies to start/end mapping; dateColumn events are single-date.
    const endColName = dataset && dateColumn === undefined
        ? mappedColumnName(endColumn, dataset)
        : undefined;
    const categoryColName = dataset ? mappedColumnName(categoryColumn, dataset) : undefined;

    const palette = useMemo(() => {
        return seriesColors(color);
    }, [color]);

    /** Normalizes dataset rows into sorted calendar events + category order. */
    const { events, categories } = useMemo(() => {
        const empty = { events: [] as CalendarEvent[], categories: [] as string[] };
        if (!dataset || !startColName) return empty;

        const records = toRecords(dataset);
        const titleColName = mappedColumnName(titleColumn, dataset)
            ?? (dataset.columns || []).find(c =>
                c !== startColName && c !== endColName && c !== categoryColName);
        const startDtype = dataset.dtypes?.[dataset.columns.indexOf(startColName)];

        const categoryOrder: string[] = [];
        const result: CalendarEvent[] = [];
        let skipped = 0;

        for (const row of records) {
            const start = coerceDate(row[startColName]);
            if (!start) {
                skipped++;
                continue;
            }
            let end = endColName ? coerceDate(row[endColName]) : null;
            if (!end || end.getTime() < start.getTime()) end = start;

            // date dtype → all-day; datetime → timed; unknown → midnight heuristic.
            const allDay = startDtype === 'date'
                || (startDtype !== 'datetime' && isMidnightUTC(start) && isMidnightUTC(end));

            let categoryKey: string | null = null;
            if (categoryColName) {
                const raw = row[categoryColName];
                categoryKey = raw === null || raw === undefined || raw === '' ? CATEGORY_NONE : String(raw);
                if (!categoryOrder.includes(categoryKey)) categoryOrder.push(categoryKey);
            }

            const titleValue = titleColName ? row[titleColName] : undefined;
            const eventTitle = titleValue === null || titleValue === undefined
                ? '(untitled)'
                : (isDate(titleValue) ? printDate(titleValue, undefined, true) : String(titleValue));

            const normStart = allDay ? startOfUTCDay(start) : start;
            const normEnd = allDay ? startOfUTCDay(end) : end;
            const occupiedEnd = allDay
                ? normEnd
                : (isMidnightUTC(normEnd) && normEnd.getTime() > normStart.getTime()
                    ? addUTCDays(startOfUTCDay(normEnd), -1)
                    : startOfUTCDay(normEnd));
            result.push({
                row,
                title: eventTitle,
                start: normStart,
                end: normEnd,
                allDay,
                multiDay: !isSameUTCDay(normStart, occupiedEnd),
                categoryKey,
                color: ''
            });
        }

        for (const event of result) {
            const catIndex = event.categoryKey === null ? 0 : categoryOrder.indexOf(event.categoryKey);
            event.color = getColor(palette, Math.max(0, catIndex));
        }

        const spanRank = (e: CalendarEvent) => (e.allDay || e.multiDay ? 0 : 1);
        result.sort((a, b) =>
            spanRank(a) - spanRank(b)
            || a.start.getTime() - b.start.getTime()
            || a.title.localeCompare(b.title)
        );

        if (skipped > 0) {
            console.warn(`[datalys2] calendar${id ? ` "${id}"` : ''}: skipped ${skipped} row(s) with a missing or unparseable date in "${startColName}".`);
        }
        return { events: result, categories: categoryOrder };
    }, [dataset, startColName, endColName, categoryColName, titleColumn, palette, id]);

    const legendItems: VisualLegendItem[] = useMemo(
        () => categories.map((cat, i) => ({ key: cat, label: cat, fill: getColor(palette, i) })),
        [categories, palette]
    );
    const legendVisible = (showLegend ?? !!categoryColName) && legendItems.length > 0;

    const isVisibleDay = (day: Date) => showWeekends || (day.getUTCDay() !== 0 && day.getUTCDay() !== 6);

    /** Steps to the adjacent visible day, skipping hidden weekends. */
    const nextVisibleDay = (day: Date, dir: 1 | -1): Date => {
        let next = addUTCDays(day, dir);
        while (!isVisibleDay(next)) next = addUTCDays(next, dir);
        return next;
    };

    const step = (dir: 1 | -1) => {
        setAnchor(a =>
            view === 'month' ? startOfUTCMonth(addUTCMonths(startOfUTCMonth(a), dir))
                : view === 'week' ? addUTCDays(a, 7 * dir)
                    : nextVisibleDay(a, dir)
        );
    };
    const goToday = () => setAnchor(startOfUTCDay(new Date()));
    const goToDay = (day: Date) => {
        setAnchor(day);
        setView('day');
    };

    /** Visible days of the week containing `day`. */
    const weekDays = (day: Date): Date[] => {
        const start = startOfUTCWeek(day, weekStart);
        const days: Date[] = [];
        for (let i = 0; i < 7; i++) {
            const d = addUTCDays(start, i);
            if (isVisibleDay(d)) days.push(d);
        }
        return days;
    };

    const gridDays: Date[] = view === 'day'
        ? [isVisibleDay(anchor) ? anchor : nextVisibleDay(anchor, 1)]
        : weekDays(anchor);

    // Auto-scroll the time grid to the first event (or a sane morning hour).
    // Besides view/date changes this runs once when the grid first has data
    // to show — a remote dataset arrives after mount — but not again on
    // later refreshes, which would yank the reader's scroll position.
    const anchorKey = dateKeyUTC(anchor);
    const gridReady = !!dataset && !ctx.datasetStatus?.[datasetId];
    const hadEventsRef = useRef(false);
    if (events.length > 0) hadEventsRef.current = true;
    const hadEvents = hadEventsRef.current;
    useEffect(() => {
        if (view === 'month') return;
        const el = scrollRef.current;
        if (!el) return;
        let earliest: number | null = null;
        for (const day of gridDays) {
            for (const seg of timedSegmentsForDay(day)) {
                earliest = earliest === null ? seg.startMin : Math.min(earliest, seg.startMin);
            }
        }
        const target = earliest ?? Math.min(Math.max(visibleStartMin, 7 * 60), visibleEndMin - 60);
        el.scrollTop = Math.max(0, ((target - visibleStartMin) / 60) * hourHeight - 8);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [view, anchorKey, gridReady, hadEvents]);

    const today = startOfUTCDay(new Date());

    const eventRangeText = (event: CalendarEvent): string => {
        if (event.allDay) {
            return event.multiDay
                ? `${printDate(event.start, undefined, true)} – ${printDate(event.end, undefined, true)}`
                : printDate(event.start, undefined, true);
        }
        const startText = `${printDate(event.start, undefined, true)} ${formatTimeUTC(event.start, timeFormat)}`;
        if (event.end.getTime() === event.start.getTime()) return startText;
        const endText = isSameUTCDay(event.start, event.end)
            ? formatTimeUTC(event.end, timeFormat)
            : `${printDate(event.end, undefined, true)} ${formatTimeUTC(event.end, timeFormat)}`;
        return `${startText} – ${endText}`;
    };

    /** Tooltip rows for an event: when it happens, then its category beside the category's color. */
    const eventTooltipRows = (event: CalendarEvent): ChartTooltipRow[] => {
        const rows: ChartTooltipRow[] = [{ label: 'When', value: eventRangeText(event) }];
        if (event.categoryKey) {
            rows.push({ color: event.color, label: categoryColName ?? 'Category', value: event.categoryKey });
        }
        return rows;
    };

    const openEventMenu = (e: React.MouseEvent, event?: CalendarEvent) => {
        if (!contextMenu) return;
        e.preventDefault();
        e.stopPropagation();
        const items: ContextMenuItem[] = [];
        if (event && rowOpenEnabled) {
            items.push(
                { label: 'Open details', onClick: () => openRowDetails(event.row) },
                { separator: true }
            );
        }
        items.push(
            { label: 'Go to today', onClick: goToday },
            { separator: true },
            { label: 'Month view', checked: view === 'month', onClick: () => setView('month') },
            { label: 'Week view', checked: view === 'week', onClick: () => setView('week') },
            { label: 'Day view', checked: view === 'day', onClick: () => setView('day') },
            { separator: true },
            { label: 'Reset view', onClick: resetViewState }
        );
        setMenu({ position: { x: e.clientX, y: e.clientY }, items });
    };

    /**
     * Pointer and keyboard behaviour of an event bar or block. An event that
     * opens details is a Tab stop: Enter or Space opens it, and focusing it
     * shows the same tooltip as hovering.
     */
    const barMouseHandlers = (event: CalendarEvent) => ({
        onDoubleClick: rowOpenEnabled ? () => openRowDetails(event.row) : undefined,
        onContextMenu: (e: React.MouseEvent) => openEventMenu(e, event),
        onMouseMove: (e: React.MouseEvent) => setHover({ x: e.clientX, y: e.clientY, event }),
        onMouseLeave: () => setHover(null),
        ...(rowOpenEnabled ? {
            role: 'button',
            tabIndex: 0,
            'aria-label': `${event.title}, ${eventRangeText(event)}`,
            onKeyDown: activateOnKey(() => openRowDetails(event.row)),
            onFocus: (e: React.FocusEvent<HTMLElement>) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setHover({ x: rect.left, y: rect.bottom, event });
            },
            onBlur: () => setHover(null)
        } : {})
    });

    /** Makes a date label behave as a button that opens that day's view. */
    const dayButtonProps = (day: Date) => ({
        role: 'button',
        tabIndex: 0,
        'aria-label': `${WEEKDAY_NAMES[day.getUTCDay()]}, ${MONTH_NAMES[day.getUTCMonth()]} ${day.getUTCDate()}, ${day.getUTCFullYear()}: open day view`,
        onClick: () => goToDay(day),
        onKeyDown: activateOnKey(() => goToDay(day))
    });

    /**
     * Single-day timed events clipped to one day column's visible hours.
     * All-day and multi-day events render as bars in the all-day section
     * instead, so they are excluded here.
     */
    function timedSegmentsForDay(day: Date): TimedSegment[] {
        const dayStart = day.getTime();
        const dayEnd = dayStart + 86400000;
        const segments: TimedSegment[] = [];
        for (const event of events) {
            if (event.allDay || event.multiDay) continue;
            const start = event.start.getTime();
            // Short events are padded to a readable block, but never past the
            // end of their own day (that would draw a ghost block at 12 AM
            // on the next day).
            const startDayEnd = startOfUTCDay(event.start).getTime() + 86400000;
            const end = Math.max(
                event.end.getTime(),
                Math.min(start + POINT_EVENT_MINUTES * 60000, startDayEnd)
            );
            if (end <= dayStart || start >= dayEnd) continue;
            const rawStartMin = Math.max(0, (start - dayStart) / 60000);
            const rawEndMin = Math.min(1440, (end - dayStart) / 60000);
            // Clamp to the visible hour range; fully-outside events become
            // edge stubs so they stay discoverable.
            const startMin = Math.min(Math.max(rawStartMin, visibleStartMin), visibleEndMin - 1);
            const endMin = Math.max(Math.min(rawEndMin, visibleEndMin), startMin + 1);
            segments.push({
                event,
                startMin,
                endMin,
                clippedTop: rawStartMin < visibleStartMin,
                clippedBottom: rawEndMin > visibleEndMin,
                col: 0,
                colCount: 1
            });
        }
        layoutOverlaps(segments);
        return segments;
    }

    // ---- Guard rails --------------------------------------------------

    const loadState = datasetLoadState(ctx, datasetId);
    if (loadState || !dataset) {
        return loadState ?? <div className="dl2-render-error" style={{ padding: DEFAULT_CARD_PADDING }}>Dataset '{datasetId}' not found.</div>;
    }

    if (!startColName) {
        return (
            <VisualContainer padding={padding} margin={margin} border={border} shadow={shadow} flex={flex} title={title} description={description}>
                <div className="dl2-render-error">
                    Calendar needs a "dateColumn" (single date) or a "startColumn" (with optional "endColumn") mapped to a column of dataset '{datasetId}'.
                </div>
            </VisualContainer>
        );
    }

    // ---- Shared chrome ------------------------------------------------

    const rangeLabel = (): string => {
        if (view === 'month') {
            return `${MONTH_NAMES[anchor.getUTCMonth()]} ${anchor.getUTCFullYear()}`;
        }
        if (view === 'day') {
            const day = gridDays[0];
            return `${WEEKDAY_NAMES[day.getUTCDay()]}, ${MONTH_NAMES_SHORT[day.getUTCMonth()]} ${day.getUTCDate()}, ${day.getUTCFullYear()}`;
        }
        const first = gridDays[0];
        const last = gridDays[gridDays.length - 1];
        const firstLabel = `${MONTH_NAMES_SHORT[first.getUTCMonth()]} ${first.getUTCDate()}`;
        if (first.getUTCFullYear() !== last.getUTCFullYear()) {
            return `${firstLabel}, ${first.getUTCFullYear()} – ${MONTH_NAMES_SHORT[last.getUTCMonth()]} ${last.getUTCDate()}, ${last.getUTCFullYear()}`;
        }
        const lastLabel = first.getUTCMonth() === last.getUTCMonth()
            ? `${last.getUTCDate()}`
            : `${MONTH_NAMES_SHORT[last.getUTCMonth()]} ${last.getUTCDate()}`;
        return `${firstLabel} – ${lastLabel}, ${last.getUTCFullYear()}`;
    };

    const renderToolbar = () => (
        <div className="dl2-calendar-toolbar">
            <div className="dl2-calendar-toolbar-nav">
                <button className="dl2-calendar-nav-btn" onClick={() => step(-1)} title="Previous" aria-label={`Previous ${view}`}>◀</button>
                <button className="dl2-calendar-nav-btn" onClick={() => step(1)} title="Next" aria-label={`Next ${view}`}>▶</button>
                <button className="dl2-calendar-today-btn" onClick={goToday}>Today</button>
            </div>
            <div className="dl2-calendar-range-label">{rangeLabel()}</div>
            <div className="dl2-calendar-view-switch">
                {(['month', 'week', 'day'] as CalendarView[]).map(v => (
                    <button
                        key={v}
                        className={`dl2-calendar-view-btn${view === v ? ' dl2-calendar-view-btn--active' : ''}`}
                        aria-pressed={view === v}
                        onClick={() => setView(v)}
                    >
                        {v.charAt(0).toUpperCase() + v.slice(1)}
                    </button>
                ))}
            </div>
        </div>
    );

    const renderEventBarContent = (event: CalendarEvent, continuesLeft: boolean) => (
        <>
            {continuesLeft && <span className="dl2-calendar-event-cont">«</span>}
            {!event.allDay && !event.multiDay && (
                <span className="dl2-calendar-event-time">{formatTimeUTC(event.start, timeFormat)}</span>
            )}
            <span className="dl2-calendar-event-title">{event.title}</span>
        </>
    );

    /**
     * One week row: a grid of day cells plus absolutely-positioned event bars
     * spanning the days they cover (lanes beyond the cap collapse to "+N more").
     */
    const renderWeekRow = (days: Date[], weekIndex: number, inMonth: boolean) => {
        const segments = layoutWeekLanes(events, days);
        const visibleSegments = segments.filter(s => s.lane < eventLaneCap);
        const hiddenPerDay = days.map((_, idx) =>
            segments.filter(s => s.lane >= eventLaneCap && s.startIdx <= idx && s.endIdx >= idx).length
        );
        const usedLanes = segments.reduce((max, s) => Math.max(max, s.lane + 1), 0);
        const cellMinHeight = DAY_NUMBER_HEIGHT
            + Math.min(eventLaneCap, Math.max(usedLanes, maxEventsPerDay)) * LANE_PITCH
            + MORE_ROW_HEIGHT;

        return (
            <div key={weekIndex} className="dl2-calendar-week" style={{ position: 'relative' }}>
                <div style={{ display: 'grid', gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
                    {days.map((day, idx) => {
                        const outMonth = inMonth && day.getUTCMonth() !== anchor.getUTCMonth();
                        const isToday = isSameUTCDay(day, today);
                        const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
                        const classes = [
                            'dl2-calendar-day-cell',
                            outMonth ? 'dl2-calendar-day-cell--out-month' : '',
                            isToday ? 'dl2-calendar-day-cell--today' : '',
                            weekend ? 'dl2-calendar-day-cell--weekend' : ''
                        ].filter(Boolean).join(' ');
                        return (
                            <div key={idx} className={classes} style={{ minHeight: cellMinHeight }}>
                                <div
                                    className={`dl2-calendar-day-number${isToday ? ' dl2-calendar-day-number--today' : ''}`}
                                    {...dayButtonProps(day)}
                                    title="Open day view"
                                >
                                    {day.getUTCDate() === 1 ? `${MONTH_NAMES_SHORT[day.getUTCMonth()]} 1` : day.getUTCDate()}
                                </div>
                                {hiddenPerDay[idx] > 0 && (
                                    <button className="dl2-calendar-more-btn" onClick={() => goToDay(day)}>
                                        +{hiddenPerDay[idx]} more
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
                {visibleSegments.map((seg, i) => {
                    const widthPct = ((seg.endIdx - seg.startIdx + 1) / days.length) * 100;
                    const leftPct = (seg.startIdx / days.length) * 100;
                    const classes = [
                        'dl2-calendar-event-bar',
                        seg.event.allDay || seg.event.multiDay ? 'dl2-calendar-event-bar--all-day' : '',
                        seg.continuesLeft ? 'dl2-calendar-event-bar--continues-left' : '',
                        seg.continuesRight ? 'dl2-calendar-event-bar--continues-right' : ''
                    ].filter(Boolean).join(' ');
                    return (
                        <div
                            key={i}
                            className={classes}
                            style={{
                                position: 'absolute',
                                top: DAY_NUMBER_HEIGHT + seg.lane * LANE_PITCH,
                                left: `calc(${leftPct}% + 2px)`,
                                width: `calc(${widthPct}% - 5px)`,
                                height: BAR_HEIGHT,
                                backgroundColor: tintColor(seg.event.color),
                                borderLeftColor: seg.event.color,
                                cursor: rowOpenEnabled ? 'pointer' : 'default'
                            }}
                            {...barMouseHandlers(seg.event)}
                        >
                            {renderEventBarContent(seg.event, seg.continuesLeft)}
                        </div>
                    );
                })}
            </div>
        );
    };

    const renderWeekdayHeader = (days: Date[]) => (
        <div className="dl2-calendar-weekdays" style={{ display: 'grid', gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
            {days.map((day, i) => (
                <div key={i} className="dl2-calendar-weekday">{WEEKDAY_NAMES_SHORT[day.getUTCDay()]}</div>
            ))}
        </div>
    );

    // ---- Month view ---------------------------------------------------

    const renderMonthView = () => {
        const monthEnd = endOfUTCMonth(anchor);
        const weeks: Date[][] = [];
        let cursor = startOfUTCWeek(startOfUTCMonth(anchor), weekStart);
        while (cursor.getTime() <= monthEnd.getTime()) {
            const days: Date[] = [];
            for (let i = 0; i < 7; i++) {
                const d = addUTCDays(cursor, i);
                if (isVisibleDay(d)) days.push(d);
            }
            weeks.push(days);
            cursor = addUTCDays(cursor, 7);
        }
        return (
            <div className="dl2-calendar-month-grid">
                {renderWeekdayHeader(weeks[0])}
                {weeks.map((days, i) => renderWeekRow(days, i, true))}
            </div>
        );
    };

    // ---- Week / day views ---------------------------------------------

    const renderTimeGridView = () => {
        const days = gridDays;
        const spanningEvents = events.filter(e => e.allDay || e.multiDay);
        const allDaySegments = layoutWeekLanes(spanningEvents, days);
        const visibleAllDay = allDaySegments.filter(s => s.lane < allDayLaneCap);
        const hiddenAllDayPerDay = days.map((_, idx) =>
            allDaySegments.filter(s => s.lane >= allDayLaneCap && s.startIdx <= idx && s.endIdx >= idx).length
        );
        const allDayLanes = Math.min(
            allDayLaneCap,
            allDaySegments.reduce((max, s) => Math.max(max, s.lane + 1), 0)
        );
        const allDayHeight = allDayLanes * LANE_PITCH + (hiddenAllDayPerDay.some(n => n > 0) ? MORE_ROW_HEIGHT : 0);
        const gridHeight = ((visibleEndMin - visibleStartMin) / 60) * hourHeight;
        const hours: number[] = [];
        for (let h = startHour; h < endHour; h++) hours.push(h);
        const now = new Date();
        const nowMin = now.getUTCHours() * 60 + now.getUTCMinutes();

        return (
            <div className="dl2-calendar-timegrid">
                {/* Day headers */}
                <div style={{ display: 'flex' }}>
                    <div className="dl2-calendar-gutter-spacer" />
                    <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
                        {days.map((day, i) => {
                            const isToday = isSameUTCDay(day, today);
                            return (
                                <div
                                    key={i}
                                    className={`dl2-calendar-col-header${isToday ? ' dl2-calendar-col-header--today' : ''}`}
                                    {...(view === 'week' ? dayButtonProps(day) : {})}
                                    title={view === 'week' ? 'Open day view' : undefined}
                                    style={view === 'week' ? { cursor: 'pointer' } : undefined}
                                >
                                    <span className="dl2-calendar-col-header-weekday">{WEEKDAY_NAMES_SHORT[day.getUTCDay()]}</span>
                                    <span className={`dl2-calendar-col-header-daynum${isToday ? ' dl2-calendar-col-header-daynum--today' : ''}`}>
                                        {day.getUTCDate()}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* All-day row */}
                {allDaySegments.length > 0 && (
                    <div style={{ display: 'flex' }}>
                        <div className="dl2-calendar-gutter-spacer dl2-calendar-allday-label">all-day</div>
                        <div className="dl2-calendar-allday-row" style={{ flex: 1, position: 'relative', minHeight: allDayHeight + 4 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: `repeat(${days.length}, 1fr)`, height: '100%', position: 'absolute', inset: 0 }}>
                                {days.map((_, idx) => (
                                    <div key={idx} className="dl2-calendar-allday-cell">
                                        {hiddenAllDayPerDay[idx] > 0 && (
                                            <button
                                                className="dl2-calendar-more-btn"
                                                style={{ position: 'absolute', bottom: 0 }}
                                                onClick={() => goToDay(days[idx])}
                                            >
                                                +{hiddenAllDayPerDay[idx]} more
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                            {visibleAllDay.map((seg, i) => {
                                const widthPct = ((seg.endIdx - seg.startIdx + 1) / days.length) * 100;
                                const leftPct = (seg.startIdx / days.length) * 100;
                                const classes = [
                                    'dl2-calendar-event-bar',
                                    'dl2-calendar-event-bar--all-day',
                                    seg.continuesLeft ? 'dl2-calendar-event-bar--continues-left' : '',
                                    seg.continuesRight ? 'dl2-calendar-event-bar--continues-right' : ''
                                ].filter(Boolean).join(' ');
                                return (
                                    <div
                                        key={i}
                                        className={classes}
                                        style={{
                                            position: 'absolute',
                                            top: 2 + seg.lane * LANE_PITCH,
                                            left: `calc(${leftPct}% + 2px)`,
                                            width: `calc(${widthPct}% - 5px)`,
                                            height: BAR_HEIGHT,
                                            backgroundColor: tintColor(seg.event.color),
                                            borderLeftColor: seg.event.color,
                                            cursor: rowOpenEnabled ? 'pointer' : 'default'
                                        }}
                                        {...barMouseHandlers(seg.event)}
                                    >
                                        {renderEventBarContent(seg.event, seg.continuesLeft)}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Scrollable hour grid */}
                <div className="dl2-calendar-timegrid-scroll" ref={scrollRef} style={{ maxHeight }}>
                    <div style={{ display: 'flex' }}>
                        <div className="dl2-calendar-hour-gutter" style={{ height: gridHeight }}>
                            {hours.map(h => (
                                <div key={h} className="dl2-calendar-hour-label" style={{ height: hourHeight }}>
                                    {formatHourLabel(h, 0, timeFormat)}
                                </div>
                            ))}
                        </div>
                        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
                            {days.map((day, dayIdx) => {
                                const segments = timedSegmentsForDay(day);
                                const isToday = isSameUTCDay(day, today);
                                const showNowLine = isToday && nowMin >= visibleStartMin && nowMin <= visibleEndMin;
                                return (
                                    <div key={dayIdx} className="dl2-calendar-day-col" style={{ height: gridHeight, position: 'relative' }}>
                                        {hours.map(h => (
                                            <div key={h} className="dl2-calendar-hour-cell" style={{ height: hourHeight }} />
                                        ))}
                                        {segments.map((seg, i) => {
                                            const top = ((seg.startMin - visibleStartMin) / 60) * hourHeight;
                                            const height = Math.max(MIN_TIMED_BLOCK_PX, ((seg.endMin - seg.startMin) / 60) * hourHeight - 2);
                                            const showRange = height >= 34;
                                            return (
                                                <div
                                                    key={i}
                                                    className="dl2-calendar-time-event"
                                                    style={{
                                                        position: 'absolute',
                                                        top,
                                                        height,
                                                        left: `calc(${(seg.col / seg.colCount) * 100}% + 1px)`,
                                                        width: `calc(${100 / seg.colCount}% - 4px)`,
                                                        backgroundColor: tintColor(seg.event.color),
                                                        borderLeftColor: seg.event.color,
                                                        cursor: rowOpenEnabled ? 'pointer' : 'default'
                                                    }}
                                                    {...barMouseHandlers(seg.event)}
                                                >
                                                    <div className="dl2-calendar-time-event-title">
                                                        {seg.clippedTop ? '▲ ' : ''}{seg.event.title}
                                                    </div>
                                                    {showRange && (
                                                        <div className="dl2-calendar-time-event-range">
                                                            {formatTimeUTC(seg.event.start, timeFormat)} – {formatTimeUTC(seg.event.end, timeFormat)}
                                                            {seg.clippedBottom ? ' ▼' : ''}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {showNowLine && (
                                            <div
                                                className="dl2-calendar-now-line"
                                                style={{ top: ((nowMin - visibleStartMin) / 60) * hourHeight }}
                                            >
                                                <div className="dl2-calendar-now-dot" />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // ---- Render -------------------------------------------------------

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
            <div className="dl2-calendar" onContextMenu={(e) => openEventMenu(e)}>
                {renderToolbar()}
                {events.length === 0 && (
                    <div className="dl2-calendar-empty-note">{emptyLabel}</div>
                )}
                {view === 'month' ? renderMonthView() : renderTimeGridView()}
            </div>

            {legendVisible && <VisualLegend title={legendTitle} items={legendItems} />}

            {menu && (
                <ContextMenu
                    items={menu.items}
                    position={menu.position}
                    onClose={() => setMenu(null)}
                />
            )}

            {hover && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={hover.event.title}
                    rows={eventTooltipRows(hover.event)}
                    footnote={rowOpenEnabled ? 'Double-click or press Enter to open details' : undefined}
                />
            )}

            {/* Built-in event detail modal (used when no rowModalId is configured) */}
            {detailRow && (
                <Dialog
                    title={rowModalTitle || 'Details'}
                    className="dl2-row-detail-modal"
                    onClose={() => setDetailRow(null)}
                >
                    <table className="dl2-table dl2-row-detail-table">
                        <tbody>
                            {(rowModalColumns && rowModalColumns.length > 0 ? rowModalColumns : (dataset.columns || [])).map(col => (
                                <tr key={col}>
                                    <th scope="row">{col}</th>
                                    <td>
                                        {detailRow[col] === null || detailRow[col] === undefined
                                            ? ''
                                            : (isDate(detailRow[col]) ? printDate(detailRow[col], undefined, true) : String(detailRow[col]))}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </Dialog>
            )}
        </VisualContainer>
    );
};
