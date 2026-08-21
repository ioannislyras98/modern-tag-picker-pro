import type { Tag } from "../models/Tag";
import { toTagComparisonKey } from "./tagNormalization";

export function findDuplicateTag(name: string, tags: readonly Tag[]): Tag | undefined {
    const comparisonKey = toTagComparisonKey(name);

    if (comparisonKey.length === 0) {
        return undefined;
    }

    return tags.find((tag) => toTagComparisonKey(tag.name) === comparisonKey);
}

export function isDuplicateTag(name: string, tags: readonly Tag[]): boolean {
    return findDuplicateTag(name, tags) !== undefined;
}

/** Keeps the first occurrence and preserves the caller's ordering. */
export function deduplicateTags(tags: readonly Tag[]): readonly Tag[] {
    const seen = new Set<string>();
    const uniqueTags: Tag[] = [];

    for (const tag of tags) {
        const comparisonKey = toTagComparisonKey(tag.name);

        if (comparisonKey.length === 0 || seen.has(comparisonKey)) {
            continue;
        }

        seen.add(comparisonKey);
        uniqueTags.push(tag);
    }

    return Object.freeze(uniqueTags);
}
