import React, { useContext, useMemo, useRef, useState } from "react";
import { bin, scaleLinear, scaleUtc } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, Dataset, ColorProperty } from "../../lib/types";
import { resolveColors, getColor } from "../../lib/color-utility";
import { isDate, printDate, printDatetime } from "../../lib/date-utility";
import { getCell, resolveColumn, toNumber } from "../../lib/series-utility";
import { tickFormatter, valueDomain } from "../../lib/scale-utility";
import { ReportVisualElementsLayer } from "./elements/ReportVisualElementsLayer";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { BottomAxis, HorizontalGrid, LeftAxis } from "./chart/Axes";
import { leftMarginFor, measureText, resolveMargin, valueTicks, type AxisTick } from "./chart/axis-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme } from "./chart/chart-theme";
import { Bar } from "./chart/Bar";

/**
 * Props for the Histogram component.
 */
export interface HistogramProps extends ReportVisual, ChartExportProps {
    /** Column to bin for the histogram. */
    column?: string | number;
    /** Number of bins to generate. Defaults to 10. */
    bins?: number;
    title?: string;
    width?: number;
    height?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the bars. */
    color?: ColorProperty;
    /** Whether to show frequency labels above bars. */
    showLabels?: boolean;
}

interface HistogramBin {
    /** Lower edge (inclusive). */
    x0: number;
    /** Upper edge (exclusive, except for the last bin). */
    x1: number;
    count: number;
}

const DAY_MS = 86400000;
const DEFAULT_BINS = 10;
/** Most ticks the x-axis starts with before it is thinned to fit the width. */
const MAX_X_TICKS = 10;
/** Clear space kept between two neighbouring x tick labels. */
const TICK_LABEL_GAP = 8;

/**
 * Reads the column as numbers. Missing, blank and non-numeric cells are
 * skipped; dates become epoch milliseconds. `isDateColumn` is true when every
 * value read was a Date, so the axis can print dates instead of numbers.
 */
function readValues(dataset: Dataset | undefined, column: string | number): { values: number[]; isDateColumn: boolean } {
    const values: number[] = [];
    if (!dataset || !Array.isArray(dataset.data)) return { values, isDateColumn: false };

    const columnIndex = resolveColumn(dataset, column, "column");
    if (columnIndex === undefined) return { values, isDateColumn: false };

    let dates = 0;
    for (const row of dataset.data) {
        const raw = getCell(dataset, row, columnIndex);
        const value = toNumber(raw);
        if (value === null) continue;
        values.push(value);
        if (isDate(raw)) dates++;
    }
    return { values, isDateColumn: values.length > 0 && dates === values.length };
}

/**
 * Groups the values into bins with d3's bin generator over [min, max].
 *
 * A single value or a constant column has no range to split, so it gets one
 * bin with a small range around the value: one visible bar instead of a
 * zero-width one.
 */
function buildBins(values: number[], binCount: number, isDateColumn: boolean): { binsData: HistogramBin[]; xDomain: [number, number] } {
    if (values.length === 0) return { binsData: [], xDomain: [0, 1] };

    let lo = Infinity;
    let hi = -Infinity;
    for (const value of values) {
        if (value < lo) lo = value;
        if (value > hi) hi = value;
    }

    if (lo === hi) {
        // Half a day either side of a date; otherwise 10% of the value, and at
        // least 0.5 for whole numbers (and for zero).
        const pad = isDateColumn
            ? DAY_MS / 2
            : Math.max(Math.abs(lo) * 0.1, Number.isInteger(lo) ? 0.5 : 0);
        return { binsData: [{ x0: lo - pad, x1: lo + pad, count: values.length }], xDomain: [lo - pad, lo + pad] };
    }

    const generator = bin().domain([lo, hi]);
    if (isDateColumn) {
        // Calendar-aligned edges (days, weeks, months) rather than round millisecond counts.
        generator.thresholds(scaleUtc().domain([lo, hi]).ticks(binCount).map(date => date.getTime()));
    } else {
        generator.thresholds(binCount);
    }

    const binsData = generator(values)
        .map(group => ({ x0: group.x0 ?? lo, x1: group.x1 ?? hi, count: group.length }))
        .filter(group => group.x1 > group.x0);
    return { binsData, xDomain: [lo, hi] };
}

/** Prints epoch milliseconds as UTC dates; with hours and minutes when any of the values has a time of day. */
function dateFormatter(values: number[]): (value: number) => string {
    const withTime = values.some(value => value % DAY_MS !== 0);
    return (value: number) => withTime
        ? printDatetime(new Date(value), "YYYY-MM-DD hh:mm", true)
        : printDate(new Date(value), "YYYY-MM-DD", true);
}

/** Prints a bin edge without floating-point noise (0.30000000000000004 -> "0.3"). */
const formatNumber = (value: number): string =>
    Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumSignificantDigits: 10 });

/**
 * Ticks for a value axis along the bottom: starts from `maxCount` and lowers
 * the tick count until the labels fit side by side.
 */
function fitBottomTicks(build: (count: number) => AxisTick[], maxCount: number = MAX_X_TICKS): AxisTick[] {
    let ticks: AxisTick[] = [];
    for (let count = maxCount; count >= 1; count--) {
        ticks = build(count);
        if (ticks.length < 2) return ticks;
        let widest = 0;
        let spacing = Infinity;
        ticks.forEach((tick, i) => {
            widest = Math.max(widest, measureText(tick.label));
            if (i > 0) spacing = Math.min(spacing, Math.abs(tick.position - ticks[i - 1].position));
        });
        if (widest + TICK_LABEL_GAP <= spacing) return ticks;
    }
    return ticks;
}

/**
 * Histogram Component
 * Visualizes the distribution of a numerical dataset by grouping values into bins.
 */
