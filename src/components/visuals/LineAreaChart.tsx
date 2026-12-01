import React, { useContext, useMemo, useRef, useState } from "react";
import { scaleOrdinal } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ReportVisualElement, ColorProperty, ThresholdConfig } from "../../lib/types";
import { seriesColors } from "../../lib/color-utility";
import { buildCategorySeries, seriesTotal } from "../../lib/series-utility";
import { valueDomain } from "../../lib/scale-utility";
import { areaPath, flattenCurve, polylinePath, splitRuns, type Point } from "../../lib/threshold-geometry";
import { VisualLegend, VisualLegendItem } from "./VisualLegend";
import { ReportVisualElementsLayer } from "./elements/ReportVisualElementsLayer";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth, useSvgId } from "./chart/ChartFrame";
import { BottomAxis, HorizontalGrid, LeftAxis, ZeroLine } from "./chart/Axes";
import { categoryValueLayout } from "./chart/cartesian-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme } from "./chart/chart-theme";
import { resolveThreshold, ThresholdLine, ThresholdSeries } from "./chart/threshold";

/**
 * Props shared by the line and area charts. The area chart adds a fill
 * below each line and lets the line and markers be switched off.
 */
export interface LineAreaChartProps extends ReportVisual, ChartExportProps {
    /** Additional visual elements like markers or trend lines. */
    otherElements?: ReportVisualElement[];
    /** Column for the X-axis (categories or time). */
    xColumn?: string | number;
    /** Column(s) for the Y-axis (numerical values). */
    yColumns?: string | string[];
    title?: string;
    width?: number;
    height?: number;
    /** Fixed minimum value for the Y-axis. */
    minY?: number;
    /** Fixed maximum value for the Y-axis. */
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
    /** Whether to show value labels above points. Defaults to false. */
    showLabels?: boolean;
    /** Whether to use monotone cubic interpolation for smooth curves. Defaults to false. */
    smooth?: boolean;
    /**
     * Optional threshold configuration for pass/fail coloring.
     * Lines, areas and markers are colored by whether values pass or fail,
     * with a fade at each point where the series crosses the threshold.
     */
    threshold?: ThresholdConfig;
    /** Area charts: opacity of the fill (0-1). Defaults to 0.3; 0 hides the fill. */
    fillOpacity?: number;
    /** Area charts: whether to draw the line on top of the fill. Defaults to true. */
    showLine?: boolean;
    /** Area charts: whether to draw point markers. Defaults to true. */
    showMarkers?: boolean;
}

interface LineAreaChartCoreProps extends LineAreaChartProps {
    variant: "line" | "area";
}

const DEFAULT_Y_COLUMNS = [1] as unknown as string[];

interface SeriesPoint extends Point {
    index: number;
    value: number | null;
}

/**
 * Shared implementation of the line and area charts: a category x-axis, a
 * value y-axis and one line (optionally filled) per series.
 */
