import { Tag } from "./Tag";

export type TagParseStatus = "empty" | "json" | "legacy" | "malformed";

export type TagParseErrorCode = "INVALID_JSON" | "INVALID_JSON_SHAPE" | "INVALID_TAG";

export type TagParseIssueCode =
    | "DUPLICATE_TAG_IGNORED"
    | "EMPTY_LEGACY_ENTRY_IGNORED"
    | "INVALID_COLOR_REPLACED"
    | "INVALID_ID_IGNORED"
    | "LEGACY_STRING_ITEM_CONVERTED";

export interface TagParseIssue {
    readonly code: TagParseIssueCode;
    readonly message: string;
    readonly index?: number;
}

interface TagParseResultBase {
    /** The exact bound value. It is retained so an untouched value is never rewritten. */
    readonly rawValue: string | null;
    readonly tags: readonly Tag[];
    readonly issues: readonly TagParseIssue[];
}

export interface SuccessfulTagParseResult extends TagParseResultBase {
    readonly isValid: true;
    readonly status: Exclude<TagParseStatus, "malformed">;
}

export interface MalformedTagParseResult extends TagParseResultBase {
    readonly isValid: false;
    readonly status: "malformed";
    readonly errorCode: TagParseErrorCode;
    readonly message: string;
}

export type TagParseResult = SuccessfulTagParseResult | MalformedTagParseResult;

export interface TagParsingOptions {
    readonly defaultTagColor?: string;
}
