import * as React from "react";

export interface ValidationMessageProps {
    readonly id?: string;
    readonly message: string;
    readonly severity: "error" | "warning" | "info";
}

export const ValidationMessage = React.memo(function ValidationMessage(
    props: ValidationMessageProps
): React.ReactElement {
    return (
        <div
            id={props.id}
            className={`modern-tag-picker-pro__message modern-tag-picker-pro__message--${props.severity}`}
            role={props.severity === "error" ? "alert" : "status"}
        >
            <span className="modern-tag-picker-pro__message-mark" aria-hidden="true">
                {props.severity === "error" ? "!" : props.severity === "warning" ? "⚠" : "ℹ"}
            </span>
            <span>{props.message}</span>
        </div>
    );
});
