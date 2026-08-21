import type { Tag } from "../models/Tag";
import { normalizeTagName, toTagComparisonKey } from "./tagNormalization";

export function filterTagSuggestions(
    suggestions: readonly Tag[],
    selectedTags: readonly Tag[],
    query: string,
    maximumResults: number = Number.POSITIVE_INFINITY
): readonly Tag[] {
    const resultLimit = normalizeResultLimit(maximumResults);

    if (resultLimit === 0) {
        return Object.freeze([]);
    }

    const queryKey = toTagComparisonKey(query);
    const excludedKeys = new Set(selectedTags.map((tag) => toTagComparisonKey(tag.name)));
    const includedKeys = new Set<string>();
    const exactMatches: Tag[] = [];
    const partialMatches: Tag[] = [];

    for (const suggestion of suggestions) {
        const normalizedName = normalizeTagName(suggestion.name);
        const comparisonKey = toTagComparisonKey(normalizedName);

        if (
            comparisonKey.length === 0 ||
            excludedKeys.has(comparisonKey) ||
            includedKeys.has(comparisonKey) ||
            (queryKey.length > 0 && !comparisonKey.includes(queryKey))
        ) {
            continue;
        }

        includedKeys.add(comparisonKey);
        if (queryKey.length > 0 && comparisonKey === queryKey) {
            exactMatches.push(suggestion);
        } else {
            partialMatches.push(suggestion);
        }
    }

    return Object.freeze([...exactMatches, ...partialMatches].slice(0, resultLimit));
}

export function hasExactSuggestionMatch(query: string, suggestions: readonly Tag[]): boolean {
    const queryKey = toTagComparisonKey(query);

    return (
        queryKey.length > 0 &&
        suggestions.some((suggestion) => toTagComparisonKey(suggestion.name) === queryKey)
    );
}

function normalizeResultLimit(maximumResults: number): number {
    if (maximumResults === Number.POSITIVE_INFINITY) {
        return maximumResults;
    }

    if (!Number.isFinite(maximumResults) || maximumResults <= 0) {
        return 0;
    }

    return Math.floor(maximumResults);
}
