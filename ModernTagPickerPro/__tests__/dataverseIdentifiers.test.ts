import { describe, expect, it } from "vitest";
import {
    escapeODataStringLiteral,
    normalizeDataverseGuid,
} from "../utils/dataverseIdentifiers";

describe("Dataverse identifier helpers", () => {
    it("removes GUID braces, whitespace, and letter casing", () => {
        expect(normalizeDataverseGuid(" {ABCDEF12-3456-7890-ABCD-EF1234567890} ")).toBe(
            "abcdef12-3456-7890-abcd-ef1234567890"
        );
    });

    it("rejects values that are not complete GUIDs", () => {
        expect(() => normalizeDataverseGuid("abcdef12")).toThrow("not a valid Dataverse GUID");
        expect(() => normalizeDataverseGuid("{abcdef12-3456-7890-abcd-ef1234567890"))
            .toThrow("not a valid Dataverse GUID");
    });

    it("escapes every apostrophe in an OData string literal", () => {
        expect(escapeODataStringLiteral("O'Brien's")).toBe("O''Brien''s");
    });
});