export const LineAreaChart: React.FC<LineAreaChartCoreProps> = ({
    variant,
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
    smooth = false,
    threshold,
    fillOpacity = 0.3,
    showLine = true,
    showMarkers = true
}) => {
    const isArea = variant === "area";
    // The line chart has no switches for these: it always draws line and markers.
    const drawLine = isArea ? showLine : true;
    const markersWanted = isArea ? showMarkers : true;
    const fill = isArea ? Math.max(0, Math.min(1, Number(fillOpacity) || 0)) : 0;

    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const svgId = useSvgId(`dl2-${variant}`);
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || variant,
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

    // Value axis: covers negatives, keeps a visible threshold line in view,
    // and rounds automatic ends to a clean tick.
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
        scale: { type: "point", padding: 0.5 }
    }), [rows, domain, chartWidth, height, chartMargin, xAxisLabel, yAxisLabel]);
    const { margin: plotMargin, innerWidth, innerHeight, xScale, yScale, xTicks, yTicks } = layout;

    // Each series as points, and as the polylines that get drawn: one per
    // unbroken run, so a missing value leaves a gap.
    const series = useMemo(() => keys.map((key) => {
        const points: SeriesPoint[] = rows.map((row, index) => {
            const value = row.values[key];
            return { index, value, x: xScale.center(index), y: value === null ? NaN : yScale(value) };
        });
        const runs = splitRuns(points, point => point.value !== null)
            .map(run => flattenCurve(run.map(point => ({ x: point.x, y: point.y })), smooth));
        return { key, points, runs };
    }), [keys, rows, xScale, yScale, smooth]);

    const legendItems: VisualLegendItem[] = useMemo(() => {
        const totals = keys.map(key => seriesTotal(rows, key));
        const grandTotal = totals.reduce((sum, total) => sum + total, 0);
        return keys.map((key, index) => ({
            key,
            label: key,
            value: totals[index],
            percentage: grandTotal > 0 ? (totals[index] / grandTotal) * 100 : 0,
            fill: colorScale(key),
            // A series recolored by the threshold is keyed by both of its colors.
            fills: thresholdConfig?.colorsLines ? [thresholdConfig.passColor, thresholdConfig.failColor] : undefined
        }));
    }, [keys, rows, colorScale, thresholdConfig]);

    const hasData = !!dataset && rows.length > 0 && keys.length > 0;
    const [domainMin, domainMax] = domain;
    const inDomain = (value: number) => value >= domainMin && value <= domainMax;
    const baselineY = yScale(Math.min(Math.max(0, domainMin), domainMax));
    const thresholdY = thresholdConfig ? yScale(thresholdConfig.value) : NaN;
    const clipId = `${svgId}-clip`;

    const handleMove = (event: React.MouseEvent<SVGRectElement>) => {
        if (rows.length === 0) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width === 0) return;
        const plotX = ((event.clientX - rect.left) / rect.width) * innerWidth;
        const raw = xScale.step > 0 ? Math.round((plotX - xScale.center(0)) / xScale.step) : 0;
        const index = Math.min(rows.length - 1, Math.max(0, raw));
        setHover({ index, x: event.clientX, y: event.clientY });
    };

    // A long series would bury its own line under markers; they then show on hover only.
    // Markers stay when they alone carry the pass/fail colors (threshold applyTo "markers").
    const markersCarryThreshold = !!thresholdConfig && thresholdConfig.colorsMarkers && !thresholdConfig.colorsLines;
    const drawMarkers = markersWanted && (rows.length <= chartTheme.maxVisibleMarkers || markersCarryThreshold);

    const markerColor = (key: string, value: number) =>
        thresholdConfig?.colorsMarkers ? thresholdConfig.colorFor(value) : colorScale(key);

    return (
        <ChartFrame
            className={isArea ? "dl2-area-chart" : "dl2-line-chart"}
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
                aria-label={title ?? (isArea ? "Area Chart" : "Line Chart")}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <defs>
                    {/* Keeps series inside the plot when minY/maxY cut the data off. */}
                    <clipPath id={clipId}>
                        <rect x={-2} y={-2} width={innerWidth + 4} height={innerHeight + 4} />
                    </clipPath>
                </defs>
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    <HorizontalGrid positions={yTicks.map(tick => tick.position)} width={innerWidth} />

                    {thresholdConfig && thresholdConfig.showLine && inDomain(thresholdConfig.value) && (
                        <ThresholdLine y={thresholdY} width={innerWidth} lineStyle={thresholdConfig.lineStyle} />
                    )}

                    {/* Fills and lines */}
                    <g className="dl2-series-layer" clipPath={`url(#${clipId})`}>
                        {series.map(({ key, runs }, seriesIndex) => {
                            const baseColor = colorScale(key);

                            if (thresholdConfig?.colorsLines) {
                                return (
                                    <ThresholdSeries
                                        key={key}
                                        runs={runs}
                                        thresholdY={thresholdY}
                                        threshold={thresholdConfig}
                                        plotWidth={innerWidth}
                                        baselineY={isArea ? baselineY : undefined}
                                        fillOpacity={fill}
                                        showLine={drawLine}
                                        idPrefix={`${svgId}-s${seriesIndex}`}
                                    />
                                );
                            }

                            return (
                                <g key={key} className="dl2-series">
                                    {fill > 0 && runs.map((run, i) => (
                                        <path
                                            key={`fill-${i}`}
                                            className="dl2-series-fill"
                                            d={areaPath(run, baselineY)}
                                            fill={baseColor}
                                            fillOpacity={fill}
                                            stroke="none"
                                        />
                                    ))}
                                    {drawLine && runs.map((run, i) => (
                                        <path
                                            key={`line-${i}`}
                                            className="dl2-series-line"
                                            d={polylinePath(run)}
                                            fill="none"
                                            stroke={baseColor}
                                            strokeWidth={chartTheme.lineWidth}
                                            strokeLinejoin="round"
                                            strokeLinecap="round"
                                        />
                                    ))}
                                </g>
                            );
                        })}
                    </g>

                    {domainMin < 0 && domainMax > 0 && <ZeroLine y={yScale(0)} width={innerWidth} />}
                    <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} rotate={layout.xRotate} labelOffset={layout.xLabelOffset} />
                    <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Hover guide */}
                    {hover && (
                        <line
                            className="dl2-hover-guide"
                            x1={xScale.center(hover.index)}
                            x2={xScale.center(hover.index)}
                            y1={0}
                            y2={innerHeight}
                            stroke={chartTheme.axisColor}
                            strokeWidth={1}
                            pointerEvents="none"
                        />
                    )}

                    {/* Markers and value labels */}
                    {series.map(({ key, points, runs }) => (
                        <g key={key} className="dl2-series-markers">
                            {points.map((point) => {
                                if (point.value === null || !inDomain(point.value)) return null;
                                const isHovered = hover?.index === point.index;
                                // With markers off, a point still shows while hovered, and
                                // when it has no neighbours to form a line with.
                                const isolated = !drawMarkers && runs.some(run => run.length === 1 && run[0].x === point.x);
                                const visible = drawMarkers || isHovered || isolated;
                                return (
                                    <g key={point.index}>
                                        {visible && (
                                            <circle
                                                className="dl2-series-marker"
                                                cx={point.x}
                                                cy={point.y}
                                                r={isHovered ? chartTheme.markerHoverRadius : (isolated ? chartTheme.lineWidth : chartTheme.markerRadius)}
                                                fill={markerColor(key, point.value)}
                                                stroke={chartTheme.surfaceColor}
                                                strokeWidth={isolated && !isHovered ? 0 : 2}
                                                style={{ transition: "r 0.15s" }}
                                                pointerEvents="none"
                                            />
                                        )}
                                        {showLabels && (
                                            <text
                                                className="dl2-value-label"
                                                x={point.x}
                                                y={point.y - 10}
                                                textAnchor="middle"
                                                fill="var(--dl2-text-secondary)"
                                                stroke={chartTheme.surfaceColor}
                                                strokeWidth={3}
                                                strokeLinejoin="round"
                                                fontSize={chartTheme.valueLabelFontSize}
                                                style={{ pointerEvents: "none", paintOrder: "stroke" }}
                                            >
                                                {point.value.toLocaleString()}
                                            </text>
                                        )}
                                    </g>
                                );
                            })}
                        </g>
                    ))}

                    <ReportVisualElementsLayer
                        elements={otherElements}
                        innerWidth={innerWidth}
                        innerHeight={innerHeight}
                        xScale={xScale.byLabel as any}
                        yScale={yScale as any}
                        defaultValueAxis="y"
                    />

                    {/* Pointer capture for the hover tooltip: nearest category under the cursor. */}
                    <rect
                        className="dl2-hover-capture"
                        x={0}
                        y={0}
                        width={innerWidth}
                        height={innerHeight}
                        fill="transparent"
                        onMouseMove={handleMove}
                        onMouseLeave={() => setHover(null)}
                    />
                </g>
            </svg>

            {hover && rows[hover.index] && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={rows[hover.index].label}
                    rows={keys
                        .filter(key => rows[hover.index].values[key] !== null)
                        .map(key => {
                            const value = rows[hover.index].values[key] as number;
                            return { color: markerColor(key, value), label: key, value: value.toLocaleString() };
                        })}
                />
            )}
        </ChartFrame>
    );
};
