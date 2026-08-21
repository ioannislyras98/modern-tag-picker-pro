import * as React from "react";

export interface EmptyStateProps {
    readonly message?: string;
}

export const EmptyState = React.memo(function EmptyState({ message = "No tags selected." }: EmptyStateProps): React.ReactElement {
    return <div className="modern-tag-picker-pro__empty">{message}</div>;
});
