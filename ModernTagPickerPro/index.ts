import * as React from "react";
import { readTagPickerConfiguration } from "./adapters/configuration";
import { parseSuggestionsJson, type SuggestionsParseResult } from "./adapters/suggestions";
import { ModernTagPicker } from "./components/ModernTagPicker";
import type { IInputs, IOutputs } from "./generated/ManifestTypes";
import type { Tag } from "./models/Tag";
import type { TagParseResult } from "./models/TagParseResult";
import {
    DEFAULT_TAG_PICKER_CONFIGURATION,
    type TagPickerConfiguration,
} from "./models/TagPickerConfiguration";
import { TextTagRepository } from "./services/TextTagRepository";

export class ModernTagPickerPro implements ComponentFramework.ReactControl<IInputs, IOutputs> {
    private notifyOutputChanged: () => void = () => undefined;
    private repository = new TextTagRepository({
        defaultTagColor: DEFAULT_TAG_PICKER_CONFIGURATION.defaultTagColor,
    });
    private configuration: TagPickerConfiguration = DEFAULT_TAG_PICKER_CONFIGURATION;
    private parseResult: TagParseResult = this.repository.read(null);
    private suggestionsResult: SuggestionsParseResult = Object.freeze({ tags: Object.freeze([]) });
    private lastContextRawValue: string | null = null;
    private lastSuggestionsRawValue: string | null = null;
    private outputValue: string | undefined;
    private pendingOutput: string | undefined;
    private readonly emittedOutputs = new Set<string>();
    private hasReceivedContextValue = false;
    private hasReceivedSuggestions = false;
    private externalRevision = 0;
    private canChangeValue = false;
    private destroyed = false;

    public init(
        context: ComponentFramework.Context<IInputs>,
        notifyOutputChanged: () => void,
        _state: ComponentFramework.Dictionary
    ): void {
        this.notifyOutputChanged = notifyOutputChanged;
        context.mode.trackContainerResize(true);
    }

    public updateView(context: ComponentFramework.Context<IInputs>): React.ReactElement {
        const nextConfiguration = readTagPickerConfiguration(context.parameters);
        const defaultColorChanged =
            nextConfiguration.defaultTagColor !== this.configuration.defaultTagColor;

        if (!sameConfiguration(this.configuration, nextConfiguration)) {
            this.configuration = nextConfiguration;
        }

        if (defaultColorChanged) {
            this.repository = new TextTagRepository({
                defaultTagColor: this.configuration.defaultTagColor,
            });
        }

        const rawValue = context.parameters.value.raw ?? null;
        const rawValueChanged =
            !this.hasReceivedContextValue || rawValue !== this.lastContextRawValue;
        const isTransientNullWhilePending =
            rawValue === null && this.pendingOutput !== undefined;
        const isLatestAcknowledgement =
            this.pendingOutput !== undefined && rawValue === this.pendingOutput;
        const isStaleAcknowledgement =
            this.pendingOutput !== undefined &&
            rawValue !== null &&
            rawValue !== this.pendingOutput &&
            this.emittedOutputs.has(rawValue);

        if (isLatestAcknowledgement) {
            this.hasReceivedContextValue = true;
            this.lastContextRawValue = rawValue;
            this.pendingOutput = undefined;
            this.emittedOutputs.clear();
            this.outputValue = rawValue ?? undefined;

            if (rawValueChanged || defaultColorChanged) {
                this.parseResult = this.repository.read(rawValue);
                this.externalRevision += 1;
            }
        } else if (rawValueChanged && isStaleAcknowledgement) {
            this.hasReceivedContextValue = true;
            this.lastContextRawValue = rawValue;
            this.emittedOutputs.delete(rawValue);

            if (defaultColorChanged) {
                this.parseResult = this.repository.read(this.pendingOutput);
                this.externalRevision += 1;
            }
        } else if (rawValueChanged && !isTransientNullWhilePending) {
            this.hasReceivedContextValue = true;
            this.lastContextRawValue = rawValue;
            this.pendingOutput = undefined;
            this.emittedOutputs.clear();
            this.outputValue = rawValue ?? undefined;
            this.parseResult = this.repository.read(rawValue);
            this.externalRevision += 1;
        } else if (defaultColorChanged) {
            this.parseResult = this.repository.read(this.pendingOutput ?? rawValue);
            this.externalRevision += 1;
        }

        const suggestionsRawValue = context.parameters.suggestionsJson.raw ?? null;

        if (
            !this.hasReceivedSuggestions ||
            suggestionsRawValue !== this.lastSuggestionsRawValue ||
            defaultColorChanged
        ) {
            this.hasReceivedSuggestions = true;
            this.lastSuggestionsRawValue = suggestionsRawValue;
            this.suggestionsResult = parseSuggestionsJson(
                suggestionsRawValue,
                this.configuration.defaultTagColor
            );
        }

        const security = context.parameters.value.security;
        const masked = security?.readable === false;
        const disabled = context.mode.isControlDisabled || security?.editable === false;
        this.canChangeValue = !this.configuration.readOnly && !disabled && !masked;

        return React.createElement(ModernTagPicker, {
            parseResult: this.parseResult,
            externalRevision: this.externalRevision,
            suggestions: this.suggestionsResult.tags,
            suggestionsMessage: this.suggestionsResult.message,
            configuration: this.configuration,
            readOnly: this.configuration.readOnly,
            disabled,
            masked,
            loading: false,
            allocatedWidth: normalizeAllocatedWidth(context.mode.allocatedWidth),
            onTagsChange: this.handleTagsChange,
        });
    }

    public getOutputs(): IOutputs {
        return this.outputValue === undefined ? {} : { value: this.outputValue };
    }

    public destroy(): void {
        this.destroyed = true;
        this.canChangeValue = false;
        this.notifyOutputChanged = () => undefined;
        this.pendingOutput = undefined;
        this.emittedOutputs.clear();
    }

    private readonly handleTagsChange = (tags: readonly Tag[]): void => {
        if (this.destroyed || !this.canChangeValue) {
            return;
        }

        const serializedValue = this.repository.write(tags);

        if (serializedValue === this.outputValue) {
            return;
        }

        this.pendingOutput = serializedValue;
        this.emittedOutputs.add(serializedValue);
        this.outputValue = serializedValue;
        this.parseResult = this.repository.read(serializedValue);
        this.externalRevision += 1;
        this.notifyOutputChanged();
    };
}

function sameConfiguration(
    first: TagPickerConfiguration,
    second: TagPickerConfiguration
): boolean {
    return (
        first.allowCreate === second.allowCreate &&
        first.allowCustomColors === second.allowCustomColors &&
        first.defaultTagColor === second.defaultTagColor &&
        first.maximumTags === second.maximumTags &&
        first.maximumTagLength === second.maximumTagLength &&
        first.placeholder === second.placeholder &&
        first.readOnly === second.readOnly &&
        first.showTagCount === second.showTagCount &&
        first.ariaLabel === second.ariaLabel
    );
}

function normalizeAllocatedWidth(rawWidth: unknown): number | undefined {
    const numericWidth = typeof rawWidth === "string" ? Number(rawWidth) : rawWidth;

    return typeof numericWidth === "number" && Number.isFinite(numericWidth) && numericWidth > 0
        ? numericWidth
        : undefined;
}
