import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { arc, scaleLinear } from "d3";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, ColorProperty } from "../../lib/types";
import { resolveColors, getColor, DEFAULT_SERIES_COLOR } from "../../lib/color-utility";
import { isDate } from "../../lib/date-utility";
import { getCell, resolveColumn, toNumber } from "../../lib/series-utility";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";
import { ChartFrame, useChartWidth } from "./chart/ChartFrame";
import { measureText, resolveMargin } from "./chart/axis-layout";
import { ChartTooltip, type ChartTooltipRow } from "./chart/ChartTooltip";
import { chartTheme, type ChartMargin } from "./chart/chart-theme";

export interface GaugeRange {
    from?: number | null;
    to?: number | null;
    color?: string;
    label?: string;
}

/**
 * Props for the Gauge component.
 */
export interface GaugeProps extends ReportVisual, ChartExportProps {
    /** Column name or index to use for the gauge value. Defaults to 0. */
    valueColumn?: string | number;
    /** Row index to read the value from. Defaults to 0. */
    rowIndex?: number;
    /** Minimum value for the gauge scale. Defaults to 0. */
    minValue?: number;
    /** Maximum value for the gauge scale. Defaults to 100. */
    maxValue?: number;
    /** Optional title for the gauge. */
    title?: string;
    /** Optional width for the gauge. */
    width?: number;
    /** Optional height for the gauge. */
    height?: number;
    /** Gauge arc thickness in pixels. */
    thickness?: number;
    /** Start angle in radians. Defaults to -PI/2 (-90°). */
    startAngle?: number;
    /** End angle in radians. Defaults to PI/2 (90°). */
    endAngle?: number;
    /** Color palette used for ranges and value arc. */
    colors?: ColorProperty;
    /** Range bands for the gauge (colored segments). */
    ranges?: GaugeRange[];
    /** Color for the track when ranges are not provided. */
    trackColor?: string;
    /** Color for the value arc when ranges are not provided. */
    valueColor?: string;
    /** Color of the needle. */
    needleColor?: string;
    /** Whether to show the needle. Defaults to true. */
    showNeedle?: boolean;
    /** Whether to show the center value. Defaults to true. */
    showValue?: boolean;
    /** Whether to show a legend for the ranges. Defaults to false. */
    showLegend?: boolean;
    /** Whether to show min/max labels. Defaults to true. */
    showMinMax?: boolean;
    /** Display format for the value. */
    format?: "number" | "currency" | "percent";
    /** Rounding precision for the value. */
    roundingPrecision?: number;
    /** Currency symbol to use when format is 'currency'. Defaults to '$'. */
    currencySymbol?: string;
    /** Optional unit to display under the value. */
    unit?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
}

const defaultMargin: ChartMargin = { top: 20, right: 20, bottom: 20, left: 20 };

/** Radius of the needle hub. */
const HUB_RADIUS = 10;
const VALUE_FONT_SIZE = 22;
/** Font size of the unit and range-label lines under the value. */
const SUB_FONT_SIZE = 16;
/** Distance between the baselines of the centre text lines. */
const SUB_LINE_HEIGHT = 18;
/** The min/max labels are the gauge's scale ticks, so they use the shared tick size. */
const END_LABEL_FONT_SIZE = chartTheme.tickFontSize;
/** Smallest scale of the centre text inside the dial before it moves below it. */
const MIN_INSIDE_SCALE = 0.6;
/** Smallest scale of the centre text below the dial before lines are dropped. */
const MIN_BELOW_SCALE = 0.5;
/**
 * Text is measured at the regular weight; the centre texts are semi-bold or
 * bold. The min/max labels are regular, so for them this is spare clearance.
 */
const BOLD_WIDTH = 1.1;

/**
 * Bounding box of a gauge sweep on the unit circle, in SVG directions
 * (x right, y down), using d3's arc angles (0 = 12 o'clock, clockwise).
 * The centre is always included because the needle hub sits there.
 */
