import React, { useContext, useMemo, useRef, useState } from "react";
import { AppContext } from "../context/AppContext";
import { color as parseColor, scaleBand } from "d3";
import type { ReportVisual, ColorProperty } from "../../lib/types";
import { resolveInterpolator } from "../../lib/color-utility";
import { categoryLabeller, getCell, resolveColumn, toNumber } from "../../lib/series-utility";
import { labelStep, truncateToWidth } from "../../lib/scale-utility";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth, useSvgId } from "./chart/ChartFrame";
import { BottomAxis, LeftAxis } from "./chart/Axes";
import { leftMarginFor, measureText, resolveMargin, type AxisTick } from "./chart/axis-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme, type ChartMargin } from "./chart/chart-theme";

/**
 * Props for the Heatmap component.
 */
export interface HeatmapProps extends ReportVisual, ChartExportProps {
    /** Column for the X-axis categories. */
    xColumn?: string | number;
    /** Column for the Y-axis categories. */
    yColumn?: string | number;
    /** Column for the cell values (determines color intensity). */
    valueColumn?: string | number;

    title?: string;

    width?: number;
    height?: number;

    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;

    /** Optional fixed minimum value for the color scale. */
    minValue?: number;
    /** Optional fixed maximum value for the color scale. */
    maxValue?: number;

    /** Whether to show labels for X and Y axes. Defaults to true. */
    showAxisLabels?: boolean;
    xAxisLabel?: string;
    yAxisLabel?: string;

    /** Whether to show the value inside each cell. Defaults to false. */
    showCellLabels?: boolean;
    /** Optional formatter for cell labels. */
    cellLabelFormatter?: (value: number) => string;

    /** Text to show when no data is available. */
    emptyLabel?: string;
    /** Color or color interpolator for the heatmap. */
    color?: ColorProperty;
}

/** `left` and `bottom` are minimums: they grow to fit the category labels. */
const defaultMargin: ChartMargin = { top: 20, right: 20, bottom: 70, left: 90 };

/** Angle of the x-axis tick labels (BottomAxis `rotate`), in radians. */
const TICK_ANGLE = (35 * Math.PI) / 180;
/** Distance from the axis line to the lowest point of a rotated label of zero width. */
const TICK_BASE_DEPTH = (12 + chartTheme.tickFontSize * 0.25) * Math.cos(TICK_ANGLE);

const LEGEND_GAP = 10;
const LEGEND_BAR_HEIGHT = 10;
const LEGEND_MAX_WIDTH = 260;
/** Gap, bar, then the min/max labels under it. */
const LEGEND_BLOCK = LEGEND_GAP + LEGEND_BAR_HEIGHT + 16;

/** Internal representation of a single heatmap cell; `value` is null for a missing cell. */
type HeatmapCell = {
    x: string;
    y: string;
    value: number | null;
};

/**
 * Labels a category cell. Dates print as YYYY-MM-DD (the documented
 * behaviour): no time-of-day detection, so cells keep grouping per day.
 */
const categoryLabel = categoryLabeller([]);

/**
 * Near-black or white, whichever reads better on the given fill (WCAG
 * relative luminance). Falls back to the theme text color when the fill
 * cannot be parsed.
 */
