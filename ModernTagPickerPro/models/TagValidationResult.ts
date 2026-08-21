export type TagValidationErrorCode =
    | "EMPTY_TAG"
    | "DUPLICATE_TAG"
    | "MAXIMUM_LENGTH_EXCEEDED"
    | "MAXIMUM_TAGS_REACHED";

export interface ValidTagValidationResult {
    readonly isValid: true;
    readonly normalizedName: string;
    readonly characterCount: number;
}

export interface InvalidTagValidationResult {
    readonly isValid: false;
    readonly normalizedName?: string;
    readonly characterCount: number;
    readonly errorCode: TagValidationErrorCode;
    readonly message: string;
}

export type TagValidationResult = ValidTagValidationResult | InvalidTagValidationResult;
