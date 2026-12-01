import React, { useContext, useId } from "react";
import { ReportPage } from "../lib/types"
import { AppContext } from "./context/AppContext";
import { Page } from "./Page";
import { TabStrip, tabId, tabPanelId } from "./TabStrip";

export interface TabGroupProps {
    pages: ReportPage[];
    /** Controlled active page index (used by App for link navigation). */
    activeIndex?: number;
    /** Selection callback when controlled. */
    onSelect?: (index: number) => void;
}

export const TabGroup: React.FC<TabGroupProps> = ({ pages, activeIndex: controlledIndex, onSelect }) => {
    const [internalIndex, setInternalIndex] = React.useState(0);
    const { printMode } = useContext(AppContext);
    const stripId = useId();
    // A config without pages (or without a report-data element at all)
    // renders an empty state instead of throwing.
    const pageList = Array.isArray(pages) ? pages : [];
    const activeIndex = Math.min(Math.max(controlledIndex ?? internalIndex, 0), Math.max(pageList.length - 1, 0));
    const handleSelect = (index: number) => {
        if (onSelect) {
            onSelect(index);
        } else {
            setInternalIndex(index);
        }
    };

    // On screen the content is the panel of the active tab. In print every
    // page is laid out in order and the tab strip is hidden, so it is not one.
    const isPanel = !printMode && pageList.length > 0;

    return (
        <div>
            <TabStrip
                id={stripId}
                titles={pageList.map(page => page?.title)}
                activeIndex={activeIndex}
                onSelect={handleSelect}
            />
            <div
                id={isPanel ? tabPanelId(stripId) : undefined}
                role={isPanel ? 'tabpanel' : undefined}
                aria-labelledby={isPanel ? tabId(stripId, activeIndex) : undefined}
            >
                {/* Keyed by page index so switching pages remounts the content —
                    otherwise React reuses same-positioned visuals across pages,
                    leaking their runtime state (sort, view, ...) between pages.
                    Printing renders every page in order; the keys stay distinct
                    so that isolation still holds. */}
                {pageList.length === 0
                    ? (
                        <div className="dl2-no-items-div">
                            <p>This report has no pages.</p>
                        </div>
                    )
                    : printMode
                        ? pageList.map((page, index) => <Page key={index} page={page} />)
                        : <Page key={activeIndex} page={pageList[activeIndex]} />}
            </div>
        </div>
    );
}
