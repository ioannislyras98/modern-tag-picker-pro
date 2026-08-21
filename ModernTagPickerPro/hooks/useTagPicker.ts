import * as React from "react";
import type { Tag } from "../models/Tag";
import type { TagPickerConfiguration } from "../models/TagPickerConfiguration";
import { resolveTagColor } from "../utils/colorValidation";
import { isDuplicateTag } from "../utils/duplicateDetection";
import { filterTagSuggestions, hasExactSuggestionMatch } from "../utils/suggestionFiltering";
import { normalizeTagName, toTagComparisonKey } from "../utils/tagNormalization";
import { validateTag } from "../utils/tagValidation";
import { useDebouncedValue } from "./useDebouncedValue";

export interface TagPickerOption {
    readonly key: string;
    readonly kind: "existing" | "create";
    readonly tag: Tag;
    readonly label: string;
}

export interface UseTagPickerOptions {
    readonly externalTags: readonly Tag[];
    readonly externalRevision: number;
    readonly suggestions: readonly Tag[];
    readonly suggestionsLoading?: boolean;
    readonly onSearchQueryChange?: (query: string) => void;
    readonly configuration: TagPickerConfiguration;
    readonly interactive: boolean;
    readonly onTagsChange: (tags: readonly Tag[]) => void;
}

export interface TagPickerState {
    readonly selectedTags: readonly Tag[];
    readonly query: string;
    readonly customColor: string;
    readonly options: readonly TagPickerOption[];
    readonly activeIndex: number;
    readonly isOpen: boolean;
    readonly isSearchPending: boolean;
    readonly validationMessage?: string;
    readonly announcement: string;
    readonly maximumReached: boolean;
    readonly setQuery: (value: string) => void;
    readonly setCustomColor: (value: string) => void;
    readonly setActiveIndex: (index: number) => void;
    readonly openSuggestions: () => void;
    readonly closeSuggestions: () => void;
    readonly toggleSuggestions: () => void;
    readonly selectOption: (option: TagPickerOption) => void;
    readonly removeTag: (tag: Tag) => void;
    readonly handleInputKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
}

const MAXIMUM_VISIBLE_SUGGESTIONS = 50;
const SEARCH_DEBOUNCE_MILLISECONDS = 120;