export function arcExtent(startAngle: number, endAngle: number): { xMin: number; xMax: number; yMin: number; yMax: number } {
    const lo = Math.min(startAngle, endAngle);
    const hi = Math.max(startAngle, endAngle);
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi - lo >= Math.PI * 2) {
        return { xMin: -1, xMax: 1, yMin: -1, yMax: 1 };
    }
    const points: Array<[number, number]> = [
        [0, 0],
        [Math.sin(lo), -Math.cos(lo)],
        [Math.sin(hi), -Math.cos(hi)]
    ];
    // The arc reaches its extremes where it crosses 12, 3, 6 or 9 o'clock.
    const quarter = Math.PI / 2;
    for (let k = Math.ceil(lo / quarter); k * quarter <= hi; k++) {
        points.push([Math.sin(k * quarter), -Math.cos(k * quarter)]);
    }
    return {
        xMin: Math.min(...points.map(p => p[0])),
        xMax: Math.max(...points.map(p => p[0])),
        yMin: Math.min(...points.map(p => p[1])),
        yMax: Math.max(...points.map(p => p[1]))
    };
}

/** True when the sweep from `startAngle` to `endAngle` passes through `angle` (d3 arc angles). */
function sweepCovers(startAngle: number, endAngle: number, angle: number): boolean {
    const lo = Math.min(startAngle, endAngle);
    const hi = Math.max(startAngle, endAngle);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return true;
    const turn = Math.PI * 2;
    // The first angle at or after `lo` that points the same way as `angle`.
    return lo + ((((angle - lo) % turn) + turn) % turn) <= hi;
}

/** Top and bottom of line `index` of the centre text, from the top of the block, at scale 1. */
function lineBox(index: number): { top: number; bottom: number } {
    if (index === 0) return { top: 0, bottom: VALUE_FONT_SIZE };
    const baseline = VALUE_FONT_SIZE * 0.8 + SUB_LINE_HEIGHT * index;
    return { top: baseline - SUB_FONT_SIZE * 0.8, bottom: baseline + SUB_FONT_SIZE * 0.25 };
}

/** Height of the centre text block with `count` lines, at scale 1. */
const textBlockHeight = (count: number): number => lineBox(count - 1).bottom;

interface GaugeTextLayout {
    /** Inside the dial above the hub, or under the dial and its end labels. */
    placement: "inside" | "below";
    /** Factor applied to the font sizes and line spacing. */
    scale: number;
    /** Top of the text block, relative to the dial centre. */
    top: number;
    /** How many of the lines (value, unit, range label) are drawn. */
    lineCount: number;
}

interface GaugeLayout {
    radius: number;
    centerX: number;
    centerY: number;
    /** Null when there is no centre text, or no room for it. */
    text: GaugeTextLayout | null;
}

/**
 * Sizes the dial for its sweep and places the centre text block.
 *
 * The text normally sits inside the dial above the needle hub, as wide as
 * the inner arc allows at that height. When the dial is too small for that
 * (a narrow container), the text moves below the dial instead, so it never
 * covers the hub or the bands and never leaves the SVG.
 */
