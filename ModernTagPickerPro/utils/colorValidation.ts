export const FALLBACK_TAG_COLOR = "#0F6CBD";

const CSS_HEX_COLOR = /^#(?:[\dA-F]{3}|[\dA-F]{6})$/iu;

interface RgbColor {
    readonly red: number;
    readonly green: number;
    readonly blue: number;
}

export function isValidHexColor(color: unknown): color is string {
    return typeof color === "string" && CSS_HEX_COLOR.test(color.trim());
}

/** Returns an expanded, uppercase CSS hex colour, or undefined when invalid. */
export function normalizeHexColor(color: unknown): string | undefined {
    if (!isValidHexColor(color)) {
        return undefined;
    }

    const digits = color.trim().slice(1).toUpperCase();

    if (digits.length === 3) {
        return `#${Array.from(digits, (digit) => `${digit}${digit}`).join("")}`;
    }

    return `#${digits}`;
}

/** Uses the configured default, then the built-in fallback, for invalid input. */
export function resolveTagColor(
    color: unknown,
    defaultColor: unknown = FALLBACK_TAG_COLOR
): string {
    return normalizeHexColor(color) ?? normalizeHexColor(defaultColor) ?? FALLBACK_TAG_COLOR;
}

/**
 * Calculates WCAG contrast for the opaque colours accepted by the control.
 */
export function getContrastRatio(foreground: unknown, background: unknown): number | undefined {
    const foregroundColor = parseHexColor(foreground);
    const backgroundColor = parseHexColor(background);

    if (foregroundColor === undefined || backgroundColor === undefined) {
        return undefined;
    }

    const foregroundLuminance = getRelativeLuminance(foregroundColor);
    const backgroundLuminance = getRelativeLuminance(backgroundColor);
    const lighter = Math.max(foregroundLuminance, backgroundLuminance);
    const darker = Math.min(foregroundLuminance, backgroundLuminance);

    return (lighter + 0.05) / (darker + 0.05);
}

/** Picks whichever of the two supplied text colours has greater contrast. */
export function getReadableTextColor(
    background: unknown,
    lightText: unknown = "#FFFFFF",
    darkText: unknown = "#000000"
): string {
    const safeBackground = resolveTagColor(background);
    const safeLightText = resolveTextColor(lightText, "#FFFFFF");
    const safeDarkText = resolveTextColor(darkText, "#000000");
    const lightContrast = getContrastRatio(safeLightText, safeBackground) ?? 0;
    const darkContrast = getContrastRatio(safeDarkText, safeBackground) ?? 0;

    return lightContrast >= darkContrast ? safeLightText : safeDarkText;
}

function resolveTextColor(color: unknown, fallback: string): string {
    return normalizeHexColor(color) ?? fallback;
}

function parseHexColor(color: unknown): RgbColor | undefined {
    const normalizedColor = normalizeHexColor(color);

    if (normalizedColor === undefined) {
        return undefined;
    }

    const digits = normalizedColor.slice(1);

    return {
        red: Number.parseInt(digits.slice(0, 2), 16),
        green: Number.parseInt(digits.slice(2, 4), 16),
        blue: Number.parseInt(digits.slice(4, 6), 16),
    };
}

function getRelativeLuminance(color: RgbColor): number {
    const channels = [color.red, color.green, color.blue].map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    const [red = 0, green = 0, blue = 0] = channels;

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
