import React, { useContext, useMemo, useRef, useState } from "react";
import { AppContext } from "../context/AppContext";
import { arc, pie, scaleOrdinal } from "d3";
import type { PieArcDatum } from "d3";
import type { ReportVisual, ColorProperty } from "../../lib/types";
import { VisualLegend, VisualLegendItem } from "./VisualLegend";
import { seriesColors } from "../../lib/color-utility";
import { categoryLabeller, getCell, resolveColumn, toNumber } from "../../lib/series-utility";
import { truncateToWidth } from "../../lib/scale-utility";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { measureText, resolveMargin } from "./chart/axis-layout";
import { ChartTooltip } from "./chart/ChartTooltip";
import { chartTheme, type ChartMargin } from "./chart/chart-theme";

export interface PieChartDatum {
    id?: string;
    label: string;
    value: number;
    color?: string;
}

/**
 * Props for the PieChart component.
 * @interface PieChartProps
 * @extends ReportVisual
 * @property {string|number} [categoryColumn] - The column index or name for categories.
 * @property {string|number} [valueColumn] - The column index or name for values.
 * @property {string} [title] - The title of the pie chart.
 * @property {number} [width] - The width of the pie chart in pixels.
 * @property {number} [height] - The height of the pie chart in pixels.
 * @property {number} [innerRadius] - The inner radius of the pie chart (for donut charts).
 * @property {number} [cornerRadius] - The corner radius for pie slices.
 * @property {number} [padAngle] - The padding angle between pie slices.
 * @property {Partial<Record<"top" | "right" | "bottom" | "left", number>>} [chartMargin] - The margin around the chart area.
 * @property {string[]} [colors] - An array of colors to use for the pie slices.
 */
export interface PieChartProps extends ReportVisual, ChartExportProps {
    categoryColumn?: string | number;
    valueColumn?: string | number;
    title?: string;
    width?: number;
    height?: number;
    innerRadius?: number;
    cornerRadius?: number;

    padAngle?: number;
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    colors?: ColorProperty;
    showLegend?: boolean;
    legendTitle?: string;

}

const defaultMargin: ChartMargin = { top: 50, right: 50, bottom: 50, left: 50 };

const LABEL_FONT_SIZE = 12;
/** Smallest distance between the centres of two labels on the same side. */
const LABEL_SPACING = LABEL_FONT_SIZE + 2;
/** A label with less room than this is left to the legend and tooltip. */
const MIN_LABEL_ROOM = 24;
/** Slices smaller than this share of the total are not labelled. */
const MIN_LABEL_SHARE = 0.02;

/** Width of a slice label: measured at the label size, widened for the bold weight. */
const measureLabel = (text: string) => measureText(text, LABEL_FONT_SIZE) * 1.1;

/**
 * Labels a category cell. Dates print as YYYY-MM-DD (the documented
 * behaviour), whatever their time of day.
 */
const categoryLabel = categoryLabeller([]);

/** Where one slice's outside label and leader line are drawn, relative to the pie centre. */
interface SliceLabel {
    text: string;
    /** Full label, set when `text` was shortened. */
    full?: string;
    x: number;
    y: number;
    anchor: "start" | "end";
    /** Leader line: slice, elbow, label. */
    points: string;
}

