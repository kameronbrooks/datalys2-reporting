import React, { useContext } from "react";
import { ReportModal } from "../lib/types";
import { PageRow } from "./PageRow";
import { AppContext } from "./context/AppContext";
import { Dialog } from "./Dialog";


export interface ModalProps {
    modal: ReportModal;
}


export const Modal: React.FC<ModalProps> = ({
        modal
    }) => {
    const { closeModal } = useContext(AppContext);
    const { title, description, rows } = modal;

    return (
        <Dialog title={title} onClose={closeModal}>
            {description && (<p className="dl2-modal-description">{description}</p>)}

            {Array.isArray(rows) ? rows.map((row, rowIndex) => (
                <PageRow key={rowIndex} layout={row} />
            ))
            :
            <div className="dl2-no-items-div">
                <p>There are no rows in this modal.</p>
            </div>}
        </Dialog>
    );
};
