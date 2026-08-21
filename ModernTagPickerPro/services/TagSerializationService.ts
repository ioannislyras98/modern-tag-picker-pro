import type { Tag } from "../models/Tag";
import type {
    TagParseErrorCode,
    TagParseIssue,
    TagParseResult,
    TagParsingOptions,
    TagParseStatus,
} from "../models/TagParseResult";
import { normalizeHexColor, resolveTagColor } from "../utils/colorValidation";
import { normalizeTagName, toTagComparisonKey } from "../utils/tagNormalization";

export type TagSerializationOptions = TagParsingOptions;

export type TagSerializationErrorCode = "EMPTY_TAG" | "DUPLICATE_TAG" | "INVALID_TAG";

export class TagSerializationError extends Error {
    public readonly code: TagSerializationErrorCode;
    public readonly index: number;

    public constructor(code: TagSerializationErrorCode, message: string, index: number) {
        super(message);
        this.name = "TagSerializationError";
        this.code = code;
        this.index = index;
    }
}

interface SerializableTag {
    readonly name: string;
    readonly color?: string;
    readonly id?: string;
}

export function parseStoredTags(
    rawValue: string | null | undefined,
    options: TagParsingOptions = {}
): TagParseResult {
    const preservedRawValue = rawValue ?? null;

    if (rawValue === null || rawValue === undefined || rawValue.trim().length === 0) {
        return createSuccessfulResult("empty", preservedRawValue, [], []);
    }

    const trimmedValue = rawValue.trim();
    let parsedValue: unknown;

    try {
        parsedValue = JSON.parse(trimmedValue) as unknown;
    } catch {
        if (looksLikeJson(trimmedValue)) {
            return createMalformedResult(
                preservedRawValue,
                "INVALID_JSON",
                "The stored tag value is not valid JSON. The original value has been preserved."
            );
        }

        return parseLegacyValue(rawValue, trimmedValue);
    }

    if (!Array.isArray(parsedValue)) {
        return createMalformedResult(
            preservedRawValue,
            "INVALID_JSON_SHAPE",
            "The stored tag value must be a JSON array. The original value has been preserved."
        );
    }

    return parseJsonArray(rawValue, parsedValue, options);
}

export function serializeTags(
    tags: readonly Tag[],
    options: TagSerializationOptions = {}
): string {
    const serializedTags: SerializableTag[] = [];
    const seenNames = new Set<string>();

    tags.forEach((tag, index) => {
        if (!isRecord(tag) || typeof tag.name !== "string") {
            throw new TagSerializationError("INVALID_TAG", `Tag at index ${index} is invalid.`, index);
        }

        const normalizedName = normalizeTagName(tag.name);

        if (normalizedName.length === 0) {
            throw new TagSerializationError(
                "EMPTY_TAG",
                `Tag at index ${index} has an empty name.`,
                index
            );
        }

        const comparisonKey = toTagComparisonKey(normalizedName);

        if (seenNames.has(comparisonKey)) {
            throw new TagSerializationError(
                "DUPLICATE_TAG",
                `Tag at index ${index} duplicates an earlier tag.`,
                index
            );
        }

        seenNames.add(comparisonKey);
        const serializedTag: { name: string; color?: string; id?: string } = {
            name: normalizedName,
        };

        if (tag.color !== undefined) {
            serializedTag.color =
                normalizeHexColor(tag.color) ?? resolveTagColor(undefined, options.defaultTagColor);
        }

        if (tag.id !== undefined && tag.id.trim().length > 0) {
            serializedTag.id = tag.id.trim();
        }

        serializedTags.push(serializedTag);
    });

    return JSON.stringify(serializedTags);
}

export class TagSerializationService {
    private readonly options: Readonly<TagSerializationOptions>;

    public constructor(options: TagSerializationOptions = {}) {
        this.options = Object.freeze({ ...options });
    }

    public parse(rawValue: string | null | undefined): TagParseResult {
        return parseStoredTags(rawValue, this.options);
    }

    public serialize(tags: readonly Tag[]): string {
        return serializeTags(tags, this.options);
    }

    /** Returns the exact source text until an explicit user edit has occurred. */
    public getOutputValue(
        previous: TagParseResult,
        tags: readonly Tag[],
        hasUserChanges: boolean
    ): string | null {
        return hasUserChanges ? this.serialize(tags) : previous.rawValue;
    }
}

