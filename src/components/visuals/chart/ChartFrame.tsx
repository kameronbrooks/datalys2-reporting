import React, { useEffect, useId, useState } from "react";
import type { LayoutElement } from "../../../lib/types";
import { DEFAULT_CARD_PADDING, resolveBorder, resolveShadow } from "../VisualContainer";

/**
 * Tracks the content width of a chart's container so the chart can redraw to
 * fit it.
 * @param ref Ref on the container element.
 * @param initial Width used until the first measurement.
 */
export function useChartWidth(ref: React.RefObject<HTMLElement | null>, initial: number): number {
    const [width, setWidth] = useState(initial);

    useEffect(() => {
        const element = ref.current;
        if (!element || typeof ResizeObserver === 'undefined') return;

        const observer = new ResizeObserver((entries) => {
            const measured = entries[0]?.contentRect.width;
            // A hidden container measures 0; keep the last real width.
            if (measured && measured > 0) setWidth(measured);
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [ref]);

    return width;
}

/**
 * A document-unique id, safe to use in `url(#...)` references. Each chart
 * instance gets its own, so two charts with the same series names never
 * share a gradient or clip path.
 */
export function useSvgId(prefix = 'dl2'): string {
    return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

export interface ChartFrameProps extends Pick<LayoutElement, 'padding' | 'margin' | 'border' | 'shadow' | 'flex'> {
    /** The chart's own class, e.g. "dl2-line-chart". */
    className: string;
    title?: string;
    description?: string;
    /** Ref for width measurement and export; attached to the outer element. */
    containerRef?: React.Ref<HTMLDivElement>;
    onContextMenu?: (event: React.MouseEvent) => void;
    /** Rendered below the plot (the legend). */
    legend?: React.ReactNode;
    /** Rendered last (the export context menu). */
    footer?: React.ReactNode;
    /**
     * When set, shown in place of the plot: the loading, error or
     * no-data message.
     */
    emptyState?: React.ReactNode;
    /** Smallest height of the frame. Default 300px. */
    minHeight?: number | string;
    /** Extra styles merged over the frame defaults. */
    style?: React.CSSProperties;
    children?: React.ReactNode;
}

/**
 * The outer box every chart is drawn in: standard box-model props, title,
 * description, the plot (or an empty state), then the legend.
 *
 * The same root element is rendered in every state, so the width observer
 * and the export menu keep working when data arrives later.
 */
export const ChartFrame: React.FC<ChartFrameProps> = ({
    className,
    title,
    description,
    containerRef,
    onContextMenu,
    legend,
    footer,
    emptyState,
    minHeight = "300px",
    padding,
    margin,
    border,
    shadow,
    flex,
    style,
    children
}) => {
    const isEmpty = emptyState !== undefined && emptyState !== null;

    return (
        <div
            className={`${className} dl2-visual-container`}
            ref={containerRef}
            onContextMenu={isEmpty ? undefined : onContextMenu}
            style={{
                padding: padding ?? DEFAULT_CARD_PADDING,
                margin: margin ?? 0,
                border: resolveBorder(border),
                boxShadow: resolveShadow(shadow),
                minHeight,
                minWidth: 0,
                boxSizing: "border-box",
                display: "flex",
                flexDirection: "column",
                flex: flex ?? 1,
                ...style
            }}
        >
            {title && <h3 className="dl2-chart-title">{title}</h3>}
            {description && <p className="dl2-chart-description">{description}</p>}

            {isEmpty ? emptyState : (
                <div className="dl2-chart-body" style={{ flex: "0 0 auto", width: "100%", minHeight: 0, position: "relative" }}>
                    {children}
                </div>
            )}

            {!isEmpty && legend}
            {footer}
        </div>
    );
};