export const PieChart: React.FC<PieChartProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    categoryColumn = 0,
    valueColumn = 1,
    datasetId,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    width = 320,
    height = 320,
    innerRadius = 40,
    cornerRadius = 0,
    padAngle = 0.00,
    chartMargin,
    colors,
    showLegend = true,
    legendTitle
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ index: number; x: number; y: number } | null>(null);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'pie',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    // One slice per row with a positive value. `categories` lists every
    // row's label so a category keeps its color whatever its value.
    const { slices, categories, valueName } = useMemo(() => {
        const empty = { slices: [] as PieChartDatum[], categories: [] as string[], valueName: "" };
        if (!dataset || !Array.isArray(dataset.data)) return empty;

        const valIdx = resolveColumn(dataset, valueColumn, 'valueColumn');
        if (valIdx === undefined) return empty;
        const catIdx = resolveColumn(dataset, categoryColumn, 'categoryColumn');

        const slices: PieChartDatum[] = [];
        const categories: string[] = [];
        dataset.data.forEach((row, rowIndex) => {
            const label = catIdx !== undefined ? categoryLabel(getCell(dataset, row, catIdx)) : `Row ${rowIndex + 1}`;
            categories.push(label);
            // Missing, non-numeric, zero and negative values have no slice.
            const value = toNumber(getCell(dataset, row, valIdx));
            if (value !== null && value > 0) slices.push({ label, value });
        });

        return { slices, categories, valueName: dataset.columns?.[valIdx] ?? "Value" };
    }, [dataset, categoryColumn, valueColumn]);

    const resolvedMargin = useMemo(() => resolveMargin(chartMargin, undefined, defaultMargin), [chartMargin]);

    // Generate D3 pie layout data
    const pieData = useMemo(
        () => pie<PieChartDatum>()
            .sort(null) // Maintain original data order
            .value(datum => datum.value)(slices),
        [slices]
    );

    // Calculate total for percentage calculations
    const totalValue = useMemo(() => slices.reduce((total, datum) => total + datum.value, 0), [slices]);

    // Calculate dimensions for the drawing area
    const innerWidth = Math.max(0, chartWidth - resolvedMargin.left - resolvedMargin.right);
    const innerHeight = Math.max(0, height - resolvedMargin.top - resolvedMargin.bottom);
    const centerX = resolvedMargin.left + innerWidth / 2;
    const centerY = resolvedMargin.top + innerHeight / 2;

    // Determine radius based on available space
    const radius = Math.max(0, Math.min(innerWidth, innerHeight) / 2 * 0.75);
    const actualInnerRadius = Math.min(Math.max(0, innerRadius), radius);

    // D3 Arc generator for standard slices
    const mainArc = useMemo(
        () => arc<PieArcDatum<PieChartDatum>>()
            .innerRadius(actualInnerRadius)
            .outerRadius(radius)
            .padAngle(padAngle)
            .cornerRadius(cornerRadius),
        [actualInnerRadius, radius, padAngle, cornerRadius]
    );

    // D3 Arc generator for hovered slices (slightly larger)
    const hoverArc = useMemo(
        () => arc<PieArcDatum<PieChartDatum>>()
            .innerRadius(actualInnerRadius)
            .outerRadius(radius * 1.05)
            .padAngle(padAngle)
            .cornerRadius(cornerRadius),
        [actualInnerRadius, radius, padAngle, cornerRadius]
    );

    const resolvedColors = useMemo(() => seriesColors(colors), [colors]);

    // Map categories to colors
    const colorScale = useMemo(() => scaleOrdinal<string, string>()
        .domain(categories)
        .range(resolvedColors), [resolvedColors, categories]);

    const fillOf = (datum: PieArcDatum<PieChartDatum>) => datum.data.color ?? colorScale(datum.data.label);
    const keyOf = (datum: PieArcDatum<PieChartDatum>, index: number) => datum.data.id ?? `${datum.data.label}-${index}`;
    const shareOf = (datum: PieArcDatum<PieChartDatum>) => (totalValue > 0 ? datum.value / totalValue : 0);

    // Prepare items for the legend component
    const legendItems: VisualLegendItem[] = useMemo(
        () => pieData.map((datum, index) => ({
            key: datum.data.id ?? `${datum.data.label}-${index}`,
            label: datum.data.label,
            value: datum.value,
            percentage: totalValue > 0 ? (datum.value / totalValue) * 100 : 0,
            fill: datum.data.color ?? colorScale(datum.data.label)
        })),
        [pieData, colorScale, totalValue]
    );

    // Outside labels, by slice index. Each side of the pie is laid out on its
    // own: labels are shortened to the room left on that side, nudged apart
    // where they would overlap, and dropped when they still cannot fit.
    const sliceLabels = useMemo(() => {
        const labels = new Map<number, SliceLabel>();
        if (radius <= 0 || totalValue <= 0) return labels;

        const elbowRadius = radius * 1.1;
        const lineEnd = radius * 1.2;
        const textStart = lineEnd + 5;
        // Range of label centres that keeps the text inside the SVG.
        const yMin = -centerY + LABEL_FONT_SIZE / 2 + 2;
        const yMax = height - centerY - LABEL_FONT_SIZE / 2 - 2;
        if (yMax < yMin) return labels;
        const capacity = Math.floor((yMax - yMin) / LABEL_SPACING) + 1;

        for (const side of [1, -1] as const) {
            const room = (side === 1 ? chartWidth - centerX : centerX) - textStart - 2;
            if (room < MIN_LABEL_ROOM) continue;

            let entries = pieData
                .map((datum, index) => {
                    const midAngle = (datum.startAngle + datum.endAngle) / 2;
                    return {
                        datum,
                        index,
                        isRight: midAngle < Math.PI,
                        elbowX: Math.sin(midAngle) * elbowRadius,
                        y: -Math.cos(midAngle) * elbowRadius
                    };
                })
                .filter(entry => (entry.isRight ? 1 : -1) === side && entry.datum.value / totalValue >= MIN_LABEL_SHARE);

            // More labels than rows on this side: the smallest slices go unlabelled.
            if (entries.length > capacity) {
                entries = [...entries].sort((a, b) => b.datum.value - a.datum.value).slice(0, capacity);
            }
            entries.sort((a, b) => a.y - b.y);

            // Push overlapping labels down, then pull back up anything pushed past the bottom.
            const ys = entries.map(entry => entry.y);
            for (let i = 0; i < ys.length; i++) {
                ys[i] = Math.max(ys[i], yMin, i > 0 ? ys[i - 1] + LABEL_SPACING : -Infinity);
            }
            for (let i = ys.length - 1; i >= 0; i--) {
                ys[i] = Math.min(ys[i], yMax, i < ys.length - 1 ? ys[i + 1] - LABEL_SPACING : Infinity);
            }

            entries.forEach((entry, i) => {
                const full = entry.datum.data.label;
                const text = truncateToWidth(full, room, measureLabel);
                const [sliceX, sliceY] = mainArc.centroid(entry.datum);
                labels.set(entry.index, {
                    text,
                    full: text === full ? undefined : full,
                    x: side * textStart,
                    y: ys[i],
                    anchor: side === 1 ? "start" : "end",
                    points: `${sliceX},${sliceY} ${entry.elbowX},${entry.y} ${side * lineEnd},${ys[i]}`
                });
            });
        }
        return labels;
    }, [pieData, totalValue, radius, mainArc, centerX, centerY, chartWidth, height]);

    const hovered = hover ? pieData[hover.index] : undefined;

    return (
        <ChartFrame
            className="dl2-pie-chart"
            title={title}
            description={description}
            containerRef={containerRef}
            onContextMenu={onContextMenu}
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            emptyState={slices.length > 0 ? undefined : (datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available.</div>)}
            legend={showLegend && legendItems.length > 0 ? <VisualLegend title={legendTitle} items={legendItems} showValues /> : null}
            footer={exportMenu}
        >
            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Pie chart"}
                style={{ display: "block", maxWidth: "100%" }}
            >
                {/* Center the pie chart in the SVG container */}
                <g transform={`translate(${centerX}, ${centerY})`}>
                    {pieData.map((datum, index) => {
                        const isHovered = hover?.index === index;
                        const path = isHovered ? hoverArc(datum) : mainArc(datum);
                        if (!path) return null;

                        const fill = fillOf(datum);
                        const label = sliceLabels.get(index);

                        return (
                            <g
                                key={keyOf(datum, index)}
                                className="dl2-pie-slice"
                                onMouseEnter={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                onMouseMove={(event) => setHover({ index, x: event.clientX, y: event.clientY })}
                                onMouseLeave={() => setHover(null)}
                                style={{ cursor: "pointer", opacity: hover !== null && !isHovered ? 0.6 : 1, transition: "opacity 0.2s" }}
                            >
                                <path
                                    d={path}
                                    fill={fill}
                                    stroke={chartTheme.surfaceColor}
                                    strokeWidth={2}
                                    strokeLinejoin="round"
                                    style={{ transition: "d 0.2s ease-in-out" }}
                                />
                                {label && (
                                    <>
                                        {/* Leader line from slice to label */}
                                        <polyline className="dl2-pie-chart-leader" points={label.points} fill="none" stroke={chartTheme.axisColor} strokeWidth={1} />
                                        <text
                                            x={label.x}
                                            y={label.y}
                                            textAnchor={label.anchor}
                                            dominantBaseline="middle"
                                            className="dl2-pie-chart-label"
                                            fill="var(--dl2-text-secondary)"
                                            style={{ fontSize: `${LABEL_FONT_SIZE}px` }}
                                        >
                                            {label.full && <title>{label.full}</title>}
                                            {label.text}
                                        </text>
                                    </>
                                )}
                            </g>
                        );
                    })}
                </g>
            </svg>

            {hover && hovered && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={hovered.data.label}
                    rows={[{
                        color: fillOf(hovered),
                        label: valueName,
                        value: `${hovered.value.toLocaleString()} (${(shareOf(hovered) * 100).toFixed(1)}%)`
                    }]}
                />
            )}
        </ChartFrame>
    );
};
