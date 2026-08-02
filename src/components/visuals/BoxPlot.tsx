import React, { useMemo, useRef, useState, useEffect, useContext } from "react";
import { AppContext } from "../context/AppContext";
import { scaleLinear, scaleBand, min, max, quantile, ascending } from "d3";
import type { ReportVisual, Dataset, ColorProperty } from "../../lib/types";
import { findColumnIndex } from "../../lib/dataset-utility";
import { resolveColors, getColor } from "../../lib/color-utility";
import { isDate, printDate } from "../../lib/date-utility";
import { FloatingTooltip } from "./Tooltip";
import { datasetLoadState } from "./dataset-load-state";
import { useChartExport, ChartExportProps } from "./useChartExport";

/**
 * Props for the BoxPlot component.
 * Supports two modes:
 * 1. Pre-calculated: Provide min, q1, median, q3, max columns.
 * 2. Raw Data: Provide a dataColumn and it will calculate the statistics.
 */
export interface BoxPlotProps extends ReportVisual, ChartExportProps {
    // Mode 1: Pre-calculated columns
    minColumn?: string | number;
    q1Column?: string | number;
    medianColumn?: string | number;
    q3Column?: string | number;
    maxColumn?: string | number;
    meanColumn?: string | number;
    
    // Mode 2: Raw Data column for calculation
    dataColumn?: string | number;
    
    // Common properties
    /** Column to group data by. */
    categoryColumn?: string | number;
    
    /** Orientation of the box plot. Defaults to 'vertical'. */
    direction?: 'horizontal' | 'vertical';
    /** Whether to show outliers as individual points. Defaults to true. */
    showOutliers?: boolean;
    
    title?: string;
    width?: number;
    height?: number;
    xAxisLabel?: string;
    yAxisLabel?: string;
    /** Custom margins for the chart area. */
    chartMargin?: Partial<Record<"top" | "right" | "bottom" | "left", number>>;
    /** Color or color palette for the boxes. */
    color?: ColorProperty;
}

const defaultMargin = { top: 20, right: 20, bottom: 50, left: 50 };

/** Internal representation of box plot statistics for a category. */
interface BoxPlotData {
    category: string;
    min: number;
    q1: number;
    median: number;
    q3: number;
    max: number;
    mean?: number;
    outliers: number[];
}

/**
 * BoxPlot Component
 * Visualizes the distribution of data through quartiles.
 */
