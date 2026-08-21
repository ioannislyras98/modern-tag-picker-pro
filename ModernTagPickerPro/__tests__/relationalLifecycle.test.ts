import type * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { ModernTagPicker, type ModernTagPickerProps } from "../components/ModernTagPicker";
import {
    RelationalTagPicker,
    type RelationalTagPickerProps,
} from "../components/RelationalTagPicker";
import type { IInputs } from "../generated/ManifestTypes";
import { ModernTagPickerPro } from "../index";

const RECORD_ID = "33333333-3333-4333-8333-333333333333";

const RELATIONAL_CONFIGURATION = JSON.stringify({
    tag: {
        table: "mtp_tag",
        entitySet: "mtp_tags",
        id: "mtp_tagid",
        name: "mtp_name",
        normalizedName: "mtp_normalizedname",
        color: "mtp_color",
    },
    assignment: {
        table: "mtp_tagassignment",
        id: "mtp_tagassignmentid",
        tagLookup: "mtp_tag",
        tagNavigation: "mtp_Tag",
        recordLookup: "mtp_workitem",
        recordNavigation: "mtp_WorkItem",
        sortOrder: "mtp_sortorder",
    },
    record: {
        table: "mtp_workitem",
        entitySet: "mtp_workitems",
    },
});

interface ContextOptions {
    readonly rawValue?: string | null;
    readonly useRelationalStorage?: boolean;
    readonly entityId?: string | null;
    readonly entityName?: string | null;
    readonly relationalConfigJson?: string | null;
    readonly webApi?: ComponentFramework.WebApi;
    readonly offline?: boolean;
}

describe("ModernTagPickerPro relational lifecycle", () => {
    it("selects relational mode and suppresses both pending and stale text writes", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const textContext = createContext({ rawValue: "[]" });

        control.init(textContext, notifyOutputChanged, {});
        const textView = getTextView(control, textContext);
        textView.props.onTagsChange([{ name: "Pending text tag" }]);

        expect(notifyOutputChanged).toHaveBeenCalledTimes(1);
        expect(control.getOutputs().value).toContain("Pending text tag");

        const relationalContext = createContext({
            rawValue: "[]",
            useRelationalStorage: true,
            entityId: `{${RECORD_ID.toUpperCase()}}`,
            entityName: "MTP_WORKITEM",
            relationalConfigJson: RELATIONAL_CONFIGURATION,
            webApi: createWebApi(),
        });
        const relationalView = getRelationalView(control, relationalContext);

        expect(relationalView.props.recordId).toBe(RECORD_ID);
        expect(control.getOutputs()).toEqual({});

        textView.props.onTagsChange([{ name: "Must not be emitted" }]);
        expect(notifyOutputChanged).toHaveBeenCalledTimes(1);
        expect(control.getOutputs()).toEqual({});

        const returnedTextContext = createContext({ rawValue: "[]" });
        const returnedTextView = getTextView(control, returnedTextContext);
        expect(returnedTextView.props.parseResult.tags).toEqual([]);
        expect(control.getOutputs()).toEqual({ value: "[]" });
    });

    it("keeps legacy bound text read-only while relational assignments are the source of truth", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext({
            rawValue: '[{"name":"Legacy"}]',
            useRelationalStorage: true,
            entityId: RECORD_ID,
            entityName: "mtp_workitem",
            relationalConfigJson: RELATIONAL_CONFIGURATION,
            webApi: createWebApi(),
        });

        control.init(context, notifyOutputChanged, {});
        const view = getRelationalView(control, context);

        expect(view.props.textParseResult.tags).toEqual([{ name: "Legacy" }]);
        expect(control.getOutputs()).toEqual({});
        expect(notifyOutputChanged).not.toHaveBeenCalled();
    });

    it("fails closed for malformed relational configuration", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext({
            rawValue: '[{"name":"Preserved"}]',
            useRelationalStorage: true,
            entityId: RECORD_ID,
            entityName: "mtp_workitem",
            relationalConfigJson: "{broken",
            webApi: createWebApi(),
        });

        control.init(context, notifyOutputChanged, {});
        const view = getTextView(control, context);

        expect(view.props.disabled).toBe(true);
        expect(view.props.suggestions).toEqual([]);
        expect(view.props.suggestionsMessage).toContain(
            "Relational tag configuration is not valid JSON"
        );

        view.props.onTagsChange([{ name: "Must not overwrite preserved text" }]);
        expect(notifyOutputChanged).not.toHaveBeenCalled();
        expect(control.getOutputs()).toEqual({});
    });

    it("fails closed when the PCF host does not expose Web API", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext({
            useRelationalStorage: true,
            entityId: RECORD_ID,
            entityName: "mtp_workitem",
            relationalConfigJson: RELATIONAL_CONFIGURATION,
        });

        control.init(context, notifyOutputChanged, {});
        const view = getTextView(control, context);

        expect(view.props.disabled).toBe(true);
        expect(view.props.suggestionsMessage).toContain(
            "current host does not expose the supported PCF Web API"
        );
        expect(control.getOutputs()).toEqual({});
        expect(notifyOutputChanged).not.toHaveBeenCalled();
    });

    it("enters relational mode for an unsaved row without inventing a record id", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext({
            rawValue: '[{"name":"Available for migration after save"}]',
            useRelationalStorage: true,
            entityId: "",
            entityName: "mtp_workitem",
            relationalConfigJson: RELATIONAL_CONFIGURATION,
            webApi: createWebApi(),
        });

        control.init(context, notifyOutputChanged, {});
        const view = getRelationalView(control, context);

        expect(view.props.recordId).toBeUndefined();
        expect(view.props.textParseResult.tags[0]?.name).toBe(
            "Available for migration after save"
        );
        expect(control.getOutputs()).toEqual({});
        expect(notifyOutputChanged).not.toHaveBeenCalled();
    });

    it("rejects an invalid bound record id instead of attempting a text fallback", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext({
            useRelationalStorage: true,
            entityId: "not-a-guid",
            entityName: "mtp_workitem",
            relationalConfigJson: RELATIONAL_CONFIGURATION,
            webApi: createWebApi(),
        });

        control.init(context, notifyOutputChanged, {});
        const view = getTextView(control, context);

        expect(view.props.disabled).toBe(true);
        expect(view.props.suggestionsMessage).toContain(
            "Entity Id is not a valid Dataverse record GUID"
        );
        expect(control.getOutputs()).toEqual({});
        expect(notifyOutputChanged).not.toHaveBeenCalled();
    });
});

