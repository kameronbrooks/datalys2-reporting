import React, { useContext, useMemo, useRef, useState } from "react";
import { scaleLinear, scaleOrdinal } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ReportVisualElement, Dataset, ColorProperty } from "../../lib/types";
import { seriesColors } from "../../lib/color-utility";
import { categoryLabeller, getCell, resolveColumn, toNumber } from "../../lib/series-utility";
import { tickFormatter, valueDomain } from "../../lib/scale-utility";
import { VisualLegend, VisualLegendItem } from "./VisualLegend";
import { ReportVisualElementsLayer } from "./elements/ReportVisualElementsLayer";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { BottomAxis, HorizontalGrid, LeftAxis, VerticalGrid } from "./chart/Axes";
import { leftMarginFor, measureText, resolveMargin, valueTicks, type AxisTick } from "./chart/axis-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme } from "./chart/chart-theme";

export interface ScatterPlotProps extends ReportVisual, ChartExportProps {
    otherElements?: ReportVisualElement[];
    xColumn?: string | number;
    yColumn?: string | number;
    categoryColumn?: string | number;
    title?: string;
    width?: number;
    height?: number;
    minX?: number;
    maxX?: number;
    minY?: number;
    maxY?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    colors?: ColorProperty;
    showLegend?: boolean;
    legendTitle?: string;
    pointSize?: number;
    showTrendline?: boolean;
    showCorrelation?: boolean;
}

interface ScatterPoint {
    /** Row index in the dataset; unique per point. */
    index: number;
    x: number;
    y: number;
    category: string;
}

interface ScatterData {
    points: ScatterPoint[];
    /** Distinct categories in first-seen order. */
    categories: string[];
    /** True when `categoryColumn` names a real column. */
    hasCategory: boolean;
    xName: string;
    yName: string;
}

interface Regression {
    slope: number;
    intercept: number;
}

/** Category given to every point when there is no category column. */
const DEFAULT_CATEGORY = "Default";
/** Legend and tooltip text for a missing category value. */
const BLANK_CATEGORY = "(blank)";
/**
 * Documented default of `pointSize`. The ring is drawn half inside the point,
 * so the visible dot is 4px: the same as chartTheme.markerRadius.
 */
const DEFAULT_POINT_SIZE = 5;
/** How much a point grows while hovered (documented). */
const HOVER_GROWTH = 3;
/** Most ticks the x-axis starts with before it is thinned to fit the width. */
const MAX_X_TICKS = 10;
/** Clear space kept between two neighbouring x tick labels. */
const TICK_LABEL_GAP = 8;
/** Width of the surface-colored ring that separates overlapping points. */
const POINT_RING_WIDTH = 2;
/** The built-in trendline is documented as red: the theme's red, so it follows light/dark. */
const TRENDLINE_COLOR = "var(--dl2-error, red)";

const NO_DATA: ScatterData = { points: [], categories: [], hasCategory: false, xName: "X", yName: "Y" };

/**
 * Reads the dataset into points. Rows with a missing, blank or non-numeric
 * x or y are skipped.
 */
function readPoints(
    dataset: Dataset | undefined,
    xColumn: string | number,
    yColumn: string | number,
    categoryColumn: string | number | undefined
): ScatterData {
    if (!dataset || !Array.isArray(dataset.data)) return NO_DATA;

    const xIndex = resolveColumn(dataset, xColumn, "xColumn");
    const yIndex = resolveColumn(dataset, yColumn, "yColumn");
    const categoryIndex = categoryColumn !== undefined && categoryColumn !== null
        ? resolveColumn(dataset, categoryColumn, "categoryColumn")
        : undefined;
    if (xIndex === undefined || yIndex === undefined) return NO_DATA;

    const hasCategory = categoryIndex !== undefined;
    // Categories group points, so dates are labelled by day (UTC): every
    // point on the same day belongs to the same category.
    const labelOf = categoryLabeller([]);

    const points: ScatterPoint[] = [];
    const categories: string[] = [];
    const seen = new Set<string>();
    dataset.data.forEach((row, index) => {
        const x = toNumber(getCell(dataset, row, xIndex));
        const y = toNumber(getCell(dataset, row, yIndex));
        if (x === null || y === null) return;

        const category = hasCategory
            ? (labelOf(getCell(dataset, row, categoryIndex)) || BLANK_CATEGORY)
            : DEFAULT_CATEGORY;
        if (!seen.has(category)) {
            seen.add(category);
            categories.push(category);
        }
        points.push({ index, x, y, category });
    });

    return {
        points,
        categories,
        hasCategory,
        xName: dataset.columns?.[xIndex] ?? "X",
        yName: dataset.columns?.[yIndex] ?? "Y"
    };
}

/**
 * Least-squares line and Pearson correlation over all points.
 *
 * `regression` is null when no line can be fitted: fewer than two points, or
 * every point has the same x. r is 0 when either axis has no spread.
 */
