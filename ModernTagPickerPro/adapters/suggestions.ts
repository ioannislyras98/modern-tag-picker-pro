import type { Tag } from "../models/Tag";
import { isValidHexColor, resolveTagColor } from "../utils/colorValidation";
import { normalizeTagName, toTagComparisonKey } from "../utils/tagNormalization";

export interface SuggestionsParseResult {
    readonly tags: readonly Tag[];
    readonly message?: string;
}

export function parseSuggestionsJson(rawValue: string | null, defaultTagColor: string): SuggestionsParseResult {
    if (rawValue === null || rawValue.trim().length === 0) {
        return Object.freeze({ tags: Object.freeze([]) });
    }

    let parsedValue: unknown;

    try {
        parsedValue = JSON.parse(rawValue);
    } catch {
        return createInvalidResult("Suggestions JSON is malformed. No suggestions are available until the configuration is corrected.");
    }

    if (!Array.isArray(parsedValue)) {
        return createInvalidResult("Suggestions JSON must be an array of tag objects.");
    }

    const tags: Tag[] = [];
    const names = new Set<string>();
    let ignoredItems = 0;
    let replacedColors = 0;

    for (const item of parsedValue) {
        if (!isRecord(item) || typeof item.name !== "string") {
            ignoredItems += 1;
            continue;
        }

        const name = normalizeTagName(item.name);
        const comparisonKey = toTagComparisonKey(name);

        if (name.length === 0 || names.has(comparisonKey)) {
            ignoredItems += 1;
            continue;
        }

        names.add(comparisonKey);
        const id = typeof item.id === "string" && item.id.trim().length > 0 ? item.id.trim() : undefined;
        const suppliedColor = item.color;
        const hasInvalidColor = suppliedColor !== undefined && !isValidHexColor(suppliedColor);

        if (hasInvalidColor) {
            replacedColors += 1;
        }

        const tag: Tag = {
            ...(id === undefined ? {} : { id }),
            name,
            ...(suppliedColor === undefined
                ? {}
                : { color: resolveTagColor(suppliedColor, defaultTagColor) }),
        };
        tags.push(Object.freeze(tag));
    }

    const messages: string[] = [];

    if (ignoredItems > 0) {
        messages.push(`${ignoredItems} invalid or duplicate suggestion${ignoredItems === 1 ? " was" : "s were"} ignored.`);
    }

    if (replacedColors > 0) {
        messages.push(`${replacedColors} invalid suggestion colour${replacedColors === 1 ? " was" : "s were"} replaced with the default.`);
    }

    return Object.freeze({
        tags: Object.freeze(tags),
        ...(messages.length === 0 ? {} : { message: messages.join(" ") }),
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createInvalidResult(message: string): SuggestionsParseResult {
    return Object.freeze({ tags: Object.freeze([]), message });
}
