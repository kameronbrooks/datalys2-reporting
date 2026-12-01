import React from "react";
export interface DialogProps {
    /** Shown in the header and announced as the dialog's name. */
    title?: React.ReactNode;
    onClose: () => void;
    /** Extra class on the dialog box (beside `dl2-modal-content`). */
    className?: string;
    children?: React.ReactNode;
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
export declare const Dialog: React.FC<DialogProps>;
