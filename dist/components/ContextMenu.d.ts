import React from "react";
export interface ContextMenuItem {
    /** Renders a separator line instead of a clickable item. */
    separator?: boolean;
    label?: string;
    onClick?: () => void;
    disabled?: boolean;
    /** Shows a checkmark before the label (for toggleable items). */
    checked?: boolean;
}
export interface ContextMenuProps {
    items: ContextMenuItem[];
    position: {
        x: number;
        y: number;
    };
    onClose: () => void;
}
/**
 * Generic fixed-position context menu. Clamps itself to the viewport and
 * closes on outside pointer-down, Escape, Tab, page scroll, or resize.
 *
 * Keyboard: Up/Down (wrapping), Home and End move between the items, skipping
 * separators and disabled items; Enter or Space runs the focused item. Focus
 * returns to where it was when the menu closes.
 */
export declare const ContextMenu: React.FC<ContextMenuProps>;
