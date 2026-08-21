const REPEATED_WHITESPACE = /\s+/gu;

/** Trims a name and collapses all runs of Unicode whitespace to one ASCII space. */
export function normalizeTagName(name: string): string {
    return name.trim().replace(REPEATED_WHITESPACE, " ");
}

/**
 * Builds a locale-independent key for matching only. The display name is never
 * compatibility-normalized or case-converted.
 */
export function toTagComparisonKey(name: string): string {
    return normalizeTagName(name).normalize("NFKC").toUpperCase();
}

export function areTagNamesEqual(first: string, second: string): boolean {
    return toTagComparisonKey(first) === toTagComparisonKey(second);
}

/** Counts Unicode code points instead of UTF-16 code units. */
export function countTagCharacters(name: string): number {
    return Array.from(name).length;
}
