import { scaleLinear, type ScaleLinear } from "d3";
import type { CategoryRow } from "../../../lib/series-utility";
import { labelStep, tickFormatter, truncateToWidth } from "../../../lib/scale-utility";
import { type AxisTick, leftMarginFor, measureText, resolveMargin } from "./axis-layout";
import { buildCategoryScale, type CategoryScale, type CategoryScaleOptions } from "./category-scale";
import { chartTheme, type ChartMargin } from "./chart-theme";

/** Angle of rotated category labels, in degrees (matches BottomAxis). */
const ROTATION_DEGREES = 35;
const ROTATION = (ROTATION_DEGREES * Math.PI) / 180;
/** Above this many categories, angled labels are too dense to read; labels are thinned instead. */
const MAX_ROTATED_CATEGORIES = 30;

export interface CategoryAxisLayout {
    ticks: AxisTick[];
    /** Whether the tick labels are drawn at an angle. */
    rotate: boolean;
    /** Vertical space the tick labels need below the axis line. */
    labelHeight: number;
}

/**
 * Lays out the labels of a bottom category axis so they never overlap.
 *
 * 1. If every label fits side by side, they are drawn upright.
 * 2. Otherwise, for a moderate number of categories, labels are drawn at an
 *    angle so each category keeps its label; long ones are shortened.
 * 3. Otherwise (many categories), labels stay upright and every n-th is kept.
 *
 * @param labels One label per category, in axis order.
 * @param positions Pixel position of each category along the axis.
 * @param spacing Distance between neighbouring categories.
 * @param leftRoom Space to the left of the plot (the left margin), which angled labels may extend into.
 */
export function layoutCategoryAxis(labels: string[], positions: number[], spacing: number, leftRoom = 0): CategoryAxisLayout {
    const fontSize = chartTheme.tickFontSize;
    const upright: CategoryAxisLayout = { ticks: [], rotate: false, labelHeight: chartTheme.bottomTickOffset + fontSize * 0.4 };
    if (labels.length === 0) return upright;

    const measure = (text: string) => measureText(text, fontSize);
    const cap = chartTheme.maxCategoryLabelWidth;
    const widths = labels.map(measure);
    const widest = Math.min(cap, Math.max(...widths));
    // Short labels (months, days) may sit close together before they need to be angled or thinned.
    const uprightStep = labelStep(spacing, widest, 4);

    if (uprightStep === 1) {
        upright.ticks = labels.map((label, i) => ({ position: positions[i], label }));
        return upright;
    }

    // Angled labels only need about a line height of horizontal room each.
    const rotatedStep = labelStep(spacing, fontSize / Math.sin(ROTATION), 2);
    if (labels.length <= MAX_ROTATED_CATEGORIES && rotatedStep < uprightStep) {
        const ticks: AxisTick[] = [];
        let longest = 0;
        for (let i = 0; i < labels.length; i += rotatedStep) {
            // An angled label runs down and to the left from its tick; keep it inside the chart.
            const room = Math.max(24, Math.min(cap, (positions[i] + leftRoom - 4) / Math.cos(ROTATION)));
            const label = truncateToWidth(labels[i], room, measure);
            longest = Math.max(longest, measure(label));
            ticks.push({ position: positions[i], label, title: label === labels[i] ? undefined : labels[i] });
        }
        return { ticks, rotate: true, labelHeight: 14 + Math.sin(ROTATION) * longest + fontSize * 0.5 };
    }

    // Upright, thinned: each kept label may use the room up to the next kept one.
    const room = Math.max(24, Math.min(cap, uprightStep * spacing - 8));
    for (let i = 0; i < labels.length; i += uprightStep) {
        const label = truncateToWidth(labels[i], room, measure);
        upright.ticks.push({ position: positions[i], label, title: label === labels[i] ? undefined : labels[i] });
    }
    return upright;
}

export interface CategoryValueLayoutOptions {
    rows: CategoryRow[];
    /** Value-axis domain (see valueDomain). */
    domain: [number, number];
    /** Full width and height of the SVG. */
    chartWidth: number;
    height: number;
    /** The visual's `chartMargin`; any side given is used exactly. */
    chartMargin?: Partial<ChartMargin>;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Category scale type and padding. */
    scale: CategoryScaleOptions;
}

export interface CategoryValueLayout {
    margin: ChartMargin;
    innerWidth: number;
    innerHeight: number;
    xScale: CategoryScale;
    yScale: ScaleLinear<number, number>;
    xTicks: AxisTick[];
    yTicks: AxisTick[];
    /** Pass to BottomAxis. */
    xRotate: boolean;
    xLabelOffset: number;
}

/**
 * Computes the whole layout of a chart with categories along the bottom and
 * values up the side: margins that fit the tick labels on both axes, the two
 * scales, and the ticks to draw.
 *
 * The order matters: value-tick text sets the left margin, which sets the
 * plot width, which decides how the category labels are laid out, which sets
 * the bottom margin and so the plot height.
 */
export function categoryValueLayout(options: CategoryValueLayoutOptions): CategoryValueLayout {
    const { rows, domain, chartWidth, height, chartMargin, xAxisLabel, yAxisLabel, scale } = options;

    const format = tickFormatter(domain, chartTheme.tickCount);
    const tickValues = scaleLinear().domain(domain).ticks(chartTheme.tickCount);
    const tickLabels = tickValues.map(format);

    const autoLeft = leftMarginFor(tickLabels.map(label => ({ position: 0, label })), !!yAxisLabel);
    const base = resolveMargin(chartMargin, autoLeft);
    const innerWidth = Math.max(0, chartWidth - base.left - base.right);

    const xScale = buildCategoryScale(rows, innerWidth, scale);
    const xAxis = layoutCategoryAxis(
        rows.map(row => row.label),
        rows.map((_, index) => xScale.center(index)),
        xScale.step,
        base.left
    );

    const titleRoom = xAxisLabel ? chartTheme.axisLabelFontSize + 10 : 4;
    const bottom = chartMargin?.bottom ?? Math.max(base.bottom, Math.ceil(xAxis.labelHeight + titleRoom));
    const margin: ChartMargin = { ...base, bottom };
    const innerHeight = Math.max(0, height - margin.top - margin.bottom);

    const yScale = scaleLinear().domain(domain).range([innerHeight, 0]);
    const yTicks = tickValues.map((value, index) => ({ position: yScale(value), label: tickLabels[index] }));

    return {
        margin,
        innerWidth,
        innerHeight,
        xScale,
        yScale,
        xTicks: xAxis.ticks,
        yTicks,
        xRotate: xAxis.rotate,
        xLabelOffset: xAxis.rotate ? Math.ceil(xAxis.labelHeight + chartTheme.axisLabelFontSize + 2) : chartTheme.bottomTickOffset + 19
    };
}