function layoutGauge(options: {
    chartWidth: number;
    height: number;
    margin: ChartMargin;
    extent: ReturnType<typeof arcExtent>;
    startAngle: number;
    endAngle: number;
    thickness: number;
    /** Room kept under the dial for the min/max labels or the hub. */
    labelSpace: number;
    /** Radius of the needle hub; 0 when the needle is hidden. */
    hubRadius: number;
    /** Width of each centre text line at scale 1; empty when the value is hidden. */
    lineWidths: number[];
}): GaugeLayout {
    const { chartWidth, height, margin, extent, startAngle, endAngle, thickness, labelSpace, hubRadius, lineWidths } = options;
    const innerWidth = Math.max(0, chartWidth - margin.left - margin.right);
    const innerHeight = Math.max(0, height - margin.top - margin.bottom);
    const xSpan = Math.max(extent.xMax - extent.xMin, 0.001);
    const ySpan = Math.max(extent.yMax - extent.yMin, 0.001);

    // Largest radius whose sweep fits the plot, keeping `reservedBelow` pixels free under it.
    const fitRadius = (reservedBelow: number) =>
        Math.max(0, Math.min(innerWidth / xSpan, (innerHeight - labelSpace - reservedBelow) / ySpan));
    const dial = (radius: number) => ({
        radius,
        centerX: margin.left + innerWidth / 2 - ((extent.xMin + extent.xMax) / 2) * radius,
        centerY: margin.top - extent.yMin * radius
    });

    const full = dial(fitRadius(0));
    const lineCount = lineWidths.length;
    if (lineCount === 0 || full.radius <= 0) return { ...full, text: null };

    const widest = (count: number) => Math.max(1, ...lineWidths.slice(0, count));
    const maxWidth = Math.max(0, chartWidth - 8);
    const natural = textBlockHeight(lineCount);

    // 1. Inside the dial. `reach` is how far from the centre text may go
    //    before it touches the band.
    const reach = Math.max(0, full.radius - thickness) - 4;
    const bandAbove = sweepCovers(startAngle, endAngle, 0);
    const bandBelow = sweepCovers(startAngle, endAngle, Math.PI);
    const topLimit = Math.max(2 - full.centerY, bandAbove ? -reach : -Infinity);
    const bottomLimit = hubRadius > 0
        ? -(hubRadius + 4)
        : Math.min(height - full.centerY - 2, bandBelow ? reach : Infinity);

    for (let scale = Math.min(1, maxWidth / widest(lineCount)); scale >= MIN_INSIDE_SCALE; scale -= 0.05) {
        // Range of block tops at which every line clears the band and the hub.
        let lowest = topLimit;
        let highest = bottomLimit - natural * scale;
        let fits = true;
        if (bandAbove || bandBelow) {
            for (let i = 0; i < lineCount; i++) {
                const halfWidth = (lineWidths[i] * scale) / 2;
                if (halfWidth >= reach) {
                    fits = false;
                    break;
                }
                // The inner arc is this far above/below the centre at the line's edges.
                const arcY = Math.sqrt(reach * reach - halfWidth * halfWidth);
                const box = lineBox(i);
                if (bandAbove) lowest = Math.max(lowest, -arcY - box.top * scale);
                if (bandBelow) highest = Math.min(highest, arcY - box.bottom * scale);
            }
        }
        if (!fits || lowest > highest) continue;

        // Preferred position: the value's baseline half-way up the dial.
        const preferred = -full.radius * 0.5 - VALUE_FONT_SIZE * 0.8 * scale;
        return { ...full, text: { placement: "inside", scale, top: Math.min(Math.max(preferred, lowest), highest), lineCount } };
    }

    // 2. Below the dial and its end labels. The dial gives up some of its
    //    size for the text, but never more than 30%.
    const below = dial(Math.max(fitRadius(natural + 6), full.radius * 0.7));
    const top = extent.yMax * below.radius + labelSpace + 2;
    const room = height - below.centerY - 2 - top;
    for (let count = lineCount; count >= 1; count--) {
        const scale = Math.min(1, room / textBlockHeight(count), maxWidth / widest(count));
        if (scale >= MIN_BELOW_SCALE) return { ...below, text: { placement: "below", scale, top, lineCount: count } };
    }

    // No room anywhere: the tooltip still carries the value.
    return { ...full, text: null };
}

/**
 * Places the min and max labels under the two ends of the arc, inside the
 * SVG. Labels that share a row are kept clear of each other and shrink when
 * the row is too narrow for both.
 */