function getTextView(
    control: ModernTagPickerPro,
    context: ComponentFramework.Context<IInputs>
): React.ReactElement<ModernTagPickerProps> {
    const view = control.updateView(context);
    expect(view.type).toBe(ModernTagPicker);
    return view as React.ReactElement<ModernTagPickerProps>;
}

function getRelationalView(
    control: ModernTagPickerPro,
    context: ComponentFramework.Context<IInputs>
): React.ReactElement<RelationalTagPickerProps> {
    const view = control.updateView(context);
    expect(view.type).toBe(RelationalTagPicker);
    return view as React.ReactElement<RelationalTagPickerProps>;
}

function createContext(options: ContextOptions = {}): ComponentFramework.Context<IInputs> {
    const trackContainerResize = vi.fn();
    const context = {
        parameters: {
            value: {
                raw: options.rawValue ?? null,
                security: { readable: true, editable: true, secured: false },
            },
            suggestionsJson: { raw: null },
            allowCreate: { raw: null },
            allowCustomColors: { raw: null },
            defaultTagColor: { raw: null },
            maximumTags: { raw: null },
            maximumTagLength: { raw: null },
            placeholder: { raw: null },
            readOnly: { raw: null },
            showTagCount: { raw: null },
            ariaLabel: { raw: null },
            useRelationalStorage: { raw: options.useRelationalStorage ?? false },
            entityId: { raw: options.entityId ?? null },
            entityName: { raw: options.entityName ?? null },
            relationalConfigJson: { raw: options.relationalConfigJson ?? null },
        },
        mode: {
            trackContainerResize,
            isControlDisabled: false,
            allocatedWidth: 600,
            allocatedHeight: -1,
        },
        ...(options.webApi === undefined ? {} : { webAPI: options.webApi }),
        ...(options.offline === undefined
            ? {}
            : { client: { isOffline: () => options.offline } }),
    } as unknown as ComponentFramework.Context<IInputs>;

    return context;
}

function createWebApi(): ComponentFramework.WebApi {
    return {
        createRecord: vi.fn(),
        deleteRecord: vi.fn(),
        updateRecord: vi.fn(),
        retrieveMultipleRecords: vi.fn(),
        retrieveRecord: vi.fn(),
    } as unknown as ComponentFramework.WebApi;
}
