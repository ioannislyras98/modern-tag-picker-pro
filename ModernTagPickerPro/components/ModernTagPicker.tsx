import { Spinner } from "@fluentui/react-components";
import * as React from "react";
import { useTagPicker } from "../hooks/useTagPicker";
import type { Tag } from "../models/Tag";
import type { TagParseResult } from "../models/TagParseResult";
import type { TagPickerConfiguration } from "../models/TagPickerConfiguration";
import { toTagComparisonKey } from "../utils/tagNormalization";
import { EmptyState } from "./EmptyState";
import { TagChip } from "./TagChip";
import { TagInput } from "./TagInput";
import { TagSuggestions } from "./TagSuggestions";
import { ValidationMessage } from "./ValidationMessage";

export interface ModernTagPickerProps {
    readonly parseResult: TagParseResult;
    readonly externalRevision: number;
    readonly suggestions: readonly Tag[];
    readonly suggestionsMessage?: string;
    readonly suggestionsLoading?: boolean;
    readonly onSearchQueryChange?: (query: string) => void;
    readonly configuration: TagPickerConfiguration;
    readonly readOnly: boolean;
    readonly disabled: boolean;
    readonly masked: boolean;
    readonly loading?: boolean;
    readonly allocatedWidth?: number;
    readonly onTagsChange: (tags: readonly Tag[]) => void;
}

