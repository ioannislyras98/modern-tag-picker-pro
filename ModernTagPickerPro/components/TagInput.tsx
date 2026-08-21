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
    readonly suggestionsOpen: boolean;
    readonly invalid: boolean;
    readonly allowCustomColors: boolean;
    readonly customColor: string;
    readonly onValueChange: (value: string) => void;
    readonly onColorChange: (value: string) => void;
    readonly onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
    readonly onFocus: () => void;
    readonly onBlur: () => void;
    readonly onToggleSuggestions: () => void;
}

export const TagInput = React.memo(function TagInput(props: TagInputProps): React.ReactElement {
    const inputRef = React.useRef<HTMLInputElement>(null);

    const handleTogglePointerDown = React.useCallback((event: React.PointerEvent<HTMLButtonElement>) => {
        // Keep the combobox input focused so its blur handler cannot close the
        // popup before the toggle click is processed (mouse, pen, and touch).
        event.preventDefault();
    }, []);

    const handleToggleMouseDown = React.useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
        // Fallback for hosts which do not expose Pointer Events.
        event.preventDefault();
    }, []);

    const handleToggleClick = React.useCallback(() => {
        const shouldFocusInput = !props.suggestionsOpen;
        props.onToggleSuggestions();

        if (shouldFocusInput) {
            inputRef.current?.focus();
        }
    }, [props.onToggleSuggestions, props.suggestionsOpen]);

    const toggleLabel = props.suggestionsOpen
        ? "Hide tag suggestions"
        : "Show tag suggestions";

    return (
        <div className="modern-tag-picker-pro__input-row">
            <Input
                ref={inputRef}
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
            <button
                type="button"
                className={`modern-tag-picker-pro__suggestions-toggle${
                    props.suggestionsOpen
                        ? " modern-tag-picker-pro__suggestions-toggle--expanded"
                        : ""
                }`}
                aria-label={toggleLabel}
                aria-haspopup="listbox"
                aria-expanded={props.expanded}
                aria-controls={props.listboxId}
                title={toggleLabel}
                onPointerDown={handleTogglePointerDown}
                onMouseDown={handleToggleMouseDown}
                onClick={handleToggleClick}
            >
                <svg
                    className="modern-tag-picker-pro__suggestions-chevron"
                    aria-hidden="true"
                    focusable="false"
                    viewBox="0 0 20 20"
                >
                    <path d="M4.9 7.65a.75.75 0 0 1 1.06 0L10 11.69l4.04-4.04a.75.75 0 1 1 1.06 1.06l-4.57 4.57a.75.75 0 0 1-1.06 0L4.9 8.71a.75.75 0 0 1 0-1.06Z" />
                </svg>
            </button>
        </div>
    );
});
