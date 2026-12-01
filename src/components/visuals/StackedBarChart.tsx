import React, { useContext, useMemo, useRef, useState } from "react";
import { scaleOrdinal, stack, stackOffsetDiverging } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ReportVisualElement, ColorProperty } from "../../lib/types";
import { seriesColors } from "../../lib/color-utility";
import { buildCategorySeries, seriesTotal, type CategoryRow } from "../../lib/series-utility";
import { valueDomain } from "../../lib/scale-utility";
import { VisualLegend, VisualLegendItem } from "./VisualLegend";
import { ReportVisualElementsLayer } from "./elements/ReportVisualElementsLayer";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { BottomAxis, HorizontalGrid, LeftAxis, ZeroLine } from "./chart/Axes";
import { categoryValueLayout } from "./chart/cartesian-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme } from "./chart/chart-theme";
import { Bar } from "./chart/Bar";
import { measureText } from "./chart/axis-layout";

/**
 * Props for the StackedBarChart component.
 */
export interface StackedBarChartProps extends ReportVisual, ChartExportProps {
    /** Additional visual elements like markers or trend lines. */
    otherElements?: ReportVisualElement[];
    /** Column to use for the X-axis (categories). */
    xColumn?: string | number;
    /** Column(s) to use for the Y-axis (values). Each column is one layer of the stack. */
    yColumns?: string | string[];
    title?: string;
    width?: number;
    height?: number;
    /** Minimum value for the Y-axis. Defaults to 0, or lower when the data is negative. */
    minY?: number;
    /** Maximum value for the Y-axis. If not provided, the tallest stack. */
    maxY?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the series. */
    colors?: ColorProperty;
    /** Whether to show the legend. Defaults to true. */
    showLegend?: boolean;
    legendTitle?: string;
    /** Whether to show value labels inside the segments. Defaults to false. */
    showLabels?: boolean;
}

const DEFAULT_Y_COLUMNS = [1] as unknown as string[];

/** Segments shorter than this get no value label. */
const MIN_LABEL_HEIGHT = 15;

/**
 * StackedBarChart Component
 * Renders one bar per category with the series stacked on top of each other.
 * Positive values stack upward from zero and negative values downward.
 */
