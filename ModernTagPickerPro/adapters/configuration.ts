import type { IInputs } from "../generated/ManifestTypes";
import {
    DEFAULT_TAG_PICKER_CONFIGURATION,
    type TagPickerConfiguration,
} from "../models/TagPickerConfiguration";
import { resolveTagColor } from "../utils/colorValidation";

const MINIMUM_TAGS = 1;
const MAXIMUM_TAGS = 100;
const MINIMUM_TAG_LENGTH = 1;
const MAXIMUM_TAG_LENGTH = 250;

export function readTagPickerConfiguration(parameters: IInputs): TagPickerConfiguration {
    const defaultTagColor = resolveTagColor(
        parameters.defaultTagColor.raw,
        DEFAULT_TAG_PICKER_CONFIGURATION.defaultTagColor
    );

    return Object.freeze({
        allowCreate: readBoolean(parameters.allowCreate.raw, DEFAULT_TAG_PICKER_CONFIGURATION.allowCreate),
        allowCustomColors: readBoolean(
            parameters.allowCustomColors.raw,
            DEFAULT_TAG_PICKER_CONFIGURATION.allowCustomColors
        ),
        defaultTagColor,
        maximumTags: readWholeNumber(
            parameters.maximumTags.raw,
            DEFAULT_TAG_PICKER_CONFIGURATION.maximumTags,
            MINIMUM_TAGS,
            MAXIMUM_TAGS
        ),
        maximumTagLength: readWholeNumber(
            parameters.maximumTagLength.raw,
            DEFAULT_TAG_PICKER_CONFIGURATION.maximumTagLength,
            MINIMUM_TAG_LENGTH,
            MAXIMUM_TAG_LENGTH
        ),
        placeholder: readText(parameters.placeholder.raw, DEFAULT_TAG_PICKER_CONFIGURATION.placeholder),
        readOnly: readBoolean(parameters.readOnly.raw, DEFAULT_TAG_PICKER_CONFIGURATION.readOnly),
        showTagCount: readBoolean(parameters.showTagCount.raw, DEFAULT_TAG_PICKER_CONFIGURATION.showTagCount),
        ariaLabel: readText(parameters.ariaLabel.raw, DEFAULT_TAG_PICKER_CONFIGURATION.ariaLabel),
    });
}

function readBoolean(rawValue: boolean | null, fallback: boolean): boolean {
    return rawValue ?? fallback;
}

function readWholeNumber(rawValue: number | null, fallback: number, minimum: number, maximum: number): number {
    if (rawValue === null || !Number.isFinite(rawValue)) {
        return fallback;
    }

    return Math.min(maximum, Math.max(minimum, Math.floor(rawValue)));
}

function readText(rawValue: string | null, fallback: string): string {
    const normalizedValue = rawValue?.trim();
    return normalizedValue === undefined || normalizedValue.length === 0 ? fallback : normalizedValue;
}
