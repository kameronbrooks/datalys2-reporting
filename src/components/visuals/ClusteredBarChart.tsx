import React, { useContext, useMemo, useRef, useState } from "react";
import { scaleOrdinal } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ReportVisualElement, ColorProperty, ThresholdConfig } from "../../lib/types";
import { seriesColors } from "../../lib/color-utility";
import { buildCategorySeries, seriesTotal } from "../../lib/series-utility";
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
import { Bar, barSlots } from "./chart/Bar";
import { measureText } from "./chart/axis-layout";
import { resolveThreshold, ThresholdLine } from "./chart/threshold";

/**
 * Props for the ClusteredBarChart component.
 */
export interface ClusteredBarChartProps extends ReportVisual, ChartExportProps {
    /** Additional visual elements like markers or trend lines. */
    otherElements?: ReportVisualElement[];
    /** Column to use for the X-axis (categories). */
    xColumn?: string | number;
    /** Column(s) to use for the Y-axis (values). Multiple columns create clusters. */
    yColumns?: string | string[];

    title?: string;
    width?: number;
    height?: number;
    /** Minimum value for the Y-axis. Defaults to 0, or lower when the data is negative. */
    minY?: number;
    /** Maximum value for the Y-axis. If not provided, calculated from data. */
    maxY?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the bars. */
    colors?: ColorProperty;
    /** Whether to show the legend. Defaults to true. */
    showLegend?: boolean;
    /** Optional title for the legend. */
    legendTitle?: string;
    /** Whether to show value labels inside the bars. Defaults to false. */
    showLabels?: boolean;
    /**
     * Optional threshold configuration for pass/fail coloring.
     * When provided, bars will be colored based on whether values pass or fail the threshold.
     */
    threshold?: ThresholdConfig;
}

const DEFAULT_Y_COLUMNS = [1] as unknown as string[];

/**
 * ClusteredBarChart Component
 * Renders a bar chart where multiple series are grouped (clustered) for each category.
 */
