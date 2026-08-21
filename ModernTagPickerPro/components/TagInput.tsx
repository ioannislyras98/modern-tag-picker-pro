import { Input } from "@fluentui/react-components";
import * as React from "react";

export interface TagInputProps {
    readonly value: string;
    readonly placeholder: string;
    readonly ariaLabel: string;
    readonly listboxId: string;
    readonly activeOptionId?: string;
    readonly describedById?: string;
    readonly expanded: boolean;
    readonly invalid: boolean;
    readonly allowCustomColors: boolean;
    readonly customColor: string;
    readonly onValueChange: (value: string) => void;
    readonly onColorChange: (value: string) => void;
    readonly onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
    readonly onFocus: () => void;
    readonly onBlur: () => void;
}

export const TagInput = React.memo(function TagInput(props: TagInputProps): React.ReactElement {
    return (
        <div className="modern-tag-picker-pro__input-row">
            <Input
                className="modern-tag-picker-pro__input"
                appearance="outline"
                value={props.value}
                placeholder={props.placeholder}
                role="combobox"
                aria-label={props.ariaLabel}
                aria-autocomplete="list"
                aria-expanded={props.expanded}
                aria-invalid={props.invalid || undefined}
                aria-controls={props.listboxId}
                aria-activedescendant={props.activeOptionId}
                aria-describedby={props.describedById}
                onChange={(_event, data) => props.onValueChange(data.value)}
                onKeyDown={props.onKeyDown}
                onFocus={props.onFocus}
                onBlur={props.onBlur}
            />
            {props.allowCustomColors ? (
                <input
                    className="modern-tag-picker-pro__color-input"
                    type="color"
                    value={props.customColor}
                    aria-label="Colour for a new tag"
                    title="Colour for a new tag"
                    onChange={(event) => props.onColorChange(event.currentTarget.value)}
                />
            ) : null}
        </div>
    );
});
