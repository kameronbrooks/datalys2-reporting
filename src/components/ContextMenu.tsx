import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { rovingIndex } from "../lib/focus-utility";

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
    position: { x: number; y: number };
    onClose: () => void;
}

/**
 * Whether the reader's last action was a key press. A menu opened from the
 * keyboard (Shift+F10, the Menu key, Enter on a toolbar button) starts with
 * its first item focused; one opened with the pointer starts with none.
 */
let lastInputWasKeyboard = false;
if (typeof document !== 'undefined') {
    document.addEventListener('keydown', () => { lastInputWasKeyboard = true; }, true);
    document.addEventListener('mousedown', () => { lastInputWasKeyboard = false; }, true);
    document.addEventListener('touchstart', () => { lastInputWasKeyboard = false; }, true);
}

/**
 * Generic fixed-position context menu. Clamps itself to the viewport and
 * closes on outside pointer-down, Escape, Tab, page scroll, or resize.
 *
 * Keyboard: Up/Down (wrapping), Home and End move between the items, skipping
 * separators and disabled items; Enter or Space runs the focused item. Focus
 * returns to where it was when the menu closes.
 */
export const ContextMenu: React.FC<ContextMenuProps> = ({ items, position, onClose }) => {
    const menuRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
    const [adjusted, setAdjusted] = useState(position);

    const isEnabled = (index: number) => !items[index]?.separator && !items[index]?.disabled;
    const focusItem = (index: number | null) => {
        if (index !== null) itemRefs.current[index]?.focus({ preventScroll: false });
    };

    // Clamp to viewport once rendered
    useLayoutEffect(() => {
        const menu = menuRef.current;
        if (!menu) return;
        const rect = menu.getBoundingClientRect();
        let { x, y } = position;
        if (x + rect.width > window.innerWidth - 4) x = Math.max(4, window.innerWidth - rect.width - 4);
        if (y + rect.height > window.innerHeight - 4) y = Math.max(4, window.innerHeight - rect.height - 4);
        setAdjusted({ x, y });
    }, [position]);

    // Take focus on open; give it back on close unless the reader has moved it elsewhere.
    useLayoutEffect(() => {
        const menu = menuRef.current;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        const first = lastInputWasKeyboard ? rovingIndex('Home', -1, items.length, 'vertical', isEnabled) : null;
        if (first !== null) {
            itemRefs.current[first]?.focus({ preventScroll: true });
        } else {
            menu?.focus({ preventScroll: true });
        }
        return () => {
            const focusIsInMenu = !!menu && menu.contains(document.activeElement);
            if (focusIsInMenu && previouslyFocused && previouslyFocused.isConnected && typeof previouslyFocused.focus === 'function') {
                previouslyFocused.focus({ preventScroll: true });
            }
        };
        // Runs once per menu: a menu is unmounted to close, never re-used.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const isInsideMenu = (target: EventTarget | null) =>
            !!menuRef.current && target instanceof Node && menuRef.current.contains(target);

        const handlePointerDown = (e: MouseEvent) => {
            if (!isInsideMenu(e.target)) onClose();
        };
        // Capture phase, and the event stops here: Escape closes the menu
        // only, not a dialog the menu was opened in.
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopPropagation();
            e.preventDefault();
            onClose();
        };
        // A long menu scrolls inside itself; only the page moving closes it.
        const handleScroll = (e: Event) => {
            if (!isInsideMenu(e.target)) onClose();
        };
        const handleResize = () => onClose();

        document.addEventListener('mousedown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown, true);
        window.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', handleResize);
        return () => {
            document.removeEventListener('mousedown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown, true);
            window.removeEventListener('scroll', handleScroll, true);
            window.removeEventListener('resize', handleResize);
        };
    }, [onClose]);

    const activate = (item: ContextMenuItem) => {
        if (item.disabled) return;
        item.onClick?.();
        onClose();
    };

    const handleMenuKeyDown = (event: React.KeyboardEvent) => {
        const current = itemRefs.current.findIndex(element => element === document.activeElement);
        if (event.key === 'Tab') {
            // The menu is not part of the page's Tab order: close and stay put.
            event.preventDefault();
            onClose();
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (current >= 0) activate(items[current]);
            return;
        }
        const next = rovingIndex(event.key, current, items.length, 'vertical', isEnabled);
        if (next === null) return;
        event.preventDefault();
        focusItem(next);
    };

    return (
        <div
            ref={menuRef}
            className="dl2-context-menu"
            role="menu"
            tabIndex={-1}
            style={{ position: 'fixed', top: adjusted.y, left: adjusted.x, zIndex: 10000 }}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={handleMenuKeyDown}
        >
            {items.map((item, index) => {
                if (item.separator) {
                    return <div key={index} className="dl2-context-menu-separator" role="separator" />;
                }
                const checkable = item.checked !== undefined;
                return (
                    <div
                        key={index}
                        ref={(element) => { itemRefs.current[index] = element; }}
                        className={
                            "dl2-context-menu-item"
                            + (item.disabled ? " dl2-context-menu-item--disabled" : "")
                        }
                        role={checkable ? 'menuitemcheckbox' : 'menuitem'}
                        aria-checked={checkable ? !!item.checked : undefined}
                        aria-disabled={item.disabled ? true : undefined}
                        tabIndex={-1}
                        onClick={() => activate(item)}
                        // One highlight at a time: the pointer moves the keyboard focus with it.
                        onMouseEnter={(e) => { if (!item.disabled) e.currentTarget.focus({ preventScroll: true }); }}
                    >
                        <span className="dl2-context-menu-check" aria-hidden="true">{item.checked ? '✓' : ''}</span>
                        {item.label}
                    </div>
                );
            })}
        </div>
    );
};