function layoutEndLabels(options: {
    minText: string;
    maxText: string;
    startAngle: number;
    endAngle: number;
    radius: number;
    thickness: number;
    centerX: number;
    centerY: number;
    chartWidth: number;
    height: number;
}): { fontSize: number; min: { x: number; y: number }; max: { x: number; y: number } } | null {
    const { minText, maxText, startAngle, endAngle, radius, thickness, centerX, centerY, chartWidth, height } = options;
    const labelRadius = Math.max(0, radius - thickness / 2);
    const start = { x: Math.sin(startAngle) * labelRadius, y: -Math.cos(startAngle) * labelRadius + 10 };
    const end = { x: Math.sin(endAngle) * labelRadius, y: -Math.cos(endAngle) * labelRadius + 10 };

    // Horizontal bounds of the SVG, relative to the dial centre.
    const left = 2 - centerX;
    const right = chartWidth - centerX - 2;
    const gap = 8;
    const naturalMin = measureText(minText, END_LABEL_FONT_SIZE) * BOLD_WIDTH;
    const naturalMax = measureText(maxText, END_LABEL_FONT_SIZE) * BOLD_WIDTH;
    const sameRow = Math.abs(start.y - end.y) < END_LABEL_FONT_SIZE;
    const needed = sameRow ? naturalMin + naturalMax + gap : Math.max(naturalMin, naturalMax);
    const scale = Math.min(1, (right - left) / Math.max(needed, 1));
    const fontSize = END_LABEL_FONT_SIZE * scale;
    if (!(fontSize >= 6)) return null;

    const minWidth = naturalMin * scale;
    const maxWidth = naturalMax * scale;
    const clamp = (x: number, width: number) => Math.min(Math.max(x, left + width / 2), right - width / 2);
    let minX = clamp(start.x, minWidth);
    let maxX = clamp(end.x, maxWidth);

    if (sameRow) {
        // Separate the pair around its midpoint, then slide it back inside.
        const minIsLeft = minX <= maxX;
        let leftX = minIsLeft ? minX : maxX;
        let rightX = minIsLeft ? maxX : minX;
        const leftWidth = minIsLeft ? minWidth : maxWidth;
        const rightWidth = minIsLeft ? maxWidth : minWidth;
        const overlap = leftX + leftWidth / 2 + gap * scale - (rightX - rightWidth / 2);
        if (overlap > 0) {
            leftX -= overlap / 2;
            rightX += overlap / 2;
            const shift = Math.max(0, left - (leftX - leftWidth / 2)) - Math.max(0, rightX + rightWidth / 2 - right);
            leftX += shift;
            rightX += shift;
        }
        minX = minIsLeft ? leftX : rightX;
        maxX = minIsLeft ? rightX : leftX;
    }

    // Labels hang from their y; keep their full height above the bottom edge.
    const lowestY = height - centerY - 2 - fontSize;
    return {
        fontSize,
        min: { x: minX, y: Math.min(start.y, lowestY) },
        max: { x: maxX, y: Math.min(end.y, lowestY) }
    };
}