export const BoxPlot: React.FC<BoxPlotProps> = ({
    enableExport = true,
    exportFileName,
    contextMenu = true,
    datasetId,
    minColumn,
    q1Column,
    medianColumn,
    q3Column,
    maxColumn,
    meanColumn,
    dataColumn,
    categoryColumn,
    direction = 'vertical',
    showOutliers = true,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    width = 600,
    height = 400,
    xAxisLabel,
    yAxisLabel,
    chartMargin,
    color = "#69b3a2"
}) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const [chartWidth, setChartWidth] = useState(width);
    const [hoveredItem, setHoveredItem] = useState<BoxPlotData | null>(null);
    const [tooltipPos, setTooltipPos] = useState<{ x: number, y: number } | null>(null);

    // Handle responsive resizing
    useEffect(() => {
        if (!containerRef.current) return;

        const resizeObserver = new ResizeObserver((entries) => {
            if (!entries || entries.length === 0) return;
            const { width } = entries[0].contentRect;
            setChartWidth(width);
        });

        resizeObserver.observe(containerRef.current);

        return () => resizeObserver.disconnect();
    }, []);

    const ctx = useContext(AppContext) || { datasets: {} };
    const { onContextMenu: onChartContextMenu, exportMenu } = useChartExport({
        containerRef,
        filename: exportFileName || title || datasetId || 'boxplot',
        enableExport,
        contextMenu
    });
    const dataset = ctx.datasets[datasetId];

    const resolvedMargin = useMemo(() => ({
        top: chartMargin?.top ?? defaultMargin.top,
        right: chartMargin?.right ?? defaultMargin.right,
        bottom: chartMargin?.bottom ?? defaultMargin.bottom,
        left: chartMargin?.left ?? defaultMargin.left
    }), [chartMargin]);

    const resolvedColors = useMemo(() => resolveColors(color), [color]);

    // Process dataset into BoxPlotData format
    const processedData: BoxPlotData[] = useMemo(() => {
        if (!dataset) return [];

        // Mode 2: Raw Data Calculation
        if (dataColumn !== undefined) {
            const dataColIdx = findColumnIndex(dataColumn, dataset);
            if (dataColIdx === undefined) return [];

            const catColIdx = categoryColumn !== undefined ? findColumnIndex(categoryColumn, dataset) : undefined;
            const dataColName = dataset.columns[dataColIdx];
            const catColName = catColIdx !== undefined ? dataset.columns[catColIdx] : undefined;

            // Group raw values by category
            const groups = new Map<string, number[]>();

            dataset.data.forEach(row => {
                const val = (dataset.format === 'records' || (!Array.isArray(row) && typeof row === 'object')) ? row[dataColName] : row[dataColIdx];
                const numVal = typeof val === 'number' ? val : parseFloat(val);
                
                if (isNaN(numVal)) return;

                let cat: any = "All";
                if (catColIdx !== undefined) {
                    const rawCat = (dataset.format === 'records' || (!Array.isArray(row) && typeof row === 'object')) ? row[catColName!] : row[catColIdx];
                    cat = isDate(rawCat) ? printDate(rawCat, undefined, true) : String(rawCat);
                }

                if (!groups.has(cat)) groups.set(cat, []);
                groups.get(cat)!.push(numVal);
            });

            // Calculate statistics for each group
            const results: BoxPlotData[] = [];
            groups.forEach((values, category) => {
                values.sort(ascending);
                const minVal = min(values) || 0;
                const maxVal = max(values) || 0;
                const q1 = quantile(values, 0.25) || 0;
                const median = quantile(values, 0.5) || 0;
                const q3 = quantile(values, 0.75) || 0;
                const meanVal = values.reduce((a, b) => a + b, 0) / values.length;

                let whiskerMin = minVal;
                let whiskerMax = maxVal;
                let outliers: number[] = [];

                // Outlier detection using IQR method
                if (showOutliers) {
                    const iqr = q3 - q1;
                    const lowerFence = q1 - 1.5 * iqr;
                    const upperFence = q3 + 1.5 * iqr;

                    whiskerMin = min(values.filter(d => d >= lowerFence)) || minVal;
                    whiskerMax = max(values.filter(d => d <= upperFence)) || maxVal;
                    outliers = values.filter(d => d < lowerFence || d > upperFence);
                }

                results.push({
                    category,
                    min: whiskerMin,
                    q1,
                    median,
                    q3,
                    max: whiskerMax,
                    mean: meanVal,
                    outliers
                });
            });
            return results;
        } 
        // Mode 1: Pre-calculated statistics from columns
        else if (minColumn !== undefined && q1Column !== undefined && medianColumn !== undefined && q3Column !== undefined && maxColumn !== undefined) {
            const minIdx = findColumnIndex(minColumn, dataset);
            const q1Idx = findColumnIndex(q1Column, dataset);
            const medianIdx = findColumnIndex(medianColumn, dataset);
            const q3Idx = findColumnIndex(q3Column, dataset);
            const maxIdx = findColumnIndex(maxColumn, dataset);
            const meanIdx = meanColumn !== undefined ? findColumnIndex(meanColumn, dataset) : undefined;
            const catIdx = categoryColumn !== undefined ? findColumnIndex(categoryColumn, dataset) : undefined;

            if (minIdx === undefined || q1Idx === undefined || medianIdx === undefined || q3Idx === undefined || maxIdx === undefined) return [];

            return dataset.data.map((row, i) => {
                const getValue = (idx: number) => {
                    const val = (dataset.format === 'records' || (!Array.isArray(row) && typeof row === 'object')) ? row[dataset.columns[idx]] : row[idx];
                    return typeof val === 'number' ? val : parseFloat(val);
                };

                const catRaw = catIdx !== undefined 
                    ? ((dataset.format === 'records' || (!Array.isArray(row) && typeof row === 'object')) ? row[dataset.columns[catIdx]] : row[catIdx])
                    : `Row ${i + 1}`;
                
                const category = isDate(catRaw) ? printDate(catRaw, undefined, true) : String(catRaw);

                return {
                    category,
                    min: getValue(minIdx),
                    q1: getValue(q1Idx),
                    median: getValue(medianIdx),
                    q3: getValue(q3Idx),
                    max: getValue(maxIdx),
                    mean: meanIdx !== undefined ? getValue(meanIdx) : undefined,
                    outliers: [] // No outliers in pre-calc mode
                };
            });
        }

        return [];
    }, [dataset, dataColumn, categoryColumn, minColumn, q1Column, medianColumn, q3Column, maxColumn, meanColumn, showOutliers]);

    const innerWidth = Math.max(0, chartWidth - resolvedMargin.left - resolvedMargin.right);
    const innerHeight = Math.max(0, height - resolvedMargin.top - resolvedMargin.bottom);

    // Define scales based on orientation
    const { xScale, yScale } = useMemo<{xScale: any, yScale: any}>(() => {
        if (processedData.length === 0) {
            return { xScale: null, yScale: null };
        }

        const allValues = processedData.flatMap(d => [d.min, d.max, ...d.outliers]);
        const minValue = min(allValues) || 0;
        const maxValue = max(allValues) || 0;
        // Add some padding to the value domain for better visualization
        const valuePadding = (maxValue - minValue) * 0.05;
        const valueDomain = [minValue - valuePadding, maxValue + valuePadding];

        const categories = processedData.map(d => d.category);

        if (direction === 'vertical') {
            const x = scaleBand()
                .domain(categories)
                .range([0, innerWidth])
                .padding(0.4);
            
            const y = scaleLinear()
                .domain(valueDomain)
                .range([innerHeight, 0]);
            
            return { xScale: x, yScale: y };
        } else {
            const x = scaleLinear()
                .domain(valueDomain)
                .range([0, innerWidth]);
            
            const y = scaleBand()
                .domain(categories)
                .range([0, innerHeight])
                .padding(0.4);

            return { xScale: x, yScale: y };
        }
    }, [processedData, innerWidth, innerHeight, direction]);

    const containerStyle: React.CSSProperties = {
        padding: padding ?? 10,
        margin: margin ?? 0,
        border: border ? "1px solid var(--dl2-border-main)" : undefined,
        boxShadow: shadow ? "2px 2px 5px var(--dl2-shadow)" : undefined,
        minHeight: "300px",
        display: "flex",
        flexDirection: "column",
        flex: flex ?? 1,
        width: '100%',
        minWidth: 0,
        position: 'relative',
        overflow: 'hidden'
    };

    if (!dataset || processedData.length === 0 || !xScale || !yScale) {
        return (
            <div className="dl2-box-plot dl2-visual-container" style={containerStyle} ref={containerRef}>
                {title && <h3 className="dl2-chart-title">{title}</h3>}
                {description && <p className="dl2-chart-description">{description}</p>}
                {datasetLoadState(ctx, datasetId) ?? <div className="dl2-chart-empty">No data available or invalid configuration.</div>}
            </div>
        );
    }

    return (
        <div 
            className="dl2-box-plot dl2-visual-container"
            ref={containerRef} onContextMenu={onChartContextMenu}
            style={containerStyle}
        >
            {title && <h3 className="dl2-chart-title">{title}</h3>}
            {description && <p className="dl2-chart-description">{description}</p>}
            
            <svg 
                className="dl2-chart-svg" 
                width="100%" 
                height={height} 
                viewBox={`0 0 ${chartWidth} ${height}`}
                style={{ display: "block", maxWidth: "100%" }}
            >
                <g transform={`translate(${resolvedMargin.left},${resolvedMargin.top})`}>
                    {/* Render Axes */}
                    {direction === 'vertical' ? (
                        <>
                            {/* Y Axis (Values) */}
                            <line x1={0} y1={0} x2={0} y2={innerHeight} stroke="var(--dl2-text-main)" />
                            {yScale.ticks && yScale.ticks(5).map((tick: any, i: number) => (
                                <g key={i} transform={`translate(0,${yScale(tick)})`}>
                                    <line x1={-5} y1={0} x2={0} y2={0} stroke="var(--dl2-text-main)" />
                                    <text x={-10} y={5} textAnchor="end" fontSize={10} fill="var(--dl2-text-main)">{tick}</text>
                                </g>
                            ))}
                            {yAxisLabel && (
                                <text 
                                    transform={`rotate(-90)`} 
                                    x={-innerHeight / 2} 
                                    y={-35} 
                                    textAnchor="middle" 
                                    fontSize={12}
                                    fill="var(--dl2-text-main)"
                                >
                                    {yAxisLabel}
                                </text>
                            )}

                            {/* X Axis (Categories) */}
                            <line x1={0} y1={innerHeight} x2={innerWidth} y2={innerHeight} stroke="var(--dl2-text-main)" />
                            {processedData.map((d, i) => (
                                <g key={i} transform={`translate(${xScale(d.category)! + xScale.bandwidth() / 2},${innerHeight})`}>
                                    <line x1={0} y1={0} x2={0} y2={5} stroke="var(--dl2-text-main)" />
                                    <text x={0} y={20} textAnchor="middle" fontSize={10} fill="var(--dl2-text-main)">{d.category}</text>
                                </g>
                            ))}
                            {xAxisLabel && (
                                <text 
                                    x={innerWidth / 2} 
                                    y={innerHeight + 40} 
                                    textAnchor="middle" 
                                    fontSize={12}
                                    fill="var(--dl2-text-main)"
                                >
                                    {xAxisLabel}
                                </text>
                            )}
                        </>
                    ) : (
                        <>
                            {/* X Axis (Values) */}
                            <line x1={0} y1={innerHeight} x2={innerWidth} y2={innerHeight} stroke="var(--dl2-text-main)" />
                            {xScale.ticks && xScale.ticks(5).map((tick: any, i: number) => (
                                <g key={i} transform={`translate(${xScale(tick)},${innerHeight})`}>
                                    <line x1={0} y1={0} x2={0} y2={5} stroke="var(--dl2-text-main)" />
                                    <text x={0} y={20} textAnchor="middle" fontSize={10} fill="var(--dl2-text-main)">{tick}</text>
                                </g>
                            ))}
                            {xAxisLabel && (
                                <text 
                                    x={innerWidth / 2} 
                                    y={innerHeight + 40} 
                                    textAnchor="middle" 
                                    fontSize={12}
                                    fill="var(--dl2-text-main)"
                                >
                                    {xAxisLabel}
                                </text>
                            )}

                            {/* Y Axis (Categories) */}
                            <line x1={0} y1={0} x2={0} y2={innerHeight} stroke="var(--dl2-text-main)" />
                            {processedData.map((d, i) => (
                                <g key={i} transform={`translate(0,${yScale(d.category)! + yScale.bandwidth() / 2})`}>
                                    <line x1={-5} y1={0} x2={0} y2={0} stroke="var(--dl2-text-main)" />
                                    <text x={-10} y={5} textAnchor="end" fontSize={10} fill="var(--dl2-text-main)">{d.category}</text>
                                </g>
                            ))}
                            {yAxisLabel && (
                                <text 
                                    transform={`rotate(-90)`} 
                                    x={-innerHeight / 2} 
                                    y={-resolvedMargin.left + 15} 
                                    textAnchor="middle" 
                                    fontSize={12}
                                    fill="var(--dl2-text-main)"
                                >
                                    {yAxisLabel}
                                </text>
                            )}
                        </>
                    )}

                    {/* Render Boxes and Whiskers */}
                    {processedData.map((d, i) => {
                        const bandWidth = direction === 'vertical' ? xScale.bandwidth() : yScale.bandwidth();
                        const center = direction === 'vertical' 
                            ? xScale(d.category)! + bandWidth / 2 
                            : yScale(d.category)! + bandWidth / 2;
                        
                        const q1Pos = direction === 'vertical' ? yScale(d.q1) : xScale(d.q1);
                        const q3Pos = direction === 'vertical' ? yScale(d.q3) : xScale(d.q3);
                        const minPos = direction === 'vertical' ? yScale(d.min) : xScale(d.min);
                        const maxPos = direction === 'vertical' ? yScale(d.max) : xScale(d.max);
                        const medianPos = direction === 'vertical' ? yScale(d.median) : xScale(d.median);
                        
                        const boxStart = direction === 'vertical' ? q3Pos : q1Pos;
                        const boxSize = Math.abs(q3Pos - q1Pos);
                        const isHovered = hoveredItem === d;

                        return (
                            <g 
                                key={i} 
                                onMouseEnter={(e) => {
                                    setHoveredItem(d);
                                    setTooltipPos({ x: e.clientX, y: e.clientY });
                                }}
                                onMouseMove={(e) => {
                                    setTooltipPos({ x: e.clientX, y: e.clientY });
                                }}
                                onMouseLeave={() => {
                                    setHoveredItem(null);
                                    setTooltipPos(null);
                                }}
                                style={{ cursor: 'pointer' }}
                            >
                                {/* Whisker Line */}
                                <line 
                                    x1={direction === 'vertical' ? center : minPos} 
                                    y1={direction === 'vertical' ? minPos : center} 
                                    x2={direction === 'vertical' ? center : maxPos} 
                                    y2={direction === 'vertical' ? maxPos : center} 
                                    stroke="var(--dl2-text-main)" 
                                    strokeWidth={isHovered ? 2 : 1}
                                    style={{ transition: 'stroke-width 0.2s' }}
                                />
                                {/* Whisker Caps */}
                                <line 
                                    x1={direction === 'vertical' ? center - bandWidth/4 : minPos} 
                                    y1={direction === 'vertical' ? minPos : center - bandWidth/4} 
                                    x2={direction === 'vertical' ? center + bandWidth/4 : minPos} 
                                    y2={direction === 'vertical' ? minPos : center + bandWidth/4} 
                                    stroke="var(--dl2-text-main)" 
                                    strokeWidth={isHovered ? 2 : 1}
                                    style={{ transition: 'stroke-width 0.2s' }}
                                />
                                <line 
                                    x1={direction === 'vertical' ? center - bandWidth/4 : maxPos} 
                                    y1={direction === 'vertical' ? maxPos : center - bandWidth/4} 
                                    x2={direction === 'vertical' ? center + bandWidth/4 : maxPos} 
                                    y2={direction === 'vertical' ? maxPos : center + bandWidth/4} 
                                    stroke="var(--dl2-text-main)" 
                                    strokeWidth={isHovered ? 2 : 1}
                                    style={{ transition: 'stroke-width 0.2s' }}
                                />

                                {/* Main Box */}
                                <rect
                                    x={direction === 'vertical' ? center - bandWidth/2 : boxStart}
                                    y={direction === 'vertical' ? boxStart : center - bandWidth/2}
                                    width={direction === 'vertical' ? bandWidth : boxSize}
                                    height={direction === 'vertical' ? boxSize : bandWidth}
                                    fill={getColor(resolvedColors, i)}
                                    fillOpacity={isHovered ? 0.9 : 0.7}
                                    stroke="var(--dl2-text-main)"
                                    strokeWidth={isHovered ? 2 : 1}
                                    style={{ transition: 'all 0.2s' }}
                                />

                                {/* Median Line */}
                                <line 
                                    x1={direction === 'vertical' ? center - bandWidth/2 : medianPos} 
                                    y1={direction === 'vertical' ? medianPos : center - bandWidth/2} 
                                    x2={direction === 'vertical' ? center + bandWidth/2 : medianPos} 
                                    y2={direction === 'vertical' ? medianPos : center + bandWidth/2} 
                                    stroke="var(--dl2-text-main)" 
                                    strokeWidth={isHovered ? 3 : 2}
                                    style={{ transition: 'stroke-width 0.2s' }}
                                />

                                {/* Outliers (rendered as rhombuses) */}
                                {d.outliers.map((outlier, oi) => {
                                    const outPos = direction === 'vertical' ? yScale(outlier) : xScale(outlier);
                                    const r = isHovered ? 6 : 4; // radius of rhombus
                                    const cx = direction === 'vertical' ? center : outPos;
                                    const cy = direction === 'vertical' ? outPos : center;
                                    const points = `${cx},${cy-r} ${cx+r},${cy} ${cx},${cy+r} ${cx-r},${cy}`;
                                    
                                    return (
                                        <polygon 
                                            key={`outlier-${oi}`} 
                                            points={points} 
                                            fill={isHovered ? "red" : "none"} 
                                            stroke="red" 
                                            strokeWidth={1} 
                                            style={{ transition: 'all 0.2s' }}
                                        />
                                    );
                                })}
                            </g>
                        );
                    })}
                </g>
            </svg>

            {/* Floating Tooltip */}
            {hoveredItem && tooltipPos && (
                <FloatingTooltip
                    left={tooltipPos.x}
                    top={tooltipPos.y}
                    content={
                        <>
                            <strong>{hoveredItem.category}</strong><br/>
                            Max: {hoveredItem.max.toFixed(2)}<br/>
                            Q3: {hoveredItem.q3.toFixed(2)}<br/>
                            Median: {hoveredItem.median.toFixed(2)}<br/>
                            Q1: {hoveredItem.q1.toFixed(2)}<br/>
                            Min: {hoveredItem.min.toFixed(2)}<br/>
                            {hoveredItem.mean !== undefined && <>Mean: {hoveredItem.mean.toFixed(2)}<br/></>}
                            {hoveredItem.outliers.length > 0 && <>Outliers: {hoveredItem.outliers.length}</>}
                        </>
                    }
                />
            )}
            {exportMenu}
        </div>
    );
};
