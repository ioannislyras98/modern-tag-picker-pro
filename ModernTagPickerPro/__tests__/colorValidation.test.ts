import { describe, expect, it } from "vitest";
import {
    getContrastRatio,
    getReadableTextColor,
    isValidHexColor,
    normalizeHexColor,
    resolveTagColor,
} from "../utils/colorValidation";

describe("hex colour validation", () => {
    it.each(["#fff", "#0078d4"])('accepts opaque CSS hex colour "%s"', (color) => {
        expect(isValidHexColor(color)).toBe(true);
    });

    it.each(["red", "0078D4", "#12", "#FFFF", "#0078D4FF", "#GGGGGG", "#12345", null, undefined])(
        'rejects invalid colour "%s"',
        (color) => {
            expect(isValidHexColor(color)).toBe(false);
        }
    );

    it("normalizes shorthand and letter casing", () => {
        expect(normalizeHexColor(" #aBc ")).toBe("#AABBCC");
        expect(normalizeHexColor("#abcd")).toBeUndefined();
    });

    it("uses the configured default and then the safe built-in fallback", () => {
        expect(resolveTagColor("invalid", "#123")).toBe("#112233");
        expect(resolveTagColor("invalid", "also-invalid")).toBe("#0F6CBD");
    });
});

describe("colour contrast", () => {
    it("calculates the WCAG black/white contrast ratio", () => {
        expect(getContrastRatio("#000", "#fff")).toBeCloseTo(21, 5);
        expect(getContrastRatio("invalid", "#fff")).toBeUndefined();
    });

    it("selects a readable light or dark text colour", () => {
        expect(getReadableTextColor("#000000")).toBe("#FFFFFF");
        expect(getReadableTextColor("#FFFFFF")).toBe("#000000");
    });
});
