import * as React from "react";
import { readTagPickerConfiguration } from "./adapters/configuration";
import { parseRelationalTagConfiguration } from "./adapters/relationalConfiguration";
import { parseSuggestionsJson, type SuggestionsParseResult } from "./adapters/suggestions";
import { ModernTagPicker } from "./components/ModernTagPicker";
import { RelationalTagPicker } from "./components/RelationalTagPicker";
import type { IInputs, IOutputs } from "./generated/ManifestTypes";
import type { Tag } from "./models/Tag";
import type { TagParseResult } from "./models/TagParseResult";
import {
    DEFAULT_TAG_PICKER_CONFIGURATION,
    type TagPickerConfiguration,
} from "./models/TagPickerConfiguration";
import { DataverseTagRepository } from "./services/DataverseTagRepository";
import { TextTagRepository } from "./services/TextTagRepository";
import { normalizeDataverseGuid } from "./utils/dataverseIdentifiers";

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
    private relationalModeActive = false;
    private relationalRepository: DataverseTagRepository | undefined;
    private relationalRepositoryKey: string | undefined;
    private relationalWebApi: ComponentFramework.WebApi | undefined;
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

        const useRelationalStorage = context.parameters.useRelationalStorage?.raw ?? false;
        const enteringRelationalMode = useRelationalStorage && !this.relationalModeActive;
        this.relationalModeActive = useRelationalStorage;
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

        if (enteringRelationalMode) {
            this.hasReceivedContextValue = true;
            this.lastContextRawValue = rawValue;
            this.pendingOutput = undefined;
            this.emittedOutputs.clear();
            this.outputValue = rawValue ?? undefined;
            this.parseResult = this.repository.read(rawValue);
            this.externalRevision += 1;
        } else if (isLatestAcknowledgement) {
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
        this.canChangeValue =
            !useRelationalStorage && !this.configuration.readOnly && !disabled && !masked;

        if (useRelationalStorage) {
            const relationalConfigRaw = context.parameters.relationalConfigJson?.raw ?? null;
            const relationalConfigResult = parseRelationalTagConfiguration(relationalConfigRaw);
            const entityName = normalizeLogicalName(context.parameters.entityName?.raw);
            const rawEntityId = context.parameters.entityId?.raw?.trim() ?? "";
            const recordId = normalizeRecordId(rawEntityId);
            const runtimeContext = context as unknown as {
                readonly webAPI?: ComponentFramework.WebApi;
                readonly client?: { readonly isOffline?: () => boolean };
            };
            const webApi = runtimeContext.webAPI;
            const offline = runtimeContext.client?.isOffline?.() === true;
            const configurationErrors: string[] = [];

            if (!relationalConfigResult.isValid) {
                configurationErrors.push(
                    ...relationalConfigResult.errors.map((error) => error.message)
                );
            } else if (
                entityName !== undefined &&
                entityName !== relationalConfigResult.configuration.record.table.toLowerCase()
            ) {
                configurationErrors.push(
                    `Entity Name must match relationalConfigJson record.table (${relationalConfigResult.configuration.record.table}).`
                );
            }

            if (entityName === undefined) {
                configurationErrors.push(
                    "Entity Name is required in relational mode. Bind it to entitylogicalname or provide a static logical name."
                );
            }

            if (rawEntityId.length > 0 && recordId === undefined) {
                configurationErrors.push(
                    "Entity Id is not a valid Dataverse record GUID. Bind it to the target table primary key."
                );
            }

            if (webApi === undefined) {
                configurationErrors.push(
                    "The current host does not expose the supported PCF Web API required by relational mode."
                );
            }

            if (offline) {
                configurationErrors.push(
                    "Relational mode is unavailable while the client is offline. Reconnect before managing tags."
                );
            }

            const relationalConfiguration = relationalConfigResult.isValid
                ? relationalConfigResult.configuration
                : undefined;

            if (
                configurationErrors.length > 0 ||
                relationalConfiguration === undefined ||
                webApi === undefined
            ) {
                this.relationalRepository = undefined;
                this.relationalRepositoryKey = undefined;
                this.relationalWebApi = undefined;

                return React.createElement(ModernTagPicker, {
                    parseResult: this.parseResult,
                    externalRevision: this.externalRevision,
                    suggestions: Object.freeze([]),
                    suggestionsMessage: configurationErrors.join(" "),
                    configuration: this.configuration,
                    readOnly: this.configuration.readOnly,
                    disabled: true,
                    masked,
                    loading: false,
                    allocatedWidth: normalizeAllocatedWidth(context.mode.allocatedWidth),
                    onTagsChange: () => undefined,
                });
            }

            const relationalRepositoryKey = JSON.stringify(
                relationalConfiguration
            );

            if (
                this.relationalRepository === undefined ||
                this.relationalRepositoryKey !== relationalRepositoryKey ||
                this.relationalWebApi !== webApi
            ) {
                this.relationalRepository = new DataverseTagRepository(
                    webApi,
                    relationalConfiguration
                );
                this.relationalRepositoryKey = relationalRepositoryKey;
                this.relationalWebApi = webApi;
            }

            return React.createElement(RelationalTagPicker, {
                repository: this.relationalRepository,
                repositoryKey: relationalRepositoryKey,
                ...(recordId === undefined ? {} : { recordId }),
                textParseResult: this.parseResult,
                configuration: this.configuration,
                readOnly: this.configuration.readOnly,
                disabled,
                masked,
                allocatedWidth: normalizeAllocatedWidth(context.mode.allocatedWidth),
            });
        }

        this.relationalRepository = undefined;
        this.relationalRepositoryKey = undefined;
        this.relationalWebApi = undefined;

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
        if (this.relationalModeActive) {
            return {};
        }

        return this.outputValue === undefined ? {} : { value: this.outputValue };
    }

    public destroy(): void {
        this.destroyed = true;
        this.canChangeValue = false;
        this.notifyOutputChanged = () => undefined;
        this.pendingOutput = undefined;
        this.emittedOutputs.clear();
        this.relationalRepository = undefined;
        this.relationalRepositoryKey = undefined;
        this.relationalWebApi = undefined;
    }

    private readonly handleTagsChange = (tags: readonly Tag[]): void => {
        if (this.destroyed || this.relationalModeActive || !this.canChangeValue) {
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

function normalizeLogicalName(rawValue: string | null | undefined): string | undefined {
    const normalizedValue = rawValue?.trim().toLowerCase();
    return normalizedValue === undefined || normalizedValue.length === 0
        ? undefined
        : normalizedValue;
}

function normalizeRecordId(rawValue: string): string | undefined {
    const trimmedValue = rawValue.trim();

    if (trimmedValue.length === 0) {
        return undefined;
    }

    try {
        const normalizedValue = normalizeDataverseGuid(trimmedValue);
        return normalizedValue === "00000000-0000-0000-0000-000000000000"
            ? undefined
            : normalizedValue;
    } catch {
        return undefined;
    }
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