function computeStats(points: ScatterPoint[]): { regression: Regression | null; r: number; rSquared: number } {
    const n = points.length;
    if (n < 2) return { regression: null, r: 0, rSquared: 0 };

    let meanX = 0;
    let meanY = 0;
    for (const point of points) {
        meanX += point.x / n;
        meanY += point.y / n;
    }

    // Sums of squares about the means: stable for large values such as timestamps.
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (const point of points) {
        const dx = point.x - meanX;
        const dy = point.y - meanY;
        sxx += dx * dx;
        syy += dy * dy;
        sxy += dx * dy;
    }

    const distinctX = points.some(point => point.x !== points[0].x);
    const distinctY = points.some(point => point.y !== points[0].y);

    let regression: Regression | null = null;
    if (distinctX && sxx > 0) {
        const slope = sxy / sxx;
        const intercept = meanY - slope * meanX;
        if (Number.isFinite(slope) && Number.isFinite(intercept)) regression = { slope, intercept };
    }

    const denominator = Math.sqrt(sxx * syy);
    const rawR = distinctX && distinctY && denominator > 0 ? sxy / denominator : 0;
    const r = Number.isFinite(rawR) ? Math.max(-1, Math.min(1, rawR)) : 0;
    return { regression, r, rSquared: r * r };
}

/**
 * The part of the regression line that lies inside the plot: the line is cut
 * where it crosses the top or bottom of the y domain. Null when none of it
 * is inside.
 */
function clipRegression(
    regression: Regression,
    [xLo, xHi]: [number, number],
    [yLo, yHi]: [number, number]
): { x1: number; y1: number; x2: number; y2: number } | null {
    const { slope, intercept } = regression;
    let from = Math.min(xLo, xHi);
    let to = Math.max(xLo, xHi);
    const bottom = Math.min(yLo, yHi);
    const top = Math.max(yLo, yHi);

    if (slope === 0) {
        if (intercept < bottom || intercept > top) return null;
    } else {
        const a = (bottom - intercept) / slope;
        const b = (top - intercept) / slope;
        from = Math.max(from, Math.min(a, b));
        to = Math.min(to, Math.max(a, b));
    }
    if (!(from < to)) return null;

    const clampY = (y: number) => Math.min(top, Math.max(bottom, y));
    return { x1: from, y1: clampY(slope * from + intercept), x2: to, y2: clampY(slope * to + intercept) };
}

/** Prints a value in full, without floating-point noise. */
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
 * Scatter Plot Component
 * One point per row on two numeric axes, optionally colored by category,
 * with an optional regression trendline and correlation statistics.
 */