export const Histogram: React.FC<HistogramProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    column = 0,
    bins = DEFAULT_BINS,
    datasetId,
    otherElements,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    width = 600,
    height = 400,
    xAxisLabel,
    yAxisLabel,
    chartMargin,
    color,
    showLabels = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || "histogram",
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const { values, isDateColumn } = useMemo(() => readValues(dataset, column), [dataset, column]);

    const requestedBins = Number(bins);
    const binCount = Number.isFinite(requestedBins) && requestedBins > 0 ? requestedBins : DEFAULT_BINS;
    const { binsData, xDomain } = useMemo(() => buildBins(values, binCount, isDateColumn), [values, binCount, isDateColumn]);

    const resolvedColors = useMemo(() => resolveColors(color), [color]);

    // Frequency axis: from zero up to a clean tick above the tallest bar.
    const yDomain = useMemo(() => valueDomain(binsData.map(group => group.count)), [binsData]);

    const baseMargin = useMemo(() => resolveMargin(chartMargin), [chartMargin]);
    const innerHeight = Math.max(0, height - baseMargin.top - baseMargin.bottom);

    const yScale = useMemo(() => scaleLinear().domain(yDomain).range([innerHeight, 0]), [yDomain, innerHeight]);
    const yTicks = useMemo(() => {
        // Counts are whole numbers: never ask for more ticks than there are counts.
        const count = Math.max(1, Math.min(chartTheme.tickCount, Math.floor(yDomain[1])));
        return valueTicks(yScale, tickFormatter(yDomain, count), count);
    }, [yScale, yDomain]);
    const plotMargin = useMemo(
        () => resolveMargin(chartMargin, leftMarginFor(yTicks, !!yAxisLabel)),
        [chartMargin, yTicks, yAxisLabel]
    );
    const innerWidth = Math.max(0, chartWidth - plotMargin.left - plotMargin.right);

    const xScale = useMemo(() => scaleLinear().domain(xDomain).range([0, innerWidth]), [xDomain, innerWidth]);
    const xTicks = useMemo(() => fitBottomTicks((count) => {
        if (isDateColumn) {
            const tickValues = scaleUtc().domain(xDomain).ticks(count).map(date => date.getTime());
            const format = dateFormatter(tickValues);
            return tickValues.map(value => ({ position: xScale(value), label: format(value) }));
        }
        return valueTicks(xScale, tickFormatter(xDomain, count), count);
    }), [xScale, xDomain, isDateColumn]);

    // Text for a bin edge in the tooltip.
    const formatEdge = useMemo(() => {
        if (!isDateColumn) return formatNumber;
        const edges: number[] = [];
        for (const group of binsData) edges.push(group.x0, group.x1);
        return dateFormatter(edges);
    }, [isDateColumn, binsData]);

    const bars = useMemo(() => binsData.map((group, index) => {
        const x = xScale(group.x0);
        const fullWidth = Math.max(0, xScale(group.x1) - x);
        // A 1px gap between bars, dropped when the bars are too thin to spare it.
        const barWidth = fullWidth >= 3 ? fullWidth - 1 : fullWidth;
        const y = yScale(group.count);
        return { index, group, x, y, width: barWidth, height: Math.max(0, innerHeight - y) };
    }), [binsData, xScale, yScale, innerHeight]);

    const hasData = binsData.length > 0;
    const hoveredBin = hover ? binsData[hover.index] : undefined;

    return (
        <ChartFrame
            className="dl2-histogram"
            title={title}
            description={description}
            containerRef={containerRef}
            onContextMenu={onContextMenu}
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            emptyState={hasData ? undefined : (datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available.</div>)}
            footer={exportMenu}
        >
            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Histogram"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    <HorizontalGrid positions={yTicks.map(tick => tick.position)} width={innerWidth} />

                    {/* One bar per bin */}
                    <g className="dl2-series-layer">
                        {bars.map((bar) => (
                            <Bar
                                key={bar.index}
                                x={bar.x}
                                y={bar.y}
                                width={bar.width}
                                height={bar.height}
                                radius={2}
                                fill={getColor(resolvedColors, bar.index)}
                                onMouseEnter={(event) => setHover({ index: bar.index, x: event.clientX, y: event.clientY })}
                                onMouseMove={(event) => setHover({ index: bar.index, x: event.clientX, y: event.clientY })}
                                onMouseLeave={() => setHover(null)}
                            />
                        ))}
                    </g>

                    <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} />
                    <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Optional frequency labels above the non-empty bars */}
                    {showLabels && bars.map((bar) => bar.group.count > 0 && (
                        <text
                            key={bar.index}
                            className="dl2-value-label"
                            x={bar.x + bar.width / 2}
                            y={bar.y - 5}
                            textAnchor="middle"
                            fontSize={chartTheme.valueLabelFontSize}
                            fill="var(--dl2-text-secondary)"
                            style={{ pointerEvents: "none" }}
                        >
                            {bar.group.count.toLocaleString()}
                        </text>
                    ))}

                    {/* Additional visual elements (reference lines, markers, trends) over the numeric x domain */}
                    <ReportVisualElementsLayer
                        elements={otherElements}
                        innerWidth={innerWidth}
                        innerHeight={innerHeight}
                        xScale={xScale as any}
                        yScale={yScale as any}
                    />
                </g>
            </svg>

            {hover && hoveredBin && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={`${formatEdge(hoveredBin.x0)} – ${formatEdge(hoveredBin.x1)}`}
                    rows={[{
                        color: getColor(resolvedColors, hover.index),
                        label: "Count",
                        value: hoveredBin.count.toLocaleString()
                    }]}
                />
            )}
        </ChartFrame>
    );
};