export function useTagPicker(options: UseTagPickerOptions): TagPickerState {
    const {
        configuration,
        externalRevision,
        externalTags,
        interactive,
        onSearchQueryChange,
        onTagsChange,
        suggestions,
        suggestionsLoading = false,
    } = options;
    const [selectedTags, setSelectedTags] = React.useState<readonly Tag[]>(() => cloneTags(externalTags));
    const [query, setQueryValue] = React.useState("");
    const [customColor, setCustomColorValue] = React.useState(() => toColorInputValue(configuration.defaultTagColor));
    const [isOpen, setIsOpen] = React.useState(false);
    const [activeIndex, setActiveIndexValue] = React.useState(-1);
    const [validationMessage, setValidationMessage] = React.useState<string | undefined>();
    const [announcement, setAnnouncement] = React.useState("");
    const debouncedQuery = useDebouncedValue(query, SEARCH_DEBOUNCE_MILLISECONDS);
    const isSearchPending = query !== debouncedQuery || suggestionsLoading;

    const requestSuggestions = React.useCallback(() => {
        if (interactive) {
            onSearchQueryChange?.(debouncedQuery);
        }
    }, [debouncedQuery, interactive, onSearchQueryChange]);

    React.useEffect(() => {
        requestSuggestions();
    }, [requestSuggestions]);

    React.useEffect(() => {
        setSelectedTags(cloneTags(externalTags));
        setQueryValue("");
        setIsOpen(false);
        setActiveIndexValue(-1);
        setValidationMessage(undefined);
    }, [externalRevision, externalTags]);

    React.useEffect(() => {
        setCustomColorValue(toColorInputValue(configuration.defaultTagColor));
    }, [configuration.defaultTagColor]);

    const filteredSuggestions = React.useMemo(
        () => filterTagSuggestions(suggestions, selectedTags, debouncedQuery, MAXIMUM_VISIBLE_SUGGESTIONS),
        [debouncedQuery, selectedTags, suggestions]
    );

    const pickerOptions = React.useMemo<readonly TagPickerOption[]>(() => {
        const nextOptions: TagPickerOption[] = filteredSuggestions.map((tag) => ({
            key: `existing-${tag.id ?? "tag"}-${toTagComparisonKey(tag.name)}`,
            kind: "existing",
            tag,
            label: tag.name,
        }));
        const creationValidation = validateTag(debouncedQuery, selectedTags, configuration);

        if (
            configuration.allowCreate &&
            creationValidation.isValid &&
            !hasExactSuggestionMatch(debouncedQuery, suggestions)
        ) {
            const color = configuration.allowCustomColors
                ? resolveTagColor(customColor, configuration.defaultTagColor)
                : resolveTagColor(configuration.defaultTagColor);
            const tag: Tag = { name: creationValidation.normalizedName, color };
            nextOptions.push({
                key: `create-${toTagComparisonKey(tag.name)}`,
                kind: "create",
                tag,
                label: `Create "${tag.name}"`,
            });
        }

        return nextOptions;
    }, [configuration, customColor, debouncedQuery, filteredSuggestions, selectedTags, suggestions]);

    React.useEffect(() => {
        setActiveIndexValue((currentIndex) => {
            if (pickerOptions.length === 0) {
                return -1;
            }

            return currentIndex < 0 ? 0 : Math.min(currentIndex, pickerOptions.length - 1);
        });
    }, [pickerOptions]);

    const emitTags = React.useCallback(
        (nextTags: readonly Tag[]) => {
            const immutableTags = cloneTags(nextTags);
            setSelectedTags(immutableTags);
            onTagsChange(immutableTags);
        },
        [onTagsChange]
    );

    const addTag = React.useCallback(
        (candidate: Tag) => {
            if (!interactive) {
                return;
            }

            const result = validateTag(candidate.name, selectedTags, configuration);

            if (!result.isValid) {
                setValidationMessage(result.message);
                return;
            }

            const nextTag: Tag = {
                ...(candidate.id === undefined ? {} : { id: candidate.id }),
                name: result.normalizedName,
                color: resolveTagColor(candidate.color, configuration.defaultTagColor),
            };
            emitTags([...selectedTags, nextTag]);
            setQueryValue("");
            setValidationMessage(undefined);
            setIsOpen(false);
            setActiveIndexValue(-1);
            setAnnouncement(`${nextTag.name} added.`);
        },
        [configuration, emitTags, interactive, selectedTags]
    );

    const selectOption = React.useCallback(
        (option: TagPickerOption) => {
            addTag(option.tag);
        },
        [addTag]
    );

    const commitCurrentQuery = React.useCallback(() => {
        const normalizedQuery = normalizeTagName(query);

        if (normalizedQuery.length === 0) {
            return;
        }

        const exactSuggestion = suggestions.find(
            (suggestion) =>
                toTagComparisonKey(suggestion.name) === toTagComparisonKey(normalizedQuery) &&
                !isDuplicateTag(suggestion.name, selectedTags)
        );

        if (exactSuggestion !== undefined) {
            addTag(exactSuggestion);
            return;
        }

        const validation = validateTag(normalizedQuery, selectedTags, configuration);

        if (!validation.isValid) {
            setValidationMessage(validation.message);
            return;
        }

        if (!configuration.allowCreate) {
            const message = "Choose a tag from the available suggestions.";
            setValidationMessage(message);
            return;
        }

        addTag({
            name: validation.normalizedName,
            color: configuration.allowCustomColors ? customColor : configuration.defaultTagColor,
        });
    }, [addTag, configuration, customColor, query, selectedTags, suggestions]);

    const removeTag = React.useCallback(
        (tagToRemove: Tag) => {
            if (!interactive) {
                return;
            }

            const keyToRemove = toTagComparisonKey(tagToRemove.name);
            const nextTags = selectedTags.filter((tag) => toTagComparisonKey(tag.name) !== keyToRemove);

            if (nextTags.length === selectedTags.length) {
                return;
            }

            emitTags(nextTags);
            setValidationMessage(undefined);
            setAnnouncement(`${tagToRemove.name} removed.`);
        },
        [emitTags, interactive, selectedTags]
    );

    const handleInputKeyDown = React.useCallback(
        (event: React.KeyboardEvent<HTMLInputElement>) => {
            if (!interactive) {
                return;
            }

            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                event.preventDefault();
                setIsOpen(true);

                if (pickerOptions.length === 0 || isSearchPending) {
                    return;
                }

                const direction = event.key === "ArrowDown" ? 1 : -1;
                setActiveIndexValue((currentIndex) => {
                    const startingIndex = currentIndex < 0 ? (direction > 0 ? -1 : 0) : currentIndex;
                    return (startingIndex + direction + pickerOptions.length) % pickerOptions.length;
                });
                return;
            }

            if (event.key === "Enter") {
                event.preventDefault();
                const activeOption = !isSearchPending && activeIndex >= 0 ? pickerOptions[activeIndex] : undefined;

                if (activeOption !== undefined) {
                    selectOption(activeOption);
                } else {
                    commitCurrentQuery();
                }

                return;
            }

            if (event.key === "Escape") {
                if (isOpen) {
                    event.preventDefault();
                    setIsOpen(false);
                    setActiveIndexValue(-1);
                }

                return;
            }

            if (event.key === "Backspace" && query.length === 0 && selectedTags.length > 0) {
                const lastTag = selectedTags[selectedTags.length - 1];

                if (lastTag !== undefined) {
                    event.preventDefault();
                    removeTag(lastTag);
                }
            }
        },
        [activeIndex, commitCurrentQuery, interactive, isOpen, isSearchPending, pickerOptions, query.length, removeTag, selectOption, selectedTags]
    );

    const setQuery = React.useCallback((value: string) => {
        setQueryValue(value);
        setValidationMessage(undefined);
        setIsOpen(true);
        setActiveIndexValue(0);
    }, []);

    const setCustomColor = React.useCallback((value: string) => {
        setCustomColorValue(toColorInputValue(value));
    }, []);

    const openSuggestions = React.useCallback(() => {
        setIsOpen(true);
        requestSuggestions();
    }, [requestSuggestions]);

    const closeSuggestions = React.useCallback(() => {
        setIsOpen(false);
        setActiveIndexValue(-1);
    }, []);

    const toggleSuggestions = React.useCallback(() => {
        if (!interactive) {
            return;
        }

        const nextOpen = !isOpen;
        setIsOpen(nextOpen);
        setActiveIndexValue(nextOpen && pickerOptions.length > 0 ? 0 : -1);

        if (nextOpen) {
            requestSuggestions();
        }
    }, [interactive, isOpen, pickerOptions.length, requestSuggestions]);

    const maximumReached = selectedTags.length >= configuration.maximumTags;

    return {
        selectedTags,
        query,
        customColor,
        options: pickerOptions,
        activeIndex,
        isOpen,
        isSearchPending,
        validationMessage,
        announcement,
        maximumReached,
        setQuery,
        setCustomColor,
        setActiveIndex: setActiveIndexValue,
        openSuggestions,
        closeSuggestions,
        toggleSuggestions,
        selectOption,
        removeTag,
        handleInputKeyDown,
    };
}

function cloneTags(tags: readonly Tag[]): readonly Tag[] {
    return Object.freeze(tags.map((tag) => Object.freeze({ ...tag })));
}

function toColorInputValue(color: string): string {
    return resolveTagColor(color).slice(0, 7);
}
