import React, { useContext, useMemo } from "react";
import { DEFAULT_CARD_PADDING, resolveBorder, resolveShadow } from "./VisualContainer";
import { AppContext } from "../context/AppContext";
import type { ReportVisual, Dataset } from "../../lib/types";
import { TrendIndicator } from "./TrendIndicator";
import { BreachIndicator, getBreachStatus, getBreachColor } from "./BreachIndicator";
import { Tooltip } from "./Tooltip";
import { findColumnIndex } from "../../lib/dataset-utility";
import { isDate, printDate } from "../../lib/date-utility";
import { datasetLoadState } from "./dataset-load-state";

/**
 * Props for the KPI component.
 * Extends ReportVisual to include common visual properties.
 */
export interface KPIProps extends ReportVisual {
    /** The column name or index to use for the primary value. Defaults to 0. */
    valueColumn?: string | number;
    /** The column name or index to use for comparison. */
    comparisonColumn?: string | number;
    /** The row index to use for comparison. If not provided, uses the same row as valueColumn. */
    comparisonRowIndex?: number;
    /** The comparison text to show alongside the comparison value. Ex. ("Last Month", "Yesterday", etc.) */
    comparisonText?: string;
    /** The row index to use for the primary value. Defaults to 0. */
    rowIndex?: number;
    /** Formatting style for the value. */
    format?: 'number' | 'currency' | 'percent' | 'date' | 'hms';
    /** Rounding precision for the value. */
    roundingPrecision?: number;
    /** Currency symbol to use when format is 'currency'. Defaults to '$'. */
    currencySymbol?: string;
    /** Defines whether a higher or lower value is considered 'good'. Defaults to 'higher'. */
    goodDirection?: 'higher' | 'lower';
    /** The threshold value that triggers a breach status. */
    breachValue?: number;
    /** The threshold value that triggers a warning status. */
    warningValue?: number;
    /** Optional title for the KPI card. */
    title?: string;
    /** Optional width for the KPI card. */
    width?: number;
    /** Optional height for the KPI card. */
    height?: number;
}

/**
 * KPI Component
 * Displays a single key performance indicator with optional comparison and breach status.
 */
