export interface TagPickerConfiguration {
    readonly allowCreate: boolean;
    readonly allowCustomColors: boolean;
    readonly defaultTagColor: string;
    readonly maximumTags: number;
    readonly maximumTagLength: number;
    readonly placeholder: string;
    readonly readOnly: boolean;
    readonly showTagCount: boolean;
    readonly ariaLabel: string;
}

export const DEFAULT_TAG_PICKER_CONFIGURATION: Readonly<TagPickerConfiguration> = Object.freeze({
    allowCreate: true,
    allowCustomColors: false,
    defaultTagColor: "#0F6CBD",
    maximumTags: 20,
    maximumTagLength: 50,
    placeholder: "Add a tag",
    readOnly: false,
    showTagCount: true,
    ariaLabel: "Tags",
});
