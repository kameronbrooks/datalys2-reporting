import React, { useContext, useMemo, useRef, useState } from "react";
import { scaleLinear, min, max, quantile, ascending } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ColorProperty } from "../../lib/types";
import { resolveColors, getColor } from "../../lib/color-utility";
import { categoryLabeller, getCell, resolveColumn, toNumber, ROW_KEY_PREFIX, type CategoryRow } from "../../lib/series-utility";
import { labelStep, tickFormatter, truncateToWidth, valueDomain } from "../../lib/scale-utility";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { BottomAxis, HorizontalGrid, LeftAxis, VerticalGrid } from "./chart/Axes";
import { leftMarginFor, measureText, resolveMargin, valueTicks, type AxisTick } from "./chart/axis-layout";
import { categoryValueLayout } from "./chart/cartesian-layout";
import { buildCategoryScale } from "./chart/category-scale";
import { ChartTooltip, type ChartTooltipRow } from "./chart/ChartTooltip";
import { chartTheme } from "./chart/chart-theme";

/**
 * Props for the BoxPlot component.
 * Supports two modes:
 * 1. Pre-calculated: Provide min, q1, median, q3, max columns.
 * 2. Raw Data: Provide a dataColumn and it will calculate the statistics.
 */
export interface BoxPlotProps extends ReportVisual, ChartExportProps {
    // Mode 1: Pre-calculated columns
    minColumn?: string | number;
    q1Column?: string | number;
    medianColumn?: string | number;
    q3Column?: string | number;
    maxColumn?: string | number;
    meanColumn?: string | number;

    // Mode 2: Raw Data column for calculation
    dataColumn?: string | number;

    // Common properties
    /** Column to group data by. */
    categoryColumn?: string | number;

    /** Orientation of the box plot. Defaults to 'vertical'. */
    direction?: 'horizontal' | 'vertical';
    /** Whether to show outliers as individual points. Defaults to true. */
    showOutliers?: boolean;

    title?: string;
    width?: number;
    height?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the boxes. */
    color?: ColorProperty;
}

/** Internal representation of box plot statistics for a category. */
interface BoxPlotData {
    category: string;
    min: number;
    q1: number;
    median: number;
    q3: number;
    max: number;
    mean?: number;
    outliers: number[];
}

/** Outliers are documented as red: the theme's red, so it follows light/dark. */
const OUTLIER_COLOR = "var(--dl2-error, red)";

/**
 * Labels a category cell. Dates print as YYYY-MM-DD (the documented
 * behaviour): no time-of-day detection, so rows keep grouping per day.
 */
const categoryLabel = categoryLabeller([]);

/**
 * BoxPlot Component
 * Visualizes the distribution of data through quartiles.
 */
