import { chartTheme, ChartMargin } from "./chart-theme";

/** One tick on an axis: where it sits and what it says. */
export interface AxisTick {
    position: number;
    label: string;
    /** Full text, set when `label` was shortened; shown as a native tooltip. */
    title?: string;
}

let measureContext: CanvasRenderingContext2D | null | undefined;
let measureFamily = 'sans-serif';

/**
 * Width in pixels of a piece of text at the given font size, measured with a
 * canvas in the page's own font. Falls back to an estimate where no canvas is
 * available.
 */
export function measureText(text: string, fontSize: number = chartTheme.tickFontSize): number {
    if (measureContext === undefined) {
        try {
            measureContext = document.createElement('canvas').getContext('2d');
            const root = document.querySelector('.dl2-report-root') || document.body;
            measureFamily = getComputedStyle(root).fontFamily || measureFamily;
        } catch (e) {
            measureContext = null;
        }
    }
    if (!measureContext) return text.length * fontSize * 0.58;
    measureContext.font = `${fontSize}px ${measureFamily}`;
    return measureContext.measureText(text).width;
}

/** Ticks for a value axis from a d3 linear scale. */
export function valueTicks(
    scale: { ticks: (count?: number) => number[]; (value: number): number },
    format: (value: number) => string,
    count: number = chartTheme.tickCount
): AxisTick[] {
    return scale.ticks(count).map(value => ({ position: scale(value), label: format(value) }));
}

/**
 * Left margin wide enough for the value-axis tick labels (and the axis title
 * when there is one), so long numbers are not cut off at the edge.
 */
export function leftMarginFor(ticks: AxisTick[], hasAxisLabel: boolean, minimum: number = chartTheme.margin.left): number {
    const widest = ticks.reduce((max, tick) => Math.max(max, measureText(tick.label)), 0);
    const needed = Math.ceil(widest) + chartTheme.tickLength + 12 + (hasAxisLabel ? chartTheme.axisLabelFontSize + 10 : 0);
    return Math.max(minimum, needed);
}

/**
 * Resolves the plot margins: any side given in `chartMargin` is used as is;
 * the left side otherwise grows to fit the value-axis labels.
 */
export function resolveMargin(
    chartMargin: Partial<ChartMargin> | undefined,
    autoLeft?: number,
    defaults: ChartMargin = chartTheme.margin
): ChartMargin {
    return {
        top: chartMargin?.top ?? defaults.top,
        right: chartMargin?.right ?? defaults.right,
        bottom: chartMargin?.bottom ?? defaults.bottom,
        left: chartMargin?.left ?? Math.max(defaults.left, autoLeft ?? 0)
    };
}
