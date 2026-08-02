import React from "react";
import { createContext } from "react";
import { Dataset, ReportModal } from "../../lib/types";

/**
 * Extra data attached to an open modal — currently the data row a
 * row-detail modal was opened for.
 */
export interface ModalContext {
    row?: Record<string, any>;
    datasetId?: string;
}

/**
 * Load state of a remote dataset. Datasets with no entry are ready.
 */
export interface DatasetStatus {
    state: 'loading' | 'error';
    /** Human-readable failure reason when state is 'error'. */
    message?: string;
}

export interface AppContextProps {
    datasets: Record<string, Dataset>;
    modals: ReportModal[];
    openModal: (modal: ReportModal | string, context?: ModalContext) => void;
    closeModal: () => void;
    /** Context of the currently open modal (e.g. the clicked row). */
    modalContext?: ModalContext | null;
    /**
     * Navigates to the visual with the given id: switches to its page (and
     * tab), scrolls to it, and highlights it briefly.
     */
    navigateTo: (targetId: string) => void;
    /**
     * Load status of remote datasets, keyed by dataset id. A missing entry
     * means the dataset is ready (the normal case for inline datasets).
     */
    datasetStatus?: Record<string, DatasetStatus>;
    /**
     * True while the report is being printed. Visuals use this to render
     * their full content (all pages/tabs/rows, no scroll containers).
     */
    printMode?: boolean;
}

export const AppContext = createContext<AppContextProps>({
    datasets: {},
    modals: [],
    openModal: () => {},
    closeModal: () => {},
    modalContext: null,
    navigateTo: () => {},
    datasetStatus: {},
    printMode: false
});