export const BoxPlot: React.FC<BoxPlotProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    datasetId,
    minColumn,
    q1Column,
    medianColumn,
    q3Column,
    maxColumn,
    meanColumn,
    dataColumn,
    categoryColumn,
    direction = 'vertical',
    showOutliers = true,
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
    color
}) => {
    const isVertical = direction === 'vertical';

    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'boxplot',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    // No `color`: every box takes the theme's single-series color (getColor's default).
    const resolvedColors = useMemo(() => resolveColors(color), [color]);

    // One entry per box, in the order they are drawn.
    const boxes: BoxPlotData[] = useMemo(() => {
        if (!dataset || !Array.isArray(dataset.data)) return [];

        // Mode 2: statistics calculated from a raw data column
        if (dataColumn !== undefined) {
            const dataIdx = resolveColumn(dataset, dataColumn, 'dataColumn');
            if (dataIdx === undefined) return [];
            const catIdx = categoryColumn !== undefined ? resolveColumn(dataset, categoryColumn, 'categoryColumn') : undefined;

            // Group raw values by category, in first-appearance order.
            const groups = new Map<string, number[]>();
            for (const row of dataset.data) {
                const value = toNumber(getCell(dataset, row, dataIdx));
                if (value === null) continue;
                const category = catIdx !== undefined ? categoryLabel(getCell(dataset, row, catIdx)) : "All";
                const group = groups.get(category);
                if (group) group.push(value);
                else groups.set(category, [value]);
            }

            const results: BoxPlotData[] = [];
            groups.forEach((values, category) => {
                values.sort(ascending);
                const lowest = values[0];
                const highest = values[values.length - 1];
                const q1 = quantile(values, 0.25) ?? lowest;
                const median = quantile(values, 0.5) ?? lowest;
                const q3 = quantile(values, 0.75) ?? highest;
                const mean = values.reduce((a, b) => a + b, 0) / values.length;

                let whiskerMin = lowest;
                let whiskerMax = highest;
                let outliers: number[] = [];

                // Outlier detection using the IQR method
                if (showOutliers) {
                    const iqr = q3 - q1;
                    const lowerFence = q1 - 1.5 * iqr;
                    const upperFence = q3 + 1.5 * iqr;

                    // A whisker that ends at 0 is a real value, not a missing one.
                    const insideMin = min(values.filter(d => d >= lowerFence));
                    const insideMax = max(values.filter(d => d <= upperFence));
                    whiskerMin = insideMin !== undefined ? insideMin : lowest;
                    whiskerMax = insideMax !== undefined ? insideMax : highest;
                    outliers = values.filter(d => d < lowerFence || d > upperFence);
                }

                results.push({ category, min: whiskerMin, q1, median, q3, max: whiskerMax, mean, outliers });
            });
            return results;
        }

        // Mode 1: pre-calculated statistics, one box per row
        if (minColumn !== undefined && q1Column !== undefined && medianColumn !== undefined && q3Column !== undefined && maxColumn !== undefined) {
            const minIdx = resolveColumn(dataset, minColumn, 'minColumn');
            const q1Idx = resolveColumn(dataset, q1Column, 'q1Column');
            const medianIdx = resolveColumn(dataset, medianColumn, 'medianColumn');
            const q3Idx = resolveColumn(dataset, q3Column, 'q3Column');
            const maxIdx = resolveColumn(dataset, maxColumn, 'maxColumn');
            const meanIdx = meanColumn !== undefined ? resolveColumn(dataset, meanColumn, 'meanColumn') : undefined;
            const catIdx = categoryColumn !== undefined ? resolveColumn(dataset, categoryColumn, 'categoryColumn') : undefined;

            if (minIdx === undefined || q1Idx === undefined || medianIdx === undefined || q3Idx === undefined || maxIdx === undefined) return [];

            const results: BoxPlotData[] = [];
            dataset.data.forEach((row, i) => {
                const stat = (index: number) => toNumber(getCell(dataset, row, index));
                const minVal = stat(minIdx);
                const q1 = stat(q1Idx);
                const median = stat(medianIdx);
                const q3 = stat(q3Idx);
                const maxVal = stat(maxIdx);
                // A box cannot be drawn without all five statistics.
                if (minVal === null || q1 === null || median === null || q3 === null || maxVal === null) return;

                const mean = meanIdx !== undefined ? stat(meanIdx) : null;
                results.push({
                    category: catIdx !== undefined ? categoryLabel(getCell(dataset, row, catIdx)) : `Row ${i + 1}`,
                    min: minVal,
                    q1,
                    median,
                    q3,
                    max: maxVal,
                    mean: mean === null ? undefined : mean,
                    outliers: [] // No outliers in pre-calculated mode
                });
            });
            return results;
        }

        return [];
    }, [dataset, dataColumn, categoryColumn, minColumn, q1Column, medianColumn, q3Column, maxColumn, meanColumn, showOutliers]);

    // Keyed by row, so two boxes with the same label each get their own slot.
    const rows: CategoryRow[] = useMemo(
        () => boxes.map((box, index) => ({ key: `${ROW_KEY_PREFIX}${index}`, label: box.category, raw: box.category, values: {} })),
        [boxes]
    );

    // Value axis: the extremes including outliers, with 5% padding, rounded to clean ticks.
    const domain = useMemo(() => {
        const values = boxes.flatMap(box => [box.min, box.q1, box.median, box.q3, box.max, ...box.outliers]);
        const lo = min(values) ?? 0;
        const hi = max(values) ?? 0;
        const pad = (hi - lo) * 0.05;
        return valueDomain([lo - pad, hi + pad], { includeZero: false });
    }, [boxes]);

    const layout = useMemo(() => {
        const base = resolveMargin(chartMargin);
        const innerHeight = Math.max(0, height - base.top - base.bottom);

        if (isVertical) {
            // Values on Y, categories along the bottom: the shared layout.
            const shared = categoryValueLayout({
                rows, domain, chartWidth, height, chartMargin, xAxisLabel, yAxisLabel,
                scale: { type: 'band', padding: 0.4 }
            });
            return {
                plotMargin: shared.margin,
                innerWidth: shared.innerWidth,
                innerHeight: shared.innerHeight,
                valueScale: shared.yScale,
                valueAxisTicks: shared.yTicks,
                band: shared.xScale,
                categoryTicks: shared.xTicks,
                bottomRotate: shared.xRotate,
                bottomLabelOffset: shared.xLabelOffset
            };
        }

        // Categories on Y: the left margin grows to fit the category labels,
        // which are shortened when they would take too much of the chart.
        const band = buildCategoryScale(rows, innerHeight, { type: 'band', padding: 0.4 });
        const titleRoom = yAxisLabel ? chartTheme.axisLabelFontSize + 10 : 0;
        const labelRoom = chartMargin?.left !== undefined
            ? Math.max(16, chartMargin.left - chartTheme.tickLength - 10 - titleRoom)
            : Math.max(40, Math.min(chartTheme.maxCategoryLabelWidth, chartWidth * 0.35));
        const every = labelStep(band.step, chartTheme.tickFontSize, 2);
        const categoryTicks: AxisTick[] = [];
        for (let index = 0; index < rows.length; index += every) {
            const full = rows[index].label;
            const label = truncateToWidth(full, labelRoom, measureText);
            categoryTicks.push({ position: band.center(index), label, title: label === full ? undefined : full });
        }
        const plotMargin = resolveMargin(chartMargin, leftMarginFor(categoryTicks, !!yAxisLabel));
        const innerWidth = Math.max(0, chartWidth - plotMargin.left - plotMargin.right);
        const valueScale = scaleLinear().domain(domain).range([0, innerWidth]);
        // Fewer ticks on a narrow chart so their labels do not touch.
        const tickCount = Math.max(2, Math.min(chartTheme.tickCount, Math.floor(innerWidth / 60)));
        const valueAxisTicks = valueTicks(valueScale, tickFormatter(domain, tickCount), tickCount);
        return { plotMargin, innerWidth, innerHeight, valueScale, valueAxisTicks, band, categoryTicks, bottomRotate: false, bottomLabelOffset: 40 };
    }, [isVertical, chartMargin, height, chartWidth, domain, rows, xAxisLabel, yAxisLabel]);

    const { plotMargin, innerWidth, innerHeight, valueScale, valueAxisTicks, band, categoryTicks, bottomRotate, bottomLabelOffset } = layout;
    const hasData = !!dataset && boxes.length > 0;
    const hovered = hover ? boxes[hover.index] : undefined;

    const tooltipRows = (box: BoxPlotData): ChartTooltipRow[] => {
        const result: ChartTooltipRow[] = [
            { label: "Max", value: box.max.toFixed(2) },
            { label: "Q3", value: box.q3.toFixed(2) },
            { label: "Median", value: box.median.toFixed(2) },
            { label: "Q1", value: box.q1.toFixed(2) },
            { label: "Min", value: box.min.toFixed(2) }
        ];
        if (box.mean !== undefined) result.push({ label: "Mean", value: box.mean.toFixed(2) });
        if (box.outliers.length > 0) result.push({ label: "Outliers", value: String(box.outliers.length) });
        return result;
    };

    return (
        <ChartFrame
            className="dl2-box-plot"
            title={title}
            description={description}
            containerRef={containerRef}
            onContextMenu={onContextMenu}
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            emptyState={hasData ? undefined : (datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available or invalid configuration.</div>)}
            footer={exportMenu}
        >
            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Box Plot"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    {isVertical
                        ? <HorizontalGrid positions={valueAxisTicks.map(tick => tick.position)} width={innerWidth} />
                        : <VerticalGrid positions={valueAxisTicks.map(tick => tick.position)} height={innerHeight} />}

                    <BottomAxis y={innerHeight} width={innerWidth} ticks={isVertical ? categoryTicks : valueAxisTicks} label={xAxisLabel} rotate={bottomRotate} labelOffset={bottomLabelOffset} />
                    <LeftAxis height={innerHeight} ticks={isVertical ? valueAxisTicks : categoryTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Boxes and whiskers */}
                    {boxes.map((box, index) => {
                        const bandWidth = band.bandwidth;
                        const center = band.center(index);
                        const q1Pos = valueScale(box.q1);
                        const q3Pos = valueScale(box.q3);
                        const minPos = valueScale(box.min);
                        const maxPos = valueScale(box.max);
                        const medianPos = valueScale(box.median);
                        const boxStart = Math.min(q1Pos, q3Pos);
                        const boxSize = Math.abs(q3Pos - q1Pos);
                        // Hover deepens the box fill; the ink lines keep their weight.
                        const isHovered = hover?.index === index;
                        const lineWidth = 1;

                        // A line across the category band at one value, or along it between two values.
                        const across = (position: number, halfLength: number) => isVertical
                            ? { x1: center - halfLength, x2: center + halfLength, y1: position, y2: position }
                            : { x1: position, x2: position, y1: center - halfLength, y2: center + halfLength };
                        const along = (from: number, to: number) => isVertical
                            ? { x1: center, x2: center, y1: from, y2: to }
                            : { x1: from, x2: to, y1: center, y2: center };

                        return (
                            <g
                                key={index}
                                className="dl2-box"
                                onMouseEnter={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                onMouseMove={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                onMouseLeave={() => setHover(null)}
                                style={{ cursor: 'pointer' }}
                            >
                                {/* Whisker line and caps */}
                                <line {...along(minPos, maxPos)} stroke={chartTheme.inkColor} strokeWidth={lineWidth} />
                                <line {...across(minPos, bandWidth / 4)} stroke={chartTheme.inkColor} strokeWidth={lineWidth} />
                                <line {...across(maxPos, bandWidth / 4)} stroke={chartTheme.inkColor} strokeWidth={lineWidth} />

                                {/* Main box, Q1 to Q3 */}
                                <rect
                                    x={isVertical ? center - bandWidth / 2 : boxStart}
                                    y={isVertical ? boxStart : center - bandWidth / 2}
                                    width={isVertical ? bandWidth : boxSize}
                                    height={isVertical ? boxSize : bandWidth}
                                    fill={getColor(resolvedColors, index)}
                                    fillOpacity={isHovered ? 0.9 : 0.7}
                                    stroke={chartTheme.inkColor}
                                    strokeWidth={lineWidth}
                                    style={{ transition: 'fill-opacity 0.2s' }}
                                />

                                {/* Median line */}
                                <line {...across(medianPos, bandWidth / 2)} stroke={chartTheme.inkColor} strokeWidth={2} />

                                {/* Outliers (rendered as rhombuses) */}
                                {box.outliers.map((outlier, outlierIndex) => {
                                    const position = valueScale(outlier);
                                    const r = isHovered ? chartTheme.markerHoverRadius : chartTheme.markerRadius;
                                    const cx = isVertical ? center : position;
                                    const cy = isVertical ? position : center;
                                    return (
                                        <polygon
                                            key={outlierIndex}
                                            className="dl2-box-outlier"
                                            points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
                                            fill={isHovered ? OUTLIER_COLOR : "none"}
                                            stroke={OUTLIER_COLOR}
                                            strokeWidth={1}
                                            style={{ transition: 'all 0.2s' }}
                                        />
                                    );
                                })}
                            </g>
                        );
                    })}
                </g>
            </svg>

            {hover && hovered && (
                <ChartTooltip x={hover.x} y={hover.y} title={hovered.category} rows={tooltipRows(hovered)} />
            )}
        </ChartFrame>
    );
};
