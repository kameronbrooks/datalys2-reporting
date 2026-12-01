import React, { useId, useLayoutEffect, useRef } from "react";
import { focusableWithin, trapTabTarget } from "../lib/focus-utility";

export interface DialogProps {
    /** Shown in the header and announced as the dialog's name. */
    title?: React.ReactNode;
    onClose: () => void;
    /** Extra class on the dialog box (beside `dl2-modal-content`). */
    className?: string;
    children?: React.ReactNode;
}

/** Open dialogs, outermost first. Only the last one answers the keyboard. */
const openDialogs: object[] = [];

let scrollLocks = 0;

/**
 * Stops the page behind a dialog from scrolling. The class does the work in
 * the stylesheet (screen only, so printing with a dialog open still prints
 * every page); the variable reserves the width the scrollbar took, so the
 * page does not shift sideways. Returns the function that releases the lock.
 */
function lockPageScroll(): () => void {
    const root = document.documentElement;
    if (scrollLocks === 0) {
        const scrollbarWidth = Math.max(0, window.innerWidth - root.clientWidth);
        root.style.setProperty('--dl2-scrollbar-width', `${scrollbarWidth}px`);
        root.classList.add('dl2-scroll-locked');
    }
    scrollLocks++;
    return () => {
        scrollLocks--;
        if (scrollLocks === 0) {
            root.classList.remove('dl2-scroll-locked');
            root.style.removeProperty('--dl2-scrollbar-width');
        }
    };
}

/**
 * The modal dialog used by report modals and the built-in row-detail view.
 *
 * - Escape closes it; so does a click on the backdrop (a press that starts
 *   inside the dialog and ends on the backdrop, as when selecting text, does not).
 * - Focus moves into the dialog when it opens, Tab stays inside it, and focus
 *   returns to where it was when the dialog closes.
 * - The page behind it does not scroll while it is open.
 */
export const Dialog: React.FC<DialogProps> = ({ title, onClose, className, children }) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const pressStartedOnBackdrop = useRef(false);
    const titleId = useId();

    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useLayoutEffect(() => {
        const content = contentRef.current;
        const previouslyFocused = document.activeElement as HTMLElement | null;
        const token = {};
        openDialogs.push(token);
        const unlockScroll = lockPageScroll();
        content?.focus({ preventScroll: true });

        const onKeyDown = (event: KeyboardEvent) => {
            // A dialog opened from inside this one handles the keyboard instead.
            if (openDialogs[openDialogs.length - 1] !== token || !content) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                onCloseRef.current();
                return;
            }
            if (event.key !== 'Tab') return;
            const active = document.activeElement as HTMLElement | null;
            const target = trapTabTarget(
                focusableWithin(content),
                active,
                content,
                !!active && content.contains(active),
                event.shiftKey
            );
            if (target) {
                event.preventDefault();
                target.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);

        return () => {
            document.removeEventListener('keydown', onKeyDown);
            const index = openDialogs.indexOf(token);
            if (index >= 0) openDialogs.splice(index, 1);
            unlockScroll();
            // Back to the control that opened the dialog, if it is still on the page.
            if (previouslyFocused && previouslyFocused.isConnected && typeof previouslyFocused.focus === 'function') {
                previouslyFocused.focus({ preventScroll: true });
            }
        };
    }, []);

    const hasTitle = title !== undefined && title !== null && title !== '';

    return (
        <div
            className="dl2-modal-overlay"
            onMouseDown={(e) => { pressStartedOnBackdrop.current = e.target === e.currentTarget; }}
            onClick={(e) => {
                const onBackdrop = e.target === e.currentTarget && pressStartedOnBackdrop.current;
                pressStartedOnBackdrop.current = false;
                if (onBackdrop) onClose();
            }}
        >
            <div
                ref={contentRef}
                className={className ? `dl2-modal-content ${className}` : 'dl2-modal-content'}
                role="dialog"
                aria-modal="true"
                aria-labelledby={hasTitle ? titleId : undefined}
                aria-label={hasTitle ? undefined : 'Details'}
                tabIndex={-1}
            >
                <div className="dl2-modal-header">
                    <h2 id={titleId}>{title}</h2>
                    <button
                        type="button"
                        className="dl2-modal-close-btn"
                        onClick={onClose}
                        aria-label="Close"
                        title="Close (Esc)"
                    >
                        &times;
                    </button>
                </div>
                <div className="dl2-modal-body">{children}</div>
            </div>
        </div>
    );
};