function readableTextColor(fill: string): string {
    const rgb = parseColor(fill)?.rgb();
    if (!rgb || !Number.isFinite(rgb.r + rgb.g + rgb.b)) return "var(--dl2-text-main)";
    const linear = (channel: number) => {
        const s = channel / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const luminance = 0.2126 * linear(rgb.r) + 0.7152 * linear(rgb.g) + 0.0722 * linear(rgb.b);
    // Above this luminance black has the higher contrast ratio, below it white does.
    return luminance > 0.179 ? "#111111" : "#ffffff";
}

/**
 * Heatmap Component
 * Renders a grid where cell colors represent values across two categorical dimensions.
 */
export const Heatmap: React.FC<HeatmapProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    datasetId,
    xColumn = 0,
    yColumn = 1,
    valueColumn = 2,
    title,
    description,

    padding,
    margin,
    border,
    shadow,
    flex,

    width = 700,
    height = 420,
    chartMargin,

    minValue,
    maxValue,

    showAxisLabels = true,
    xAxisLabel,
    yAxisLabel,

    showCellLabels = false,
    cellLabelFormatter,

    emptyLabel = "No data available.",
    color
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const svgId = useSvgId("dl2-heatmap");
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'heatmap',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    // Resolve the color interpolator (e.g., d3.interpolateBlues)
    const interpolator = useMemo(() => resolveInterpolator(color), [color]);

    // Process dataset into cells and unique categories for axes
    const processed = useMemo(() => {
        const empty = { cells: [] as HeatmapCell[], xCategories: [] as string[], yCategories: [] as string[], valueName: "", valued: 0 };
        if (!dataset || !Array.isArray(dataset.data)) return empty;

        const xIdx = resolveColumn(dataset, xColumn, 'xColumn');
        const yIdx = resolveColumn(dataset, yColumn, 'yColumn');
        const vIdx = resolveColumn(dataset, valueColumn, 'valueColumn');
        if (xIdx === undefined || yIdx === undefined || vIdx === undefined) return empty;

        const cells: HeatmapCell[] = [];
        const xCategories: string[] = [];
        const yCategories: string[] = [];
        const seenX = new Set<string>();
        const seenY = new Set<string>();
        // Last cell drawn at each (x, y), so a missing value never hides a real one.
        const cellAt = new Map<string, number>();
        let valued = 0;

        for (const row of dataset.data) {
            const x = categoryLabel(getCell(dataset, row, xIdx));
            const y = categoryLabel(getCell(dataset, row, yIdx));
            // Missing, blank and non-numeric values are null: an empty cell, not a 0.
            const value = toNumber(getCell(dataset, row, vIdx));

            if (!seenX.has(x)) {
                seenX.add(x);
                xCategories.push(x);
            }
            if (!seenY.has(y)) {
                seenY.add(y);
                yCategories.push(y);
            }

            const key = JSON.stringify([x, y]);
            const existing = cellAt.get(key);
            if (value === null) {
                if (existing === undefined) {
                    cellAt.set(key, cells.length);
                    cells.push({ x, y, value });
                }
                continue;
            }

            valued++;
            if (existing !== undefined && cells[existing].value === null) {
                cells[existing] = { x, y, value };
            } else {
                cellAt.set(key, cells.length);
                cells.push({ x, y, value });
            }
        }

        return { cells, xCategories, yCategories, valueName: dataset.columns?.[vIdx] ?? "Value", valued };
    }, [dataset, xColumn, yColumn, valueColumn]);

    // Margins, scales and axis ticks. The area under the plot is laid out in
    // order — tick labels, axis title, color legend — and the bottom margin
    // grows to hold all three.
    const layout = useMemo(() => {
        const { xCategories, yCategories } = processed;
        const measure = (text: string) => measureText(text);
        const sin = Math.sin(TICK_ANGLE);
        const hasXTitle = showAxisLabels && !!xAxisLabel;
        const hasYTitle = showAxisLabels && !!yAxisLabel;
        const xTitleBlock = hasXTitle ? chartTheme.axisLabelFontSize + 8 : 0;

        const shorten = (full: string, room: number) => {
            const label = truncateToWidth(full, room, measure);
            return { full, label, width: measure(label) };
        };

        // X tick labels are drawn at an angle; a fixed bottom margin limits their length instead.
        let xLabelRoom: number = chartTheme.maxCategoryLabelWidth;
        if (chartMargin?.bottom !== undefined) {
            const depthRoom = chartMargin.bottom - xTitleBlock - LEGEND_BLOCK - TICK_BASE_DEPTH;
            xLabelRoom = Math.max(16, Math.min(xLabelRoom, depthRoom / sin));
        }
        const xLabels = showAxisLabels ? xCategories.map(category => shorten(category, xLabelRoom)) : [];
        const widestX = xLabels.reduce((widest, label) => Math.max(widest, label.width), 0);
        const tickDepth = xLabels.length > 0 ? Math.ceil(widestX * sin + TICK_BASE_DEPTH) : 0;

        // Y tick labels: a fixed left margin limits their length.
        const yTitleRoom = hasYTitle ? chartTheme.axisLabelFontSize + 10 : 0;
        const yLabelRoom = chartMargin?.left !== undefined
            ? Math.max(16, chartMargin.left - chartTheme.tickLength - 10 - yTitleRoom)
            : chartTheme.maxCategoryLabelWidth;
        const yLabels = showAxisLabels ? yCategories.map(category => shorten(category, yLabelRoom)) : [];
        const autoLeft = leftMarginFor(yLabels.map(label => ({ position: 0, label: label.label })), hasYTitle, defaultMargin.left);

        const plotMargin: ChartMargin = {
            ...resolveMargin(chartMargin, autoLeft, defaultMargin),
            bottom: chartMargin?.bottom ?? Math.max(defaultMargin.bottom, tickDepth + xTitleBlock + LEGEND_BLOCK)
        };
        const innerWidth = Math.max(0, chartWidth - plotMargin.left - plotMargin.right);
        const innerHeight = Math.max(0, height - plotMargin.top - plotMargin.bottom);

        const xScale = scaleBand<string>().domain(xCategories).range([0, innerWidth]).paddingInner(0.08).paddingOuter(0.04);
        const yScale = scaleBand<string>().domain(yCategories).range([0, innerHeight]).paddingInner(0.08).paddingOuter(0.04);

        // Keep every n-th label when neighbouring labels would touch.
        const xEvery = Math.max(1, Math.ceil((chartTheme.tickFontSize + 2) / Math.max(xScale.step() * sin, 0.001)));
        const yEvery = labelStep(yScale.step(), chartTheme.tickFontSize, 2);
        const ticksFor = (labels: typeof xLabels, scale: typeof xScale, every: number): AxisTick[] => {
            const ticks: AxisTick[] = [];
            for (let i = 0; i < labels.length; i += every) {
                const { full, label } = labels[i];
                ticks.push({ position: (scale(full) ?? 0) + scale.bandwidth() / 2, label, title: label === full ? undefined : full });
            }
            return ticks;
        };

        return {
            plotMargin,
            innerWidth,
            innerHeight,
            xScale,
            yScale,
            xTicks: ticksFor(xLabels, xScale, xEvery),
            yTicks: ticksFor(yLabels, yScale, yEvery),
            // Offsets below the plot.
            xTitleOffset: tickDepth + chartTheme.axisLabelFontSize + 2,
            legendTop: tickDepth + xTitleBlock + LEGEND_GAP
        };
    }, [processed, showAxisLabels, xAxisLabel, yAxisLabel, chartMargin, chartWidth, height]);

    // Determine the range of values for color mapping
    const valueExtent = useMemo(() => {
        let lo = Infinity;
        let hi = -Infinity;
        for (const cell of processed.cells) {
            if (cell.value === null) continue;
            if (cell.value < lo) lo = cell.value;
            if (cell.value > hi) hi = cell.value;
        }
        const fixed = (value: number | undefined) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
        return {
            min: fixed(minValue) ?? (lo === Infinity ? 0 : lo),
            max: fixed(maxValue) ?? (hi === -Infinity ? 0 : hi)
        };
    }, [processed.cells, minValue, maxValue]);

    // Map values to colors using the interpolator
    const colorScale = useMemo(() => {
        const denom = valueExtent.max - valueExtent.min;
        return (value: number) => {
            if (denom <= 0) return interpolator(0.7);
            const t = Math.max(0, Math.min(1, (value - valueExtent.min) / denom));
            return interpolator(t);
        };
    }, [valueExtent, interpolator]);

    const formatCellLabel = (value: number) => {
        if (cellLabelFormatter) return String(cellLabelFormatter(value) ?? "");
        return value.toLocaleString();
    };

    const { plotMargin, innerWidth, innerHeight, xScale, yScale, xTicks, yTicks, xTitleOffset, legendTop } = layout;
    const cellWidth = xScale.bandwidth();
    const cellHeight = yScale.bandwidth();
    const cellLabelSize = Math.min(chartTheme.valueLabelFontSize, Math.max(9, Math.min(cellWidth, cellHeight) / 3));
    const cellsFitLabels = showCellLabels && cellWidth >= 28 && cellHeight >= 18;
    const legendWidth = Math.min(innerWidth, LEGEND_MAX_WIDTH);
    const gradientId = `${svgId}-gradient`;

    // A grid with no numeric value anywhere has nothing to show.
    const hasData = !!dataset && processed.valued > 0;
    const hovered = hover ? processed.cells[hover.index] : undefined;

    return (
        <ChartFrame
            className="dl2-heatmap"
            title={title}
            description={description}
            containerRef={containerRef}
            onContextMenu={onContextMenu}
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            emptyState={hasData ? undefined : (datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">{emptyLabel}</div>)}
            footer={exportMenu}
        >
            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Heatmap"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <defs>
                    {/* Gradient for the legend */}
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                        {Array.from({ length: 8 }).map((_, i) => {
                            const t = i / 7;
                            return <stop key={i} offset={`${t * 100}%`} stopColor={interpolator(t)} />;
                        })}
                    </linearGradient>
                </defs>

                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    {/* Cells */}
                    {processed.cells.map((cell, index) => {
                        const x = xScale(cell.x);
                        const y = yScale(cell.y);
                        if (x === undefined || y === undefined) return null;

                        const isHovered = hover?.index === index;
                        const isMissing = cell.value === null;
                        const fill = cell.value === null ? null : colorScale(cell.value);
                        const label = cellsFitLabels && cell.value !== null ? formatCellLabel(cell.value) : "";
                        const showLabel = label !== "" && measureText(label, cellLabelSize) <= cellWidth - 4;

                        return (
                            <g key={index} transform={`translate(${x}, ${y})`}>
                                {/* A missing value is an outlined, unfilled cell. Hover brightens a
                                    filled cell; an empty one has no fill, so its outline firms up instead. */}
                                <rect
                                    className={isMissing ? "dl2-heatmap-cell dl2-heatmap-cell--empty" : "dl2-heatmap-cell"}
                                    width={cellWidth}
                                    height={cellHeight}
                                    fill={fill ?? "transparent"}
                                    stroke={isMissing && isHovered ? chartTheme.axisColor : chartTheme.gridColor}
                                    strokeWidth={1}
                                    strokeDasharray={isMissing && !isHovered ? "2 2" : undefined}
                                    onMouseEnter={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                    onMouseMove={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                    onMouseLeave={() => setHover(null)}
                                    style={{
                                        transition: "all 0.2s",
                                        cursor: "pointer",
                                        filter: isHovered && !isMissing ? "brightness(1.1)" : "none"
                                    }}
                                />

                                {/* Optional value labels inside cells */}
                                {showLabel && fill !== null && (
                                    <text
                                        className="dl2-heatmap-cell-label dl2-value-label"
                                        x={cellWidth / 2}
                                        y={cellHeight / 2}
                                        textAnchor="middle"
                                        dominantBaseline="middle"
                                        fontSize={cellLabelSize}
                                        fill={readableTextColor(fill)}
                                        pointerEvents="none"
                                    >
                                        {label}
                                    </text>
                                )}
                            </g>
                        );
                    })}

                    {/* Category axes with their titles */}
                    {showAxisLabels && (
                        <>
                            <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} labelOffset={xTitleOffset} rotate />
                            <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />
                        </>
                    )}

                    {/* Color legend, below the tick labels and the axis title */}
                    <g className="dl2-heatmap-legend" transform={`translate(0, ${innerHeight + legendTop})`}>
                        <rect
                            x={0}
                            y={0}
                            width={legendWidth}
                            height={LEGEND_BAR_HEIGHT}
                            fill={`url(#${gradientId})`}
                            stroke={chartTheme.gridColor}
                        />
                        <text x={0} y={LEGEND_BAR_HEIGHT + 12} fontSize={chartTheme.tickFontSize} fill={chartTheme.tickTextColor}>
                            {valueExtent.min.toLocaleString()}
                        </text>
                        <text
                            x={legendWidth}
                            y={LEGEND_BAR_HEIGHT + 12}
                            fontSize={chartTheme.tickFontSize}
                            textAnchor="end"
                            fill={chartTheme.tickTextColor}
                        >
                            {valueExtent.max.toLocaleString()}
                        </text>
                    </g>
                </g>
            </svg>

            {hover && hovered && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={`${hovered.y} · ${hovered.x}`}
                    rows={hovered.value === null ? [] : [{
                        color: colorScale(hovered.value),
                        label: processed.valueName,
                        value: hovered.value.toLocaleString()
                    }]}
                    footnote={hovered.value === null ? "No value" : undefined}
                />
            )}
        </ChartFrame>
    );
};