export const ClusteredBarChart: React.FC<ClusteredBarChartProps> = ({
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
    showLabels = false,
    threshold
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ rowIndex: number; key: string; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'clustered-bar',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const { rows, keys } = useMemo(() => buildCategorySeries(dataset, xColumn, yColumns), [dataset, xColumn, yColumns]);
    const thresholdConfig = useMemo(() => resolveThreshold(threshold), [threshold]);

    const resolvedColors = useMemo(() => seriesColors(colors), [colors]);
    const colorScale = useMemo(() => scaleOrdinal<string, string>()
        .domain(keys)
        .range(resolvedColors), [keys, resolvedColors]);

    // Value axis: always holds zero (bars grow from it), covers negatives,
    // keeps a visible threshold line in view, and rounds automatic ends.
    const domain = useMemo(() => {
        const values: Array<number | null> = [];
        for (const row of rows) for (const key of keys) values.push(row.values[key]);
        return valueDomain(values, {
            min: minY,
            max: maxY,
            include: thresholdConfig?.showLine ? [thresholdConfig.value] : []
        });
    }, [rows, keys, minY, maxY, thresholdConfig]);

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

    // One band per row (repeated labels keep their own band), then one
    // bar per series inside it.
    const slots = useMemo(() => barSlots(xScale.bandwidth, keys.length), [xScale, keys]);

    const legendItems: VisualLegendItem[] = useMemo(() => {
        const totals = keys.map(key => seriesTotal(rows, key));
        const grandTotal = totals.reduce((sum, total) => sum + total, 0);
        return keys.map((key, index) => ({
            key,
            label: key,
            value: totals[index],
            percentage: grandTotal > 0 ? (totals[index] / grandTotal) * 100 : 0,
            fill: colorScale(key),
            // A threshold recolors every bar, so the swatch shows both of its colors.
            fills: thresholdConfig ? [thresholdConfig.passColor, thresholdConfig.failColor] : undefined
        }));
    }, [keys, rows, colorScale, thresholdConfig]);

    const hasData = !!dataset && rows.length > 0 && keys.length > 0;
    const [domainMin, domainMax] = domain;
    const inDomain = (value: number) => value >= domainMin && value <= domainMax;
    const clampToDomain = (value: number) => Math.min(Math.max(value, domainMin), domainMax);
    // Bars grow from zero, or from the nearest end of the axis when minY/maxY leave zero out.
    const baselineY = yScale(clampToDomain(0));
    const barWidth = slots.barWidth;
    // A value label may use its bar's own width, or the whole category when there is one series.
    const labelRoom = keys.length === 1 ? xScale.step - 4 : barWidth + chartTheme.barGap;

    // A threshold colors every bar by its own value; applyTo and blendWidth do not apply to bars.
    const barColor = (key: string, value: number) =>
        thresholdConfig ? thresholdConfig.colorFor(value) : colorScale(key);

    const hoveredRow = hover ? rows[hover.rowIndex] : undefined;
    const hoveredValue = hover && hoveredRow ? hoveredRow.values[hover.key] : null;

    return (
        <ChartFrame
            className="dl2-clustered-bar-chart"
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
                aria-label={title ?? "Clustered Bar Chart"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    <HorizontalGrid positions={yTicks.map(tick => tick.position)} width={innerWidth} />

                    {thresholdConfig && thresholdConfig.showLine && inDomain(thresholdConfig.value) && (
                        <ThresholdLine y={yScale(thresholdConfig.value)} width={innerWidth} lineStyle={thresholdConfig.lineStyle} />
                    )}

                    {/* Bar groups: one per row, one bar per series */}
                    <g className="dl2-series-layer">
                        {rows.map((row, rowIndex) => {
                            const groupX = xScale.start(rowIndex);
                            if (!Number.isFinite(groupX)) return null;

                            return (
                                <g key={row.key} className="dl2-bar-group" transform={`translate(${groupX}, 0)`}>
                                    {keys.map((key, keyIndex) => {
                                        const value = row.values[key];
                                        const barX = slots.offset(keyIndex);
                                        // A missing value draws nothing; it is not a zero.
                                        if (value === null || value === undefined) return null;

                                        // The bar runs from the baseline to its value, cut off at the ends of the axis.
                                        const valueY = yScale(clampToDomain(value));
                                        const barY = Math.min(baselineY, valueY);
                                        const barHeight = Math.abs(baselineY - valueY);
                                        // Zero, or a value entirely outside the axis: no bar.
                                        if (!(barHeight > 0) || !Number.isFinite(barY)) return null;

                                        const track = (event: React.MouseEvent) =>
                                            setHover({ rowIndex, key, x: event.clientX, y: event.clientY });
                                        // The data end is rounded, unless the bar is cut off there by the axis.
                                        const isCutOff = value < domainMin || value > domainMax;
                                        const label = showLabels ? value.toLocaleString() : null;

                                        return (
                                            <g key={key}>
                                                <Bar
                                                    x={barX}
                                                    y={barY}
                                                    width={barWidth}
                                                    height={barHeight}
                                                    end={isCutOff ? "none" : (value < 0 ? "bottom" : "top")}
                                                    fill={barColor(key, value)}
                                                    className={hover?.rowIndex === rowIndex && hover?.key === key ? "dl2-bar--hover" : undefined}
                                                    pointerEvents="none"
                                                />
                                                {/* Hover target: the bar's whole share of the category, full height, so thin and short bars are easy to reach */}
                                                <rect
                                                    className="dl2-bar-hit"
                                                    x={(xScale.bandwidth / keys.length) * keyIndex}
                                                    y={0}
                                                    width={xScale.bandwidth / keys.length}
                                                    height={innerHeight}
                                                    fill="transparent"
                                                    onMouseEnter={track}
                                                    onMouseMove={track}
                                                    onMouseLeave={() => setHover(null)}
                                                />
                                                {/* Optional value label past the end of the bar, in the text color; left out where it would run into its neighbours */}
                                                {label !== null && measureText(label, chartTheme.valueLabelFontSize) <= labelRoom && (
                                                    <text
                                                        className="dl2-value-label"
                                                        x={barX + barWidth / 2}
                                                        y={value < 0 ? barY + barHeight + chartTheme.valueLabelFontSize + 2 : barY - 5}
                                                        textAnchor="middle"
                                                        fill="var(--dl2-text-secondary)"
                                                        fontSize={chartTheme.valueLabelFontSize}
                                                        style={{ pointerEvents: "none" }}
                                                    >
                                                        {label}
                                                    </text>
                                                )}
                                            </g>
                                        );
                                    })}
                                </g>
                            );
                        })}
                    </g>

                    {domainMin < 0 && domainMax > 0 && <ZeroLine y={yScale(0)} width={innerWidth} />}
                    <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} rotate={layout.xRotate} labelOffset={layout.xLabelOffset} />
                    <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Layer for additional visual elements (markers, trends, etc.) */}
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
                    rows={[{ color: barColor(hover.key, hoveredValue), label: hover.key, value: hoveredValue.toLocaleString() }]}
                />
            )}
        </ChartFrame>
    );
};