export const KPI: React.FC<KPIProps> = ({
    valueColumn = 0,
    comparisonColumn,
    comparisonRowIndex,
    comparisonText,
    rowIndex = 0,
    datasetId,
    title,
    description,
    padding,
    margin,
    border,
    shadow,
    flex,
    width,
    height,
    format = 'number',
    roundingPrecision = 2,
    currencySymbol = '$',
    goodDirection = 'higher',
    breachValue,
    warningValue
}) => {
    const ctx = useContext(AppContext) || { datasets: {} };
    const dataset = ctx.datasets[datasetId];

    // Process data to extract value, comparison, and change
    const data = useMemo(() => {
        if (!dataset || !Array.isArray(dataset.data) || dataset.data.length === 0) return null;

        // Helper to handle negative indices (e.g., -1 for last row)
        const resolveRowIndex = (index: number, length: number): number => {
            if (index < 0) return length + index;
            return index;
        };

        const resolvedRowIndex = resolveRowIndex(rowIndex, dataset.data.length);
        if (resolvedRowIndex < 0 || resolvedRowIndex >= dataset.data.length) return null;

        const resolvedComparisonRowIndex =
            comparisonRowIndex === undefined
                ? undefined
                : resolveRowIndex(comparisonRowIndex, dataset.data.length);

        if (
            resolvedComparisonRowIndex !== undefined &&
            (resolvedComparisonRowIndex < 0 || resolvedComparisonRowIndex >= dataset.data.length)
        ) {
            return null;
        }
        
        const valIdx = findColumnIndex(valueColumn, dataset);
        
        // If valueColumn is not found, return null to show error state
        if (valIdx === undefined) return null;
        
        const comparisonIdx = comparisonColumn !== undefined ? findColumnIndex(comparisonColumn, dataset) : valIdx;
        
        const row = dataset.data[resolvedRowIndex];
        const comparisonRow = (resolvedComparisonRowIndex !== undefined) ? dataset.data[resolvedComparisonRowIndex] : row;

        if (!row || !comparisonRow) return null;

        const getValue = (r: any, idx: number | undefined) => {
            if (idx === undefined) return undefined;
            if (dataset.format === 'records' || dataset.format === 'record') {
                const colName = dataset.columns[idx];
                return r[colName];
            }
            return r[idx];
        }

        const rawValue = getValue(row, valIdx);
        // A missing cell is "no value", not zero (Number(null) and Number("") are 0).
        if (rawValue === null || rawValue === undefined || (typeof rawValue === 'string' && rawValue.trim() === '')) return null;
        const value = isDate(rawValue) ? rawValue.getTime() : Number(rawValue);
        const isDateValue = isDate(rawValue);
        
        // Check if the value is NaN (invalid conversion)
        if (!isDateValue && isNaN(value)) return null;

        let comparisonValue = undefined;
        if (comparisonRowIndex !== undefined ||  comparisonColumn !== undefined) {
            const rawComparison = getValue(comparisonRow, comparisonIdx);
            const isMissing = rawComparison === null || rawComparison === undefined
                || (typeof rawComparison === 'string' && rawComparison.trim() === '');
            comparisonValue = isDate(rawComparison) ? rawComparison.getTime() : (isMissing ? undefined : Number(rawComparison));
            // A non-numeric comparison cell is treated as absent rather than shown as NaN.
            if (comparisonValue !== undefined && Number.isNaN(comparisonValue)) comparisonValue = undefined;
        }
        
        // Calculate percentage change if comparison value exists
        let change: number | undefined = undefined;
        if (comparisonValue !== undefined && comparisonValue !== 0 && !isDateValue) {
            change = (value - comparisonValue) / Math.abs(comparisonValue);
        }
        
        return {
            value: value,
            change: change,
            comparisonValue: comparisonValue,
            isDateValue: isDateValue
        };
    }, [dataset, valueColumn, comparisonColumn, comparisonRowIndex, rowIndex]);

    // Render empty state if no data is available
    if (!data) {
        const emptyContainerStyle: React.CSSProperties = {
            padding: padding ?? DEFAULT_CARD_PADDING,
            margin: margin ?? 0,
            border: resolveBorder(border),
            boxShadow: resolveShadow(shadow),
            minWidth: width || 150,
            minHeight: height || 100,
            flex: flex ?? 1
        };
        
        return (
            <div className="dl2-kpi" style={emptyContainerStyle}>
                {title && <div className="dl2-kpi-title">{title}</div>}
                {datasetLoadState(ctx, datasetId) ?? <div className="dl2-kpi-empty">(no value found)</div>}
                {description && <div className="dl2-kpi-desc">{description}</div>}
            </div>
        );
    }

    const { value, change, comparisonValue, isDateValue } = data;

    /**
     * Helper function to format values consistently based on the 'format' prop.
     */
    const formatValue = (val: number): string => {
        // Format value based on the specified format
        // Format dates
        if (isDateValue || format === 'date') {
            return printDate(new Date(val), undefined, true);
        }
        // Format time in hours, minutes, and seconds
        if (format === 'hms') {
            const hours = Math.floor(val / 3600);
            const minutes = Math.floor((val % 3600) / 60);
            const seconds = Math.floor(val % 60);
            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
        }
        // Format currency
        if (format === 'currency') {
            return `${val < 0 ? '-' : ''}${currencySymbol}${Math.abs(val).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
        }
        // Format percentage
        if (format === 'percent') {
            return `${(val * 100).toFixed(roundingPrecision)}%`;
        }
        // Format general numbers
        const roundedValue = Number(val.toFixed(roundingPrecision));
        return roundedValue.toLocaleString();
    };

    const formattedValue = formatValue(value);

    // Determine breach status and icon
    let valueColor = 'inherit';
    let breachIcon = null;
    let breachStatus = null;

    const changeAdjective = (change !== undefined) ? (change > 0 ? 'above' : (change < 0 ? 'below' : 'from')) : 'no data';
    const textSuffix = comparisonText ? `${changeAdjective} ${comparisonText}` : undefined;

    if (breachValue !== undefined) {
        breachStatus = getBreachStatus(value, breachValue, warningValue, goodDirection);
        breachIcon = <BreachIndicator status={breachStatus} />;
    }

    // Build tooltip content with detailed breakdown
    // Plain computation, not a hook: it sits below the empty-state return.
    const tooltipContent = (() => {
        const lines: string[] = [];
        
        lines.push(`Value: ${formattedValue}`);
        
        if (comparisonValue !== undefined) {
            lines.push(`Comparison: ${formatValue(comparisonValue)}`);
        }
        
        if (change !== undefined) {
            const changePercent = (change * 100).toFixed(1);
            lines.push(`Change: ${change >= 0 ? '+' : ''}${changePercent}%`);
        }
        
        if (breachValue !== undefined) {
            lines.push(`Breach Threshold: ${formatValue(breachValue)}`);
        }
        
        if (breachStatus) {
            const statusText = breachStatus === 'breach' ? '⚠️ BREACHED' : 
                             breachStatus === 'warning' ? '⚡ WARNING' : 
                             '✓ Good';
            lines.push(`Status: ${statusText}`);
        }
        
        return lines.join('\n');
    })();

    // Determine border color based on breach status
    let borderStyle = resolveBorder(border);

    // Warning/breach borders are thicker for visibility and replace the normal border.
    if (breachStatus && breachStatus !== 'ok') {
        borderStyle = `2px solid ${getBreachColor(breachStatus)}`;
    }

    const containerStyle: React.CSSProperties = {
        padding: padding ?? DEFAULT_CARD_PADDING,
        margin: margin ?? 0,
        border: borderStyle,
        boxShadow: resolveShadow(shadow),
        minWidth: width || 150,
        minHeight: height || 100,
        flex: flex ?? 1
    };

    return (
        <div className="dl2-kpi" style={containerStyle}>
            {title && <div className="dl2-kpi-title">{title}</div>}
            
            <Tooltip content={tooltipContent}>
                <div className="dl2-kpi-value" style={{ color: valueColor }}>
                    {formattedValue}
                    {breachIcon}
                </div>
            </Tooltip>
            
            {/* Display trend indicator if change is available */}
            {change !== undefined && !Number.isNaN(change) && (
                <TrendIndicator change={change} goodDirection={goodDirection} textSuffix={textSuffix} />
            )}
            
            {description && <div className="dl2-kpi-desc">{description}</div>}
        </div>
    );
};
