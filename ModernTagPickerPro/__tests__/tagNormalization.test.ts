import { describe, expect, it } from "vitest";
import type { Tag } from "../models/Tag";
import {
    areTagNamesEqual,
    countTagCharacters,
    normalizeTagName,
    toTagComparisonKey,
} from "../utils/tagNormalization";
import {
    deduplicateTags,
    findDuplicateTag,
    isDuplicateTag,
} from "../utils/duplicateDetection";

describe("tag normalization", () => {
    it("trims and collapses repeated Unicode whitespace", () => {
        expect(normalizeTagName(" \t Needs\u00A0\u00A0Review \n ")).toBe("Needs Review");
    });

    it("preserves Unicode display text", () => {
        expect(normalizeTagName("  Επείγον   θέμα  ")).toBe("Επείγον θέμα");
    });

    it("builds case-insensitive compatibility keys without changing display names", () => {
        expect(toTagComparisonKey("urgent")).toBe(toTagComparisonKey("URGENT"));
        expect(toTagComparisonKey("ΟΣ")).toBe(toTagComparisonKey("ος"));
        expect(toTagComparisonKey("Ｆｉｎａｎｃｅ")).toBe(toTagComparisonKey("finance"));
        expect(areTagNamesEqual("  Needs   Review ", "needs review")).toBe(true);
    });

    it("counts Unicode code points rather than UTF-16 code units", () => {
        expect(countTagCharacters("A😀Ω")).toBe(3);
    });
});

describe("duplicate detection", () => {
    const tags: readonly Tag[] = [
        { name: "Urgent", color: "#D13438" },
        { name: "Ελλάδα" },
    ];

    it("finds duplicates case-insensitively after whitespace normalization", () => {
        expect(isDuplicateTag(" urgent ", tags)).toBe(true);
        expect(findDuplicateTag("ελλάδα", tags)).toBe(tags[1]);
        expect(isDuplicateTag("Finance", tags)).toBe(false);
    });

    it("keeps the first duplicate without mutating the input", () => {
        const input = Object.freeze([
            Object.freeze({ name: "Urgent" }),
            Object.freeze({ name: " urgent " }),
            Object.freeze({ name: "Finance" }),
        ]);

        const result = deduplicateTags(input);

        expect(result.map((tag) => tag.name)).toEqual(["Urgent", "Finance"]);
        expect(input).toHaveLength(3);
        expect(Object.isFrozen(result)).toBe(true);
    });
});
