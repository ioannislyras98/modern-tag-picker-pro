import * as React from "react";
import type { TagPickerOption } from "../hooks/useTagPicker";

export interface TagSuggestionsProps {
    readonly id: string;
    readonly options: readonly TagPickerOption[];
    readonly activeIndex: number;
    readonly onActiveIndexChange: (index: number) => void;
    readonly onSelect: (option: TagPickerOption) => void;
}

export const TagSuggestions = React.memo(function TagSuggestions(
    props: TagSuggestionsProps
): React.ReactElement {
    return (
        <div id={props.id} className="modern-tag-picker-pro__suggestions" role="listbox" aria-label="Tag suggestions">
            {props.options.map((option, index) => {
                const isActive = index === props.activeIndex;

                return (
                    <button
                        id={`${props.id}-option-${index}`}
                        key={option.key}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        className={`modern-tag-picker-pro__suggestion${isActive ? " modern-tag-picker-pro__suggestion--active" : ""}`}
                        onPointerDown={(event) => event.preventDefault()}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => props.onActiveIndexChange(index)}
                        onClick={() => props.onSelect(option)}
                    >
                        {option.kind === "create" ? <span className="modern-tag-picker-pro__create-mark" aria-hidden="true">+</span> : null}
                        <span>{option.label}</span>
                    </button>
                );
            })}
        </div>
    );
});
