import { describe, expect, it } from "vitest";
import type { Tag } from "../models/Tag";
import {
    filterTagSuggestions,
    hasExactSuggestionMatch,
} from "../utils/suggestionFiltering";

const suggestions: readonly Tag[] = [
    { id: "1", name: "Urgent" },
    { id: "2", name: "Needs Review" },
    { id: "3", name: "Finance" },
    { id: "4", name: "Οικονομικά" },
    { id: "5", name: " urgent " },
];

describe("suggestion filtering", () => {
    it("matches case-insensitively and preserves source ordering", () => {
        expect(filterTagSuggestions(suggestions, [], "R").map((tag) => tag.name)).toEqual([
            "Urgent",
            "Needs Review",
        ]);
    });

    it("supports Greek and other Unicode search text", () => {
        expect(filterTagSuggestions(suggestions, [], "ΝΟΜ").map((tag) => tag.name)).toEqual([
            "Οικονομικά",
        ]);
    });

    it("excludes selected tags and duplicate suggestions", () => {
        const result = filterTagSuggestions(suggestions, [{ name: "finance" }], "");

        expect(result.map((tag) => tag.name)).toEqual([
            "Urgent",
            "Needs Review",
            "Οικονομικά",
        ]);
    });

    it("honours a result limit without mutating source arrays", () => {
        const sourceSnapshot = JSON.stringify(suggestions);
        const result = filterTagSuggestions(suggestions, [], "", 2);

        expect(result).toHaveLength(2);
        expect(Object.isFrozen(result)).toBe(true);
        expect(JSON.stringify(suggestions)).toBe(sourceSnapshot);
    });

    it("keeps an exact match visible ahead of a capped partial-match list", () => {
        const longList: readonly Tag[] = [
            ...Array.from({ length: 55 }, (_value, index) => ({ name: `Alpha ${index}` })),
            { name: "Alpha" },
        ];
        const result = filterTagSuggestions(longList, [], "alpha", 50);

        expect(result).toHaveLength(50);
        expect(result[0]?.name).toBe("Alpha");
    });

    it("detects exact normalized matches for create-option decisions", () => {
        expect(hasExactSuggestionMatch(" needs   review ", suggestions)).toBe(true);
        expect(hasExactSuggestionMatch("Review", suggestions)).toBe(false);
        expect(hasExactSuggestionMatch("   ", suggestions)).toBe(false);
    });
});
