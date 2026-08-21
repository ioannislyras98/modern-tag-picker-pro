import { describe, expect, it } from "vitest";
import type { Tag } from "../models/Tag";
import { validateTag, type TagValidationLimits } from "../utils/tagValidation";

const defaultLimits: TagValidationLimits = {
    maximumTagLength: 20,
    maximumTags: 3,
};

describe("tag validation", () => {
    it("rejects an empty normalized name", () => {
        expect(validateTag(" \t\n ", [], defaultLimits)).toMatchObject({
            isValid: false,
            errorCode: "EMPTY_TAG",
            characterCount: 0,
        });
    });

    it("returns the normalized name for a valid Unicode tag", () => {
        expect(validateTag("  Νέο   θέμα  ", [], defaultLimits)).toEqual({
            isValid: true,
            normalizedName: "Νέο θέμα",
            characterCount: 8,
        });
    });

    it("rejects case-insensitive duplicates", () => {
        const selected: readonly Tag[] = [{ name: "Needs Review" }];

        expect(validateTag(" needs   review ", selected, defaultLimits)).toMatchObject({
            isValid: false,
            errorCode: "DUPLICATE_TAG",
            normalizedName: "needs review",
        });
    });

    it("enforces the maximum length using Unicode code points", () => {
        expect(
            validateTag("😀😀😀", [], { maximumTagLength: 2, maximumTags: 3 })
        ).toMatchObject({
            isValid: false,
            errorCode: "MAXIMUM_LENGTH_EXCEEDED",
            characterCount: 3,
        });
    });

    it("enforces the maximum selected-tag count", () => {
        const selected: readonly Tag[] = [{ name: "One" }, { name: "Two" }];

        expect(
            validateTag("Three", selected, { maximumTagLength: 20, maximumTags: 2 })
        ).toMatchObject({
            isValid: false,
            errorCode: "MAXIMUM_TAGS_REACHED",
        });
    });

    it("reports a duplicate before a reached count limit", () => {
        const selected: readonly Tag[] = [{ name: "One" }];

        expect(validateTag("one", selected, { maximumTagLength: 20, maximumTags: 1 })).toMatchObject({
            isValid: false,
            errorCode: "DUPLICATE_TAG",
        });
    });
});
