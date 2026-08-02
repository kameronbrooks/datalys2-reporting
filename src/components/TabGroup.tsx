import React, { useContext } from "react";
import { ReportPage } from "../lib/types"
import { AppContext } from "./context/AppContext";
import { Page } from "./Page";
import { TabStrip } from "./TabStrip";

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
    const activeIndex = controlledIndex ?? internalIndex;
    const handleSelect = (index: number) => {
        if (onSelect) {
            onSelect(index);
        } else {
            setInternalIndex(index);
        }
    };

    return (
        <div>
            <TabStrip
                titles={pages.map(page => page.title)}
                activeIndex={activeIndex}
                onSelect={handleSelect}
            />
            <div>
                {/* Keyed by page index so switching pages remounts the content —
                    otherwise React reuses same-positioned visuals across pages,
                    leaking their runtime state (sort, view, ...) between pages.
                    Printing renders every page in order; the keys stay distinct
                    so that isolation still holds. */}
                {printMode
                    ? pages.map((page, index) => <Page key={index} page={page} />)
                    : <Page key={activeIndex} page={pages[activeIndex]} />}
            </div>
        </div>
    );
}