function parseJsonArray(
    rawValue: string,
    values: readonly unknown[],
    options: TagParsingOptions
): TagParseResult {
    const tags: Tag[] = [];
    const issues: TagParseIssue[] = [];
    const seenNames = new Set<string>();

    for (let index = 0; index < values.length; index += 1) {
        const value = values[index];
        const parsedTag = parseJsonTag(value, index, options, issues);

        if (parsedTag === undefined) {
            return createMalformedResult(
                rawValue,
                "INVALID_TAG",
                `The stored tag at index ${index} is invalid. The original value has been preserved.`,
                issues
            );
        }

        const comparisonKey = toTagComparisonKey(parsedTag.name);

        if (seenNames.has(comparisonKey)) {
            issues.push({
                code: "DUPLICATE_TAG_IGNORED",
                index,
                message: `Duplicate tag at index ${index} was ignored.`,
            });
            continue;
        }

        seenNames.add(comparisonKey);
        tags.push(parsedTag);
    }

    return createSuccessfulResult("json", rawValue, tags, issues);
}

function parseJsonTag(
    value: unknown,
    index: number,
    options: TagParsingOptions,
    issues: TagParseIssue[]
): Tag | undefined {
    let name: string;
    let colorValue: unknown;
    let hasColor = false;
    let id: string | undefined;

    if (typeof value === "string") {
        name = value;
        issues.push({
            code: "LEGACY_STRING_ITEM_CONVERTED",
            index,
            message: `String tag at index ${index} was converted to the current format.`,
        });
    } else if (isRecord(value) && typeof value.name === "string") {
        name = value.name;
        hasColor = Object.prototype.hasOwnProperty.call(value, "color");
        colorValue = value.color;

        if (Object.prototype.hasOwnProperty.call(value, "id") && value.id !== undefined) {
            if (typeof value.id === "string" && value.id.trim().length > 0) {
                id = value.id.trim();
            } else {
                issues.push({
                    code: "INVALID_ID_IGNORED",
                    index,
                    message: `Invalid tag id at index ${index} was ignored.`,
                });
            }
        }
    } else {
        return undefined;
    }

    const normalizedName = normalizeTagName(name);

    if (normalizedName.length === 0) {
        return undefined;
    }

    const tag: { name: string; color?: string; id?: string } = { name: normalizedName };

    if (hasColor) {
        const normalizedColor = normalizeHexColor(colorValue);
        tag.color = normalizedColor ?? resolveTagColor(undefined, options.defaultTagColor);

        if (normalizedColor === undefined) {
            issues.push({
                code: "INVALID_COLOR_REPLACED",
                index,
                message: `Invalid tag colour at index ${index} was replaced with the default.`,
            });
        }
    }

    if (id !== undefined) {
        tag.id = id;
    }

    return tag;
}

function parseLegacyValue(rawValue: string, value: string): TagParseResult {
    const tags: Tag[] = [];
    const issues: TagParseIssue[] = [];
    const seenNames = new Set<string>();

    value.split(",").forEach((part, index) => {
        const normalizedName = normalizeTagName(part);

        if (normalizedName.length === 0) {
            issues.push({
                code: "EMPTY_LEGACY_ENTRY_IGNORED",
                index,
                message: `Empty legacy tag at index ${index} was ignored.`,
            });
            return;
        }

        const comparisonKey = toTagComparisonKey(normalizedName);

        if (seenNames.has(comparisonKey)) {
            issues.push({
                code: "DUPLICATE_TAG_IGNORED",
                index,
                message: `Duplicate legacy tag at index ${index} was ignored.`,
            });
            return;
        }

        seenNames.add(comparisonKey);
        tags.push({ name: normalizedName });
    });

    if (tags.length === 0) {
        return createMalformedResult(
            rawValue,
            "INVALID_TAG",
            "The legacy tag value contains no valid tags. The original value has been preserved.",
            issues
        );
    }

    return createSuccessfulResult("legacy", rawValue, tags, issues);
}

function looksLikeJson(value: string): boolean {
    return value.startsWith("[") || value.startsWith("{") || value.startsWith('"');
}

function createSuccessfulResult(
    status: Exclude<TagParseStatus, "malformed">,
    rawValue: string | null,
    tags: readonly Tag[],
    issues: readonly TagParseIssue[]
): TagParseResult {
    return Object.freeze({
        isValid: true,
        status,
        rawValue,
        tags: freezeTags(tags),
        issues: freezeIssues(issues),
    });
}

function createMalformedResult(
    rawValue: string | null,
    errorCode: TagParseErrorCode,
    message: string,
    issues: readonly TagParseIssue[] = []
): TagParseResult {
    return Object.freeze({
        isValid: false,
        status: "malformed",
        rawValue,
        tags: Object.freeze([]),
        issues: freezeIssues(issues),
        errorCode,
        message,
    });
}

function freezeTags(tags: readonly Tag[]): readonly Tag[] {
    return Object.freeze(
        tags.map((tag) =>
            Object.freeze({
                ...(tag.id === undefined ? {} : { id: tag.id }),
                name: tag.name,
                ...(tag.color === undefined ? {} : { color: tag.color }),
            })
        )
    );
}

function freezeIssues(issues: readonly TagParseIssue[]): readonly TagParseIssue[] {
    return Object.freeze(issues.map((issue) => Object.freeze({ ...issue })));
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