export const StackedBarChart: React.FC<StackedBarChartProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    xColumn = 0,
    yColumns = DEFAULT_Y_COLUMNS,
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
    minY,
    maxY,
    xAxisLabel,
    yAxisLabel,
    chartMargin,
    colors,
    showLegend = true,
    legendTitle,
    showLabels = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ rowIndex: number; key: string; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'stacked-bar',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const { rows, keys } = useMemo(() => buildCategorySeries(dataset, xColumn, yColumns), [dataset, xColumn, yColumns]);

    const resolvedColors = useMemo(() => seriesColors(colors), [colors]);
    const colorScale = useMemo(() => scaleOrdinal<string, string>()
        .domain(keys)
        .range(resolvedColors), [keys, resolvedColors]);

    // One layer per series, in yColumns order. Diverging stacking keeps
    // positive segments above zero and negative segments below it. A missing
    // value takes no room in the stack (and is not drawn).
    const layers = useMemo(() => {
        if (keys.length === 0) return [];
        return stack<CategoryRow, string>()
            .keys(keys)
            .value((row, key) => row.values[key] ?? 0)
            .offset(stackOffsetDiverging)(rows);
    }, [rows, keys]);

    // Value axis: spans the tallest positive and the deepest negative stack.
    const domain = useMemo(() => {
        const ends: number[] = [];
        for (const layer of layers) for (const segment of layer) ends.push(segment[0], segment[1]);
        return valueDomain(ends, { min: minY, max: maxY });
    }, [layers, minY, maxY]);

    // Margins sized to the tick labels on both axes, the two scales, and the ticks.
    const layout = useMemo(() => categoryValueLayout({
        rows,
        domain,
        chartWidth,
        height,
        chartMargin,
        xAxisLabel,
        yAxisLabel,
        scale: { type: "band", padding: 0.2 }
    }), [rows, domain, chartWidth, height, chartMargin, xAxisLabel, yAxisLabel]);
    const { margin: plotMargin, innerWidth, innerHeight, xScale, yScale, xTicks, yTicks } = layout;

    const legendItems: VisualLegendItem[] = useMemo(() => {
        const totals = keys.map(key => seriesTotal(rows, key));
        const grandTotal = totals.reduce((sum, total) => sum + total, 0);
        return keys.map((key, index) => ({
            key,
            label: key,
            value: totals[index],
            percentage: grandTotal > 0 ? (totals[index] / grandTotal) * 100 : 0,
            fill: colorScale(key)
        }));
    }, [keys, rows, colorScale]);

    const hasData = !!dataset && rows.length > 0 && keys.length > 0;
    const [domainMin, domainMax] = domain;
    const clampToDomain = (value: number) => Math.min(Math.max(value, domainMin), domainMax);
    // Bars are capped in width and centred in their category.
    const barWidth = Math.min(chartTheme.maxBarWidth, xScale.bandwidth);
    const barInset = (xScale.bandwidth - barWidth) / 2;

    // The outer ends of each row's stack: only the segment that ends there is rounded.
    const stackEnds = useMemo(() => rows.map((_, rowIndex) => {
        let top = 0;
        let bottom = 0;
        for (const layer of layers) {
            const segment = layer[rowIndex];
            if (!segment || segment.data.values[layer.key] === null || segment.data.values[layer.key] === undefined) continue;
            top = Math.max(top, segment[0], segment[1]);
            bottom = Math.min(bottom, segment[0], segment[1]);
        }
        return { top, bottom };
    }), [rows, layers]);

    const hoveredRow = hover ? rows[hover.rowIndex] : undefined;
    const hoveredValue = hover && hoveredRow ? hoveredRow.values[hover.key] : null;

    return (
        <ChartFrame
            className="dl2-stacked-bar-chart"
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
            legend={showLegend && legendItems.length > 0 ? <VisualLegend title={legendTitle} items={legendItems} /> : null}
            footer={exportMenu}
        >
            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Stacked Bar Chart"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    <HorizontalGrid positions={yTicks.map(tick => tick.position)} width={innerWidth} />

                    {/* Stacked bars: one group per series, one segment per row */}
                    <g className="dl2-series-layer">
                        {layers.map((layer) => (
                            <g key={layer.key} className="dl2-series" fill={colorScale(layer.key)}>
                                {layer.map((segment, rowIndex) => {
                                    const row = segment.data;
                                    const value = row.values[layer.key];
                                    const barX = xScale.start(rowIndex) + barInset;
                                    // A missing value draws nothing; it is not a zero.
                                    if (value === null || value === undefined || !Number.isFinite(barX)) return null;

                                    // The segment's span on the value axis, cut off at the ends of the axis.
                                    const upper = Math.max(segment[0], segment[1]);
                                    const lower = Math.min(segment[0], segment[1]);
                                    let topY = yScale(clampToDomain(upper));
                                    let bottomY = yScale(clampToDomain(lower));
                                    // Zero, or a segment entirely outside the axis: nothing to draw.
                                    if (!(bottomY - topY > 0) || !Number.isFinite(topY)) return null;

                                    // A thin gap on the side facing zero separates a segment from the one
                                    // it sits on, so the outer end of the stack stays at its true value.
                                    if (bottomY - topY > chartTheme.barGap + 1) {
                                        if (value > 0 && lower > 0) bottomY -= chartTheme.barGap;
                                        if (value < 0 && upper < 0) topY += chartTheme.barGap;
                                    }
                                    const barHeight = bottomY - topY;

                                    // Only the segment at the outer end of the stack is rounded, and not where the axis cuts it off.
                                    const ends = stackEnds[rowIndex];
                                    const end = value > 0 && upper === ends.top && upper <= domainMax
                                        ? "top"
                                        : (value < 0 && lower === ends.bottom && lower >= domainMin ? "bottom" : "none");

                                    const track = (event: React.MouseEvent) =>
                                        setHover({ rowIndex, key: layer.key, x: event.clientX, y: event.clientY });
                                    const label = showLabels && barHeight > MIN_LABEL_HEIGHT ? value.toLocaleString() : null;

                                    return (
                                        <g key={row.key}>
                                            <Bar
                                                x={barX}
                                                y={topY}
                                                width={barWidth}
                                                height={barHeight}
                                                end={end}
                                                className={hover?.rowIndex === rowIndex && hover?.key === layer.key ? "dl2-bar--hover" : undefined}
                                                pointerEvents="none"
                                            />
                                            {/* Hover target: the segment's height across the whole category, so narrow bars are easy to reach */}
                                            <rect
                                                className="dl2-bar-hit"
                                                x={xScale.start(rowIndex)}
                                                y={topY}
                                                width={xScale.bandwidth}
                                                height={barHeight}
                                                fill="transparent"
                                                stroke="none"
                                                onMouseEnter={track}
                                                onMouseMove={track}
                                                onMouseLeave={() => setHover(null)}
                                            />
                                            {/* Optional value label inside the segment, with a dark edge so it reads on every series color */}
                                            {label !== null && measureText(label, chartTheme.valueLabelFontSize) <= barWidth - 4 && (
                                                <text
                                                    className="dl2-value-label dl2-value-label--inside"
                                                    x={barX + barWidth / 2}
                                                    y={topY + barHeight / 2}
                                                    textAnchor="middle"
                                                    dominantBaseline="central"
                                                    fill="#ffffff"
                                                    stroke="rgba(0, 0, 0, 0.45)"
                                                    strokeWidth={2.5}
                                                    strokeLinejoin="round"
                                                    fontSize={chartTheme.valueLabelFontSize}
                                                    fontWeight={600}
                                                    style={{ pointerEvents: "none", paintOrder: "stroke" }}
                                                >
                                                    {label}
                                                </text>
                                            )}
                                        </g>
                                    );
                                })}
                            </g>
                        ))}
                    </g>

                    {domainMin < 0 && domainMax > 0 && <ZeroLine y={yScale(0)} width={innerWidth} />}
                    <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} rotate={layout.xRotate} labelOffset={layout.xLabelOffset} />
                    <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Overlay layer for additional visual elements */}
                    <ReportVisualElementsLayer
                        elements={otherElements}
                        innerWidth={innerWidth}
                        innerHeight={innerHeight}
                        xScale={xScale.byLabel as any}
                        yScale={yScale as any}
                        defaultValueAxis="y"
                    />
                </g>
            </svg>

            {hover && hoveredRow && hoveredValue !== null && hoveredValue !== undefined && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={hoveredRow.label}
                    rows={[
                        { color: colorScale(hover.key), label: hover.key, value: hoveredValue.toLocaleString() },
                        {
                            label: "Total",
                            value: keys.reduce((sum, key) => sum + (hoveredRow.values[key] ?? 0), 0).toLocaleString()
                        }
                    ]}
                />
            )}
        </ChartFrame>
    );
};