export const ScatterPlot: React.FC<ScatterPlotProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    xColumn = 0,
    yColumn = 1,
    categoryColumn,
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
    minX,
    maxX,
    minY,
    maxY,
    xAxisLabel,
    yAxisLabel,
    chartMargin,
    colors,
    showLegend = true,
    legendTitle,
    pointSize = DEFAULT_POINT_SIZE,
    showTrendline = false,
    showCorrelation = false
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || "scatter",
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const { points, categories, hasCategory, xName, yName } = useMemo(
        () => readPoints(dataset, xColumn, yColumn, categoryColumn),
        [dataset, xColumn, yColumn, categoryColumn]
    );

    // Regression and correlation over all plotted points, whatever their category.
    const stats = useMemo(() => computeStats(points), [points]);

    // Explicit bounds are used exactly; automatic ends are rounded outward to a clean tick.
    const xDomain = useMemo(
        () => valueDomain(points.map(point => point.x), { min: minX, max: maxX, includeZero: false }),
        [points, minX, maxX]
    );
    const yDomain = useMemo(
        () => valueDomain(points.map(point => point.y), { min: minY, max: maxY, includeZero: false }),
        [points, minY, maxY]
    );

    const baseMargin = useMemo(() => resolveMargin(chartMargin), [chartMargin]);
    const innerHeight = Math.max(0, height - baseMargin.top - baseMargin.bottom);

    const yScale = useMemo(() => scaleLinear().domain(yDomain).range([innerHeight, 0]), [yDomain, innerHeight]);
    const yTicks = useMemo(() => valueTicks(yScale, tickFormatter(yDomain)), [yScale, yDomain]);
    const plotMargin = useMemo(
        () => resolveMargin(chartMargin, leftMarginFor(yTicks, !!yAxisLabel)),
        [chartMargin, yTicks, yAxisLabel]
    );
    const innerWidth = Math.max(0, chartWidth - plotMargin.left - plotMargin.right);

    const xScale = useMemo(() => scaleLinear().domain(xDomain).range([0, innerWidth]), [xDomain, innerWidth]);
    const xTicks = useMemo(
        () => fitBottomTicks(count => valueTicks(xScale, tickFormatter(xDomain, count), count)),
        [xScale, xDomain]
    );

    const resolvedColors = useMemo(() => seriesColors(colors), [colors]);
    const colorScale = useMemo(() => scaleOrdinal<string, string>()
        .domain(categories)
        .range(resolvedColors), [categories, resolvedColors]);

    // The trendline spans the x domain and is cut where it leaves the plot.
    const trendline = useMemo(
        () => (showTrendline && stats.regression ? clipRegression(stats.regression, xDomain, yDomain) : null),
        [showTrendline, stats, xDomain, yDomain]
    );

    const legendItems: VisualLegendItem[] = useMemo(
        () => (hasCategory ? categories.map(category => ({ key: category, label: category, fill: colorScale(category) })) : []),
        [hasCategory, categories, colorScale]
    );

    // Points outside explicit axis bounds are not drawn over the margins.
    const visiblePoints = useMemo(() => points.filter(point =>
        point.x >= xDomain[0] && point.x <= xDomain[1] && point.y >= yDomain[0] && point.y <= yDomain[1]
    ), [points, xDomain, yDomain]);

    const hasData = points.length > 0;
    const requestedSize = Number(pointSize);
    const radius = Number.isFinite(requestedSize) && requestedSize >= 0 ? requestedSize : DEFAULT_POINT_SIZE;
    const hoveredPoint = hover ? visiblePoints.find(point => point.index === hover.index) : undefined;

    return (
        <ChartFrame
            className="dl2-scatter-plot"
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
                aria-label={title ?? "Scatter Plot"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${plotMargin.left}, ${plotMargin.top})`}>
                    <HorizontalGrid positions={yTicks.map(tick => tick.position)} width={innerWidth} />
                    <VerticalGrid positions={xTicks.map(tick => tick.position)} height={innerHeight} />

                    <BottomAxis y={innerHeight} width={innerWidth} ticks={xTicks} label={xAxisLabel} />
                    <LeftAxis height={innerHeight} ticks={yTicks} label={yAxisLabel} marginLeft={plotMargin.left} />

                    {/* Regression trendline */}
                    {trendline && (
                        <line
                            className="dl2-trendline"
                            x1={xScale(trendline.x1)}
                            y1={yScale(trendline.y1)}
                            x2={xScale(trendline.x2)}
                            y2={yScale(trendline.y2)}
                            stroke={TRENDLINE_COLOR}
                            strokeWidth={chartTheme.lineWidth}
                            strokeDasharray="5,5"
                            opacity={0.7}
                            pointerEvents="none"
                        />
                    )}

                    {/* One point per row */}
                    <g className="dl2-series-layer">
                        {visiblePoints.map((point) => (
                            <circle
                                key={point.index}
                                className="dl2-scatter-point"
                                cx={xScale(point.x)}
                                cy={yScale(point.y)}
                                r={hover?.index === point.index ? radius + HOVER_GROWTH : radius}
                                fill={colorScale(point.category)}
                                stroke={chartTheme.surfaceColor}
                                strokeWidth={POINT_RING_WIDTH}
                                opacity={0.8}
                                style={{ transition: "r 0.2s", cursor: "pointer" }}
                                onMouseEnter={(event) => setHover({ index: point.index, x: event.clientX, y: event.clientY })}
                                onMouseMove={(event) => setHover({ index: point.index, x: event.clientX, y: event.clientY })}
                                onMouseLeave={() => setHover(null)}
                            />
                        ))}
                    </g>

                    {/* Additional visual elements (trend, reference lines, markers, labels) in x-axis units */}
                    <ReportVisualElementsLayer
                        elements={otherElements}
                        innerWidth={innerWidth}
                        innerHeight={innerHeight}
                        xScale={xScale as any}
                        yScale={yScale as any}
                        xDomain={xDomain}
                        defaultValueAxis="y"
                    />
                </g>
            </svg>

            {/* Correlation statistics, over the top-right corner of the plot */}
            {showCorrelation && (
                <div
                    className="dl2-scatter-correlation"
                    style={{
                        position: "absolute",
                        top: plotMargin.top + 10,
                        right: plotMargin.right + 10,
                        backgroundColor: chartTheme.surfaceColor,
                        color: "var(--dl2-text-main)",
                        padding: "5px",
                        border: "1px solid var(--dl2-border-main)",
                        borderRadius: "var(--dl2-default-border-radius, 6px)",
                        fontSize: chartTheme.tickFontSize,
                        fontVariantNumeric: "tabular-nums",
                        opacity: 0.9,
                        pointerEvents: "none"
                    }}
                >
                    <div><strong>Correlation</strong></div>
                    <div>r: {stats.r.toFixed(3)}</div>
                    <div>r²: {stats.rSquared.toFixed(3)}</div>
                    {stats.regression && (
                        <div>
                            y = {stats.regression.slope.toFixed(2)}x {stats.regression.intercept < 0 ? "-" : "+"} {Math.abs(stats.regression.intercept).toFixed(2)}
                        </div>
                    )}
                </div>
            )}

            {hover && hoveredPoint && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={hasCategory ? hoveredPoint.category : undefined}
                    rows={[
                        { color: colorScale(hoveredPoint.category), label: xName, value: formatNumber(hoveredPoint.x) },
                        { color: colorScale(hoveredPoint.category), label: yName, value: formatNumber(hoveredPoint.y) }
                    ]}
                />
            )}
        </ChartFrame>
    );
};
