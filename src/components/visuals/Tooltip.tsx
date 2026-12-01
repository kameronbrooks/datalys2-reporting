import React, { useState, useRef, useLayoutEffect } from "react";

export interface TooltipProps {
    content: React.ReactNode;
    children: React.ReactNode;
}

/**
 * A standard tooltip that wraps an element and shows content on hover,
 * following the pointer. Line breaks in string content are kept.
 */
export const Tooltip: React.FC<TooltipProps> = ({ content, children }) => {
    const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);

    const track = (e: React.MouseEvent) => setPointer({ x: e.clientX, y: e.clientY });

    return (
        <div
            onMouseEnter={track}
            onMouseMove={track}
            onMouseLeave={() => setPointer(null)}
            style={{ display: 'inline-block', position: 'relative' }}
        >
            {children}
            {/* FloatingTooltip measures itself and settles its position before the first paint. */}
            {pointer && <FloatingTooltip left={pointer.x} top={pointer.y} content={content} className="dl2-tooltip" />}
        </div>
    );
};

export interface FloatingTooltipProps {
    /** CSS Left position (or clientX if standardizing on client coordinates) */
    left: number;
    /** CSS Top position (or clientY if standardizing on client coordinates) */
    top: number;
    /** Content to display */
    content: React.ReactNode;
    /** Optional class name */
    className?: string;
    /** Whether the coordinates are client coordinates (fixed) or absolute (page). Defaults to client/fixed. */
    coords?: 'client' | 'page';
}

/**
 * A tooltip component that can be positioned explicitly. 
 * Ideal for charts where the tooltip follows the mouse or is positioned on datapoints.
 * Keeps itself within the viewport.
 */
export const FloatingTooltip: React.FC<FloatingTooltipProps> = ({ left, top, content, className = 'dl2-tooltip', coords = 'client' }) => {
    const tooltipRef = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState({ top, left });

    // Update position when props change, but constrain to viewport
    useLayoutEffect(() => {
        const el = tooltipRef.current;
        if (!el) return;

        const { top: finalTop, left: finalLeft } = calculatePosition(left, top, el.offsetWidth, el.offsetHeight);
        setPos({ top: finalTop, left: finalLeft });
    }, [left, top, content]);

    return (
        <div
            ref={tooltipRef}
            className={className}
            style={{
                position: 'fixed', // Always use fixed for viewport-relative positioning
                top: pos.top,
                left: pos.left,
                // Surface, border, radius and type come from the dl2-tooltip classes.
                zIndex: 10000,
                pointerEvents: 'none',
                // Long text wraps inside the box instead of running out of it,
                // and the box never exceeds the viewport.
                whiteSpace: 'pre-line',
                overflowWrap: 'anywhere',
                width: 'max-content',
                maxWidth: 'min(320px, calc(100vw - 20px))',
                transition: 'top 0.05s, left 0.05s' // Smooth movement
            }}
        >
            {content}
        </div>
    );
};

/**
 * Helper to calculate tooltip position staying within viewport
 */
function calculatePosition(x: number, y: number, width: number, height: number) {
    const offsetX = 15;
    const offsetY = 15;
    const padding = 10; // Padding from window edges

    let left = x + offsetX;
    let top = y + offsetY; // Default below cursor

    // Check right edge
    if (left + width + padding > window.innerWidth) {
        // Try placing it to the left of the cursor
        left = x - width - offsetX;
        
        // If it still doesn't fit (off screen left), clamp it
        if (left < padding) {
             left = Math.max(padding, window.innerWidth - width - padding);
        }
    }

    // Check bottom edge
    if (top + height + padding > window.innerHeight) {
        // Try placing it above the cursor
        top = y - height - offsetY;

        // If it still doesn't fit (off screen top), clamp it
        if (top < padding) {
             top = Math.max(padding, window.innerHeight - height - padding);
        }
    }
    
    // Ensure it's not off-screen left/top (double check)
    left = Math.max(padding, left);
    top = Math.max(padding, top);

    return { left, top };
}

