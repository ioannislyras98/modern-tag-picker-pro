import {
    DEFAULT_TAG_PICKER_CONFIGURATION,
    type TagPickerConfiguration,
} from "../models/TagPickerConfiguration";
import type { Tag } from "../models/Tag";
import type { TagValidationResult } from "../models/TagValidationResult";
import { isDuplicateTag } from "./duplicateDetection";
import { countTagCharacters, normalizeTagName } from "./tagNormalization";

export type TagValidationLimits = Pick<
    TagPickerConfiguration,
    "maximumTagLength" | "maximumTags"
>;

export function validateTag(
    candidateName: string,
    selectedTags: readonly Tag[],
    limits: TagValidationLimits
): TagValidationResult {
    const normalizedName = normalizeTagName(candidateName);
    const characterCount = countTagCharacters(normalizedName);
    const maximumTagLength = toNonNegativeInteger(
        limits.maximumTagLength,
        DEFAULT_TAG_PICKER_CONFIGURATION.maximumTagLength
    );
    const maximumTags = toNonNegativeInteger(
        limits.maximumTags,
        DEFAULT_TAG_PICKER_CONFIGURATION.maximumTags
    );

    if (characterCount === 0) {
        return Object.freeze({
            isValid: false,
            characterCount,
            errorCode: "EMPTY_TAG",
            message: "Enter a tag name.",
        });
    }

    if (characterCount > maximumTagLength) {
        return Object.freeze({
            isValid: false,
            normalizedName,
            characterCount,
            errorCode: "MAXIMUM_LENGTH_EXCEEDED",
            message: `Tag names cannot exceed ${maximumTagLength} characters.`,
        });
    }

    if (isDuplicateTag(normalizedName, selectedTags)) {
        return Object.freeze({
            isValid: false,
            normalizedName,
            characterCount,
            errorCode: "DUPLICATE_TAG",
            message: `The tag "${normalizedName}" is already selected.`,
        });
    }

    if (selectedTags.length >= maximumTags) {
        return Object.freeze({
            isValid: false,
            normalizedName,
            characterCount,
            errorCode: "MAXIMUM_TAGS_REACHED",
            message: `You can select up to ${maximumTags} tags.`,
        });
    }

    return Object.freeze({ isValid: true, normalizedName, characterCount });
}

function toNonNegativeInteger(value: number, fallback: number): number {
    return Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}