export const Gauge: React.FC<GaugeProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    valueColumn = 0,
    rowIndex = 0,
    datasetId,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    width = 360,
    height = 240,
    thickness = 24,
    startAngle = -Math.PI * 0.5,
    endAngle = Math.PI * 0.5,
    minValue = 0,
    maxValue = 100,
    colors,
    ranges,
    trackColor = "var(--dl2-border-table)",
    valueColor,
    needleColor = "var(--dl2-text-main)",
    showNeedle = true,
    showValue = true,
    showLegend = false,
    showMinMax = true,
    format = "number",
    roundingPrecision = 1,
    currencySymbol = "$",
    unit,
    chartMargin
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const chartWidth = useChartWidth(containerRef, width);
    const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
    const [hoveredRangeIndex, setHoveredRangeIndex] = useState<number | null>(null);
    const [animatedValue, setAnimatedValue] = useState(minValue);
    const [hasAnimated, setHasAnimated] = useState(false);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'gauge',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const resolvedMargin = useMemo(() => resolveMargin(chartMargin, undefined, defaultMargin), [chartMargin]);
    const resolvedColors = useMemo(() => resolveColors(colors), [colors]);

    // The one cell the gauge shows; null when it is missing or not numeric.
    const value = useMemo(() => {
        if (!dataset || !Array.isArray(dataset.data) || dataset.data.length === 0) return null;

        // Negative indices count from the end.
        const resolvedRowIndex = rowIndex < 0 ? dataset.data.length + rowIndex : rowIndex;
        if (resolvedRowIndex < 0 || resolvedRowIndex >= dataset.data.length) return null;
        const row = dataset.data[resolvedRowIndex];
        if (row === undefined || row === null) return null;

        // List format: the row is the value, and valueColumn is ignored.
        if (typeof row !== "object" || isDate(row)) return toNumber(row);

        const columnIndex = resolveColumn(dataset, valueColumn, 'valueColumn');
        if (columnIndex !== undefined) return toNumber(getCell(dataset, row, columnIndex));
        // A record may carry a key the dataset's `columns` does not list.
        if (typeof valueColumn === "string" && !Array.isArray(row) && Object.prototype.hasOwnProperty.call(row, valueColumn)) {
            return toNumber(row[valueColumn]);
        }
        return null;
    }, [dataset, valueColumn, rowIndex]);

    const formatNumber = (val: number | undefined | null) => {
        if (val === undefined || val === null) return "";
        if (format === "currency") {
            return `${val < 0 ? '-' : ''}${currencySymbol}${Math.abs(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: roundingPrecision })}`;
        }
        if (format === "percent") {
            return `${(val * 100).toFixed(roundingPrecision)}%`;
        }
        const rounded = Number(val.toFixed(roundingPrecision));
        return rounded.toLocaleString();
    };

    const formattedValue = useMemo(() => formatNumber(value), [value, format, roundingPrecision, currencySymbol]);

    // Animate the needle from minValue to actual value on mount
    useEffect(() => {
        if (value === null || hasAnimated) return;

        const duration = 800; // ms
        const startTime = performance.now();
        const startVal = minValue;
        const endVal = value;

        const animate = (currentTime: number) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // Ease-out cubic for smooth deceleration
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = startVal + (endVal - startVal) * eased;
            setAnimatedValue(current);

            if (progress < 1) {
                frame = requestAnimationFrame(animate);
            } else {
                setHasAnimated(true);
            }
        };

        let frame = requestAnimationFrame(animate);
        return () => cancelAnimationFrame(frame);
    }, [value, minValue, hasAnimated]);

    const clampedValue = Math.min(Math.max(value ?? minValue, minValue), maxValue);

    const normalizedRanges = useMemo(() => {
        if (!ranges || ranges.length === 0) return [];
        return ranges
            .map((range, paletteIndex) => {
                // If 'from' is null/undefined, treat it as negative infinity (clamped to minValue later)
                // If 'to' is null/undefined, treat it as positive infinity (clamped to maxValue later)
                const fromVal = range.from ?? -Infinity;
                const toVal = range.to ?? Infinity;

                return {
                    ...range,
                    paletteIndex,
                    originalFrom: range.from,
                    originalTo: range.to,
                    from: Math.max(minValue, fromVal),
                    to: Math.min(maxValue, toVal)
                };
            })
            .filter((range) => range.to > range.from)
            // Sort by 'from' descending primarily, and by 'to' ascending secondarily (tightest fit first for same start)
            .sort((a, b) => {
                if (b.from !== a.from) return b.from - a.from;
                return a.to - b.to;
            });
    }, [ranges, minValue, maxValue]);
    type NormalizedRange = (typeof normalizedRanges)[number];

    const activeRange = useMemo(() => {
        if (!normalizedRanges.length) return undefined;
        return normalizedRanges.find((range) => clampedValue >= range.from && clampedValue <= range.to);
    }, [normalizedRanges, clampedValue]);
    const activeLabel = activeRange?.label;

    // The centre text block: the value, then the unit and the active range's label.
    const textLines = useMemo(() => {
        if (!showValue) return [];
        // Drawn in the text colors: the band under the needle carries the range color.
        const lines = [{ text: formattedValue, size: VALUE_FONT_SIZE, weight: 700, className: "dl2-gauge-value", fill: "var(--dl2-text-main)" }];
        if (unit) lines.push({ text: unit, size: SUB_FONT_SIZE, weight: 500, className: "dl2-gauge-unit", fill: "var(--dl2-text-secondary)" });
        if (activeLabel) lines.push({ text: activeLabel, size: SUB_FONT_SIZE, weight: 600, className: "dl2-gauge-status", fill: "var(--dl2-text-secondary)" });
        return lines.map(line => ({ ...line, width: measureText(line.text, line.size) * BOLD_WIDTH }));
    }, [showValue, formattedValue, unit, activeLabel]);

    const layout = useMemo(() => layoutGauge({
        chartWidth,
        height,
        margin: resolvedMargin,
        extent: arcExtent(startAngle, endAngle),
        startAngle,
        endAngle,
        thickness,
        // Room below the dial for the min/max labels (or just the needle hub).
        labelSpace: showMinMax ? 30 : 12,
        hubRadius: showNeedle ? HUB_RADIUS : 0,
        lineWidths: textLines.map(line => line.width)
    }), [chartWidth, height, resolvedMargin, startAngle, endAngle, thickness, showMinMax, showNeedle, textLines]);

    const { radius, centerX, centerY } = layout;
    const innerRadius = Math.max(0, radius - thickness);

    // D3 arc angles: 0 = 12 o'clock, positive = clockwise.
    const angleScale = useMemo(() => {
        return scaleLinear()
            .domain([minValue, maxValue])
            .range([startAngle, endAngle])
            .clamp(true);
    }, [minValue, maxValue, startAngle, endAngle]);

    const arcGenerator = useMemo(() => {
        return arc<any>()
            .innerRadius(innerRadius)
            .outerRadius(radius);
    }, [innerRadius, radius]);

    const hoverArcGenerator = useMemo(() => {
        return arc<any>()
            .innerRadius(Math.max(0, innerRadius - 2))
            .outerRadius(radius + 4);
    }, [innerRadius, radius]);

    const endLabels = useMemo(() => {
        if (!showMinMax) return null;
        return layoutEndLabels({
            minText: formatNumber(minValue),
            maxText: formatNumber(maxValue),
            startAngle,
            endAngle,
            radius,
            thickness,
            centerX,
            centerY,
            chartWidth,
            height
        });
    }, [showMinMax, minValue, maxValue, format, roundingPrecision, currencySymbol, startAngle, endAngle, radius, thickness, centerX, centerY, chartWidth, height]);

    const hasData = !!dataset && value !== null;
    const displayValue = hasAnimated ? clampedValue : animatedValue;
    const valueAngle = angleScale(displayValue);
    const baseArcPath = arcGenerator({ startAngle, endAngle });
    const valueArcPath = arcGenerator({ startAngle, endAngle: valueAngle });

    /** Fill for a range band: its own color, else the palette entry for its position in the config. */
    const rangeFill = (range: { color?: string; paletteIndex: number }): string =>
        range.color || getColor(resolvedColors, range.paletteIndex, trackColor);

    /** "100+", "< 50" or "50 - 100": how a band's extent is written in the tooltip and the legend. */
    const rangeText = (range: NormalizedRange, dash: string): string => {
        if (range.originalFrom != null && range.originalTo == null) return `${formatNumber(range.originalFrom)}+`;
        if (range.originalFrom == null && range.originalTo != null) return `< ${formatNumber(range.originalTo)}`;
        return `${formatNumber(range.from)} ${dash} ${formatNumber(range.to)}`;
    };

    // To convert a d3 arc angle to SVG x/y: x = sin(angle), y = -cos(angle)
    const needleLength = radius * 0.85;
    const needleTipX = Math.sin(valueAngle) * needleLength;
    const needleTipY = -Math.cos(valueAngle) * needleLength;
    const needleBase = Math.max(10, thickness * 0.5);
    const needleLeft = {
        x: Math.cos(valueAngle) * (needleBase / 2),
        y: Math.sin(valueAngle) * (needleBase / 2)
    };
    const needleRight = {
        x: -Math.cos(valueAngle) * (needleBase / 2),
        y: -Math.sin(valueAngle) * (needleBase / 2)
    };

    // The value arc and the tooltip swatch take the colour of the band the value sits in.
    const activeRangeColor = activeRange
        ? (activeRange.color || (resolvedColors.length ? getColor(resolvedColors, activeRange.paletteIndex) : undefined))
        : undefined;
    const resolvedValueColor = valueColor || activeRangeColor || getColor(resolvedColors, 0, DEFAULT_SERIES_COLOR);
    const percentOfRange = maxValue > minValue ? (clampedValue - minValue) / (maxValue - minValue) : 0;

    // Centre text block, as placed by the layout.
    const text = layout.text;
    const visibleLines = text ? textLines.slice(0, text.lineCount) : [];
    const textWidth = text ? Math.max(0, ...visibleLines.map(line => line.width)) * text.scale : 0;
    const textHeight = text ? textBlockHeight(text.lineCount) * text.scale : 0;

    // A needle pointing roughly between 10 and 2 o'clock runs behind text
    // placed inside the dial; a backdrop keeps the text readable.
    const needleInTextZone = valueAngle > -Math.PI / 3 && valueAngle < Math.PI / 3;
    const showTextBackdrop = !!text && text.placement === "inside" && showNeedle && needleInTextZone;

    const tooltipRows: ChartTooltipRow[] = [{ label: "Position", value: `${(percentOfRange * 100).toFixed(1)}%` }];
    if (activeRange) {
        tooltipRows.push({
            color: activeRangeColor || resolvedValueColor,
            label: activeRange.label || "Current Range",
            value: rangeText(activeRange, "–")
        });
    }

    // Title and description, left-aligned like every other visual, in every state.
    const header = (
        <>
            {title && <h3 className="dl2-chart-title">{title}</h3>}
            {description && <p className="dl2-chart-description">{description}</p>}
        </>
    );

    const legend = showLegend && normalizedRanges.length > 0 ? (
        // Same keys as the shared legend (dl2-visual-legend-*): size, gaps, swatch
        // and text colors come from the stylesheet. Centred, like the dial.
        <div
            className="dl2-gauge-legend dl2-visual-legend"
            style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "center",
                paddingTop: "12px",
                marginTop: "auto",
                width: "100%"
            }}
        >
            {[...normalizedRanges].reverse().map((range, i) => {
                const isActive = activeRange === range;

                return (
                    <div
                        key={`${range.from}-${range.to}-${i}`}
                        className={`dl2-visual-legend-item dl2-gauge-legend-item${isActive ? " dl2-gauge-legend-item--active" : ""}`}
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            // The band the value sits in is the emphasised key.
                            fontWeight: isActive ? 600 : undefined,
                            color: isActive ? "var(--dl2-text-main)" : undefined
                        }}
                    >
                        <span
                            className="dl2-visual-legend-swatch"
                            style={{ background: rangeFill(range), display: "inline-block" }}
                        />
                        <span className="dl2-visual-legend-label">
                            {range.label ? `${range.label} ` : ""}
                            <span className="dl2-visual-legend-value" style={{ fontWeight: 400 }}>({rangeText(range, "-")})</span>
                        </span>
                    </div>
                );
            })}
        </div>
    ) : null;

    return (
        <ChartFrame
            className="dl2-gauge"
            containerRef={containerRef}
            onContextMenu={onContextMenu}
            padding={padding}
            margin={margin}
            border={border}
            shadow={shadow}
            flex={flex}
            minHeight="200px"
            style={hasData ? undefined : { justifyContent: "center" }}
            emptyState={hasData ? undefined : (
                <>
                    {header}
                    {datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available.</div>}
                </>
            )}
            legend={legend}
            footer={exportMenu}
        >
            {header}

            <svg
                className="dl2-chart-svg"
                width="100%"
                height={height}
                viewBox={`0 0 ${chartWidth} ${height}`}
                role="img"
                aria-label={title ?? "Gauge"}
                style={{ display: "block", maxWidth: "100%" }}
                onMouseMove={(event) => setHover({ x: event.clientX, y: event.clientY })}
                onMouseLeave={() => setHover(null)}
            >
                <g transform={`translate(${centerX}, ${centerY})`}>
                    {/* Base track */}
                    {!normalizedRanges.length && baseArcPath && (
                        <path d={baseArcPath} fill={trackColor} opacity={0.25} />
                    )}

                    {/* Range bands */}
                    {normalizedRanges.map((range, index) => {
                        const isRangeHovered = hoveredRangeIndex === index;
                        const generator = isRangeHovered ? hoverArcGenerator : arcGenerator;
                        const rangePath = generator({
                            startAngle: angleScale(range.from),
                            endAngle: angleScale(range.to)
                        });

                        if (!rangePath) return null;

                        return (
                            <path
                                key={`${range.from}-${range.to}-${index}`}
                                d={rangePath}
                                fill={rangeFill(range)}
                                opacity={isRangeHovered ? 1 : 0.85}
                                style={{
                                    cursor: "pointer",
                                    transition: "all 0.15s ease-out",
                                    filter: isRangeHovered ? "brightness(1.1)" : "none"
                                }}
                                onMouseEnter={() => setHoveredRangeIndex(index)}
                                onMouseLeave={() => setHoveredRangeIndex(null)}
                            />
                        );
                    })}

                    {/* Value arc - only shown when no ranges are defined */}
                    {!normalizedRanges.length && valueArcPath && (
                        <path
                            d={valueArcPath}
                            fill={resolvedValueColor}
                            opacity={hover ? 0.9 : 1}
                            style={{ transition: "opacity 0.2s" }}
                        />
                    )}

                    {/* Needle */}
                    {showNeedle && (
                        <g>
                            <polygon
                                points={`${needleLeft.x},${needleLeft.y} ${needleRight.x},${needleRight.y} ${needleTipX},${needleTipY}`}
                                fill={needleColor}
                            />
                            <circle cx={0} cy={0} r={HUB_RADIUS} fill={needleColor} />
                            <circle cx={0} cy={0} r={HUB_RADIUS / 2} fill={chartTheme.surfaceColor} />
                        </g>
                    )}

                    {/* Centre text: value, unit and the active range's label */}
                    {text && showTextBackdrop && (
                        <rect
                            x={-textWidth / 2 - 8}
                            y={text.top - 4}
                            width={textWidth + 16}
                            height={textHeight + 8}
                            rx={6}
                            ry={6}
                            fill={chartTheme.surfaceColor}
                            opacity={0.85}
                        />
                    )}
                    {text && visibleLines.map((line, index) => (
                        <text
                            key={line.className}
                            x={0}
                            y={text.top + (VALUE_FONT_SIZE * 0.8 + SUB_LINE_HEIGHT * index) * text.scale}
                            textAnchor="middle"
                            fontSize={line.size * text.scale}
                            fontWeight={line.weight}
                            // A configured `valueColor` is documented to color the centre text, so it still does.
                            fill={valueColor || line.fill}
                            className={line.className}
                        >
                            {line.text}
                        </text>
                    ))}

                    {/* Min/Max labels */}
                    {endLabels && (
                        <>
                            <text
                                x={endLabels.min.x}
                                y={endLabels.min.y}
                                textAnchor="middle"
                                dominantBaseline="hanging"
                                fontSize={endLabels.fontSize}
                                fill={chartTheme.tickTextColor}
                                className="dl2-gauge-minmax dl2-axis-tick-text"
                            >
                                {formatNumber(minValue)}
                            </text>
                            <text
                                x={endLabels.max.x}
                                y={endLabels.max.y}
                                textAnchor="middle"
                                dominantBaseline="hanging"
                                fontSize={endLabels.fontSize}
                                fill={chartTheme.tickTextColor}
                                className="dl2-gauge-minmax dl2-axis-tick-text"
                            >
                                {formatNumber(maxValue)}
                            </text>
                        </>
                    )}
                </g>
            </svg>

            {hover && (
                <ChartTooltip
                    x={hover.x}
                    y={hover.y}
                    title={`Value: ${formattedValue}`}
                    rows={tooltipRows}
                    footnote={`Scale: ${formatNumber(minValue)} – ${formatNumber(maxValue)}`}
                />
            )}
        </ChartFrame>
    );
};
