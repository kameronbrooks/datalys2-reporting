import React from "react";
import { ReportPage } from "../lib/types";
import { PageRow } from "./PageRow";


export interface PageProps {
    page: ReportPage;
}


export const Page: React.FC<PageProps> = ({ 
        page
    }) => {

    // Tolerate a missing/malformed page entry rather than throwing.
    const { title, description, lastUpdated, rows } = page || ({} as Partial<ReportPage>);

    return (

        <div className="dl2-page">
            <div className="dl2-page-report-header">
                <h1>{title}</h1>
                {lastUpdated && <div className="dl2-last-updated"><em>Last Updated: {lastUpdated}</em></div>}
            </div>
            
            {description && <p className="dl2-page-description">{description}</p>}
            
            <hr />
            {Array.isArray(rows) ? rows.map((row, rowIndex) => (
                <PageRow key={rowIndex} layout={row} />
            )) 
            : 
            <div className="dl2-no-items-div">
                <p>There are no rows on this page.</p>
            </div>}
        </div>
    );
};