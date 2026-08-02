import React, { useState } from "react";
import { ContextMenu, ContextMenuItem } from "../ContextMenu";
import { exportPNG, exportSVG } from "../../lib/image-export-utility";

/**
 * Export/context-menu props shared by every SVG chart. Names and defaults
 * mirror the table's export props.
 */
export interface ChartExportProps {
    /** Offer PNG/SVG export in the right-click menu. Default true. */
    enableExport?: boolean;
    /** Base filename for exports. Default: title, else datasetId, else the chart type. */
    exportFileName?: string;
    /** Enable the right-click context menu. Default true. */
    contextMenu?: boolean;
}

export interface UseChartExportOptions extends ChartExportProps {
    /** Ref on the chart's container div (the <svg> is found inside it). */
    containerRef: React.RefObject<HTMLDivElement | null>;
    /** Resolved base filename (no extension). */
    filename: string;
}

export interface ChartExportBindings {
    /** Spread onto the chart's container div. */
    onContextMenu: (event: React.MouseEvent) => void;
    /** Render inside the container; null when the menu is closed or disabled. */
    exportMenu: React.ReactNode;
}

/**
 * Adds "Export PNG" / "Export SVG" to a chart via a right-click menu.
 *
 * The chart's own <svg> is exported — the HTML title, description, and legend
 * that sit outside it are not part of the image.
 */
export function useChartExport({
    containerRef,
    filename,
    enableExport = true,
    contextMenu = true
}: UseChartExportOptions): ChartExportBindings {
    const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);

    const findSvg = (): SVGSVGElement | null =>
        containerRef.current?.querySelector<SVGSVGElement>('svg.dl2-chart-svg') ?? null;

    const onContextMenu = (event: React.MouseEvent) => {
        if (!contextMenu || !enableExport) return;
        // Nothing to export while the chart is showing an empty/loading state.
        if (!findSvg()) return;
        event.preventDefault();
        setMenuPosition({ x: event.clientX, y: event.clientY });
    };

    const runExport = (kind: 'png' | 'svg') => {
        const svg = findSvg();
        if (!svg) return;
        try {
            if (kind === 'svg') {
                exportSVG(svg, filename);
            } else {
                exportPNG(svg, filename).catch(error => {
                    console.warn(`[datalys2] PNG export failed: ${error instanceof Error ? error.message : error}`);
                });
            }
        } catch (error) {
            console.warn(`[datalys2] ${kind.toUpperCase()} export failed: ${error instanceof Error ? error.message : error}`);
        }
    };

    const items: ContextMenuItem[] = [
        { label: 'Export PNG', onClick: () => runExport('png') },
        { label: 'Export SVG', onClick: () => runExport('svg') }
    ];

    const exportMenu = menuPosition
        ? <ContextMenu items={items} position={menuPosition} onClose={() => setMenuPosition(null)} />
        : null;

    return { onContextMenu, exportMenu };
}