export const ModernTagPicker = React.memo(function ModernTagPicker(
    props: ModernTagPickerProps
): React.ReactElement {
    const interactive = !props.readOnly && !props.disabled && !props.masked && !props.loading;
    const picker = useTagPicker({
        externalTags: props.masked ? [] : props.parseResult.tags,
        externalRevision: props.externalRevision,
        suggestions: props.suggestions,
        suggestionsLoading: props.suggestionsLoading ?? false,
        onSearchQueryChange: props.onSearchQueryChange,
        configuration: props.configuration,
        interactive,
        onTagsChange: props.onTagsChange,
    });
    const [listboxId] = React.useState(() => `modern-tag-picker-options-${Math.random().toString(36).slice(2)}`);
    const validationId = `${listboxId}-validation`;
    const storageValidationId = `${listboxId}-storage-validation`;
    const suggestionsVisible = interactive && picker.isOpen && !picker.isSearchPending && picker.options.length > 0;
    const activeOptionId = suggestionsVisible && picker.activeIndex >= 0
        ? `${listboxId}-option-${picker.activeIndex}`
        : undefined;
    const storageMessage = getStorageMessage(props.parseResult);
    const issueMessage = props.parseResult.issues[0]?.message;
    const maximumMessage = picker.maximumReached
        ? `Maximum of ${props.configuration.maximumTags} tags reached. Remove a tag to add another.`
        : undefined;
    const describedByValue = [
        picker.validationMessage === undefined ? undefined : validationId,
        props.parseResult.isValid ? undefined : storageValidationId,
    ].filter((id): id is string => id !== undefined).join(" ");
    const describedById = describedByValue.length > 0 ? describedByValue : undefined;
    const rootClassName = [
        "modern-tag-picker-pro",
        interactive ? "modern-tag-picker-pro--editable" : "modern-tag-picker-pro--read-only",
        props.disabled ? "modern-tag-picker-pro--disabled" : "",
        props.parseResult.isValid ? "" : "modern-tag-picker-pro--invalid",
        props.allocatedWidth !== undefined && props.allocatedWidth < 360 ? "modern-tag-picker-pro--narrow" : "",
    ].filter(Boolean).join(" ");

    if (props.loading) {
        return (
            <div
                className={rootClassName}
                role="group"
                aria-label={props.configuration.ariaLabel}
                aria-disabled={props.disabled || props.readOnly}
                aria-busy="true"
            >
                <Spinner size="tiny" label="Loading tags" labelPosition="after" />
            </div>
        );
    }

    if (props.masked) {
        return (
            <div
                className={rootClassName}
                role="group"
                aria-label={props.configuration.ariaLabel}
                aria-disabled="true"
            >
                <EmptyState message="This secured value is hidden." />
            </div>
        );
    }

    return (
        <div
            className={rootClassName}
            role="group"
            aria-label={props.configuration.ariaLabel}
            aria-disabled={props.disabled || props.readOnly}
            aria-busy={props.suggestionsLoading === true ? true : undefined}
        >
            <div className="modern-tag-picker-pro__surface">
                {picker.selectedTags.length > 0 ? (
                    <div className="modern-tag-picker-pro__chips" role="list" aria-label="Selected tags">
                        {picker.selectedTags.map((tag) => (
                            <span
                                role="listitem"
                                key={`${tag.id ?? "tag"}-${toTagComparisonKey(tag.name)}`}
                                className="modern-tag-picker-pro__chip-item"
                            >
                                <TagChip
                                    tag={tag}
                                    defaultColor={props.configuration.defaultTagColor}
                                    removable={interactive}
                                    onRemove={picker.removeTag}
                                />
                            </span>
                        ))}
                    </div>
                ) : !interactive ? (
                    <EmptyState />
                ) : null}

                {interactive ? (
                    <div className="modern-tag-picker-pro__combobox">
                        <TagInput
                            value={picker.query}
                            placeholder={picker.maximumReached ? "Maximum tags reached" : props.configuration.placeholder}
                            ariaLabel={props.configuration.ariaLabel}
                            listboxId={listboxId}
                            activeOptionId={activeOptionId}
                            describedById={describedById}
                            expanded={suggestionsVisible}
                            suggestionsOpen={picker.isOpen}
                            invalid={picker.validationMessage !== undefined || !props.parseResult.isValid}
                            allowCustomColors={
                                props.configuration.allowCreate && props.configuration.allowCustomColors
                            }
                            customColor={picker.customColor}
                            onValueChange={picker.setQuery}
                            onColorChange={picker.setCustomColor}
                            onKeyDown={picker.handleInputKeyDown}
                            onFocus={picker.openSuggestions}
                            onBlur={picker.closeSuggestions}
                            onToggleSuggestions={picker.toggleSuggestions}
                        />
                        {suggestionsVisible ? (
                            <TagSuggestions
                                id={listboxId}
                                options={picker.options}
                                activeIndex={picker.activeIndex}
                                onActiveIndexChange={picker.setActiveIndex}
                                onSelect={picker.selectOption}
                            />
                        ) : null}
                    </div>
                ) : null}
            </div>

            <div className="modern-tag-picker-pro__meta">
                {props.configuration.showTagCount ? (
                    <span className="modern-tag-picker-pro__count">
                        {picker.selectedTags.length} / {props.configuration.maximumTags} tags
                    </span>
                ) : null}
            </div>

            {picker.validationMessage !== undefined ? (
                <ValidationMessage id={validationId} message={picker.validationMessage} severity="error" />
            ) : null}
            {storageMessage !== undefined ? (
                <ValidationMessage
                    id={storageValidationId}
                    message={storageMessage}
                    severity={props.parseResult.isValid ? "warning" : "error"}
                />
            ) : null}
            {storageMessage === undefined && issueMessage !== undefined ? (
                <ValidationMessage message={issueMessage} severity="warning" />
            ) : null}
            {props.suggestionsMessage !== undefined ? (
                <ValidationMessage message={props.suggestionsMessage} severity="warning" />
            ) : null}
            {picker.validationMessage === undefined && maximumMessage !== undefined ? (
                <ValidationMessage message={maximumMessage} severity="info" />
            ) : null}

            <div className="modern-tag-picker-pro__live-region" aria-live="polite" aria-atomic="true">
                {picker.announcement}
            </div>
        </div>
    );
});

function getStorageMessage(parseResult: TagParseResult): string | undefined {
    if (!parseResult.isValid) {
        return `${parseResult.message} The original value is preserved until you replace it by adding tags.`;
    }

    if (parseResult.status === "legacy") {
        return "Legacy comma-separated tags are displayed. The original value remains unchanged until you edit the selection; then it is saved as JSON.";
    }

    return undefined;
}
