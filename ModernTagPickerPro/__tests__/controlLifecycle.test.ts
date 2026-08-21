import type * as React from "react";
import { describe, expect, it, vi } from "vitest";
import type { ModernTagPickerProps } from "../components/ModernTagPicker";
import type { IInputs } from "../generated/ManifestTypes";
import { ModernTagPickerPro } from "../index";

interface ContextOptions {
    readonly rawValue?: string | null;
    readonly readOnly?: boolean | null;
    readonly disabled?: boolean;
    readonly readable?: boolean;
    readonly editable?: boolean;
}

describe("ModernTagPickerPro lifecycle", () => {
    it("tracks resize, preserves malformed input, and does not notify during updateView", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const { context, trackContainerResize } = createContext({ rawValue: "[{broken" });

        control.init(context, notifyOutputChanged, {});
        const view = getView(control, context);

        expect(trackContainerResize).toHaveBeenCalledWith(true);
        expect(notifyOutputChanged).not.toHaveBeenCalled();
        expect(view.props.parseResult.isValid).toBe(false);
        expect(control.getOutputs()).toEqual({ value: "[{broken" });
    });

    it("notifies once for a user edit and keeps pending JSON through an unchanged context", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const initial = createContext({ rawValue: "Urgent, Finance" }).context;
        control.init(initial, notifyOutputChanged, {});
        const initialView = getView(control, initial);

        initialView.props.onTagsChange([
            { name: "Urgent" },
            { name: "Finance" },
            { name: "Review", color: "#8764B8" },
        ]);

        const pendingValue = control.getOutputs().value;
        expect(notifyOutputChanged).toHaveBeenCalledTimes(1);
        expect(JSON.parse(pendingValue ?? "null")).toEqual([
            { name: "Urgent" },
            { name: "Finance" },
            { name: "Review", color: "#8764B8" },
        ]);

        const interimView = getView(control, createContext({ rawValue: "Urgent, Finance" }).context);
        expect(interimView.props.parseResult.tags.map((tag) => tag.name)).toEqual([
            "Urgent",
            "Finance",
            "Review",
        ]);
        expect(control.getOutputs().value).toBe(pendingValue);
        expect(notifyOutputChanged).toHaveBeenCalledTimes(1);
    });

    it("accepts a framework acknowledgement without creating an output loop", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const initial = createContext({ rawValue: null }).context;
        control.init(initial, notifyOutputChanged, {});
        const initialView = getView(control, initial);
        const tags = [{ name: "Δοκιμή", color: "#0F6CBD" }] as const;

        initialView.props.onTagsChange(tags);
        const pendingValue = control.getOutputs().value ?? "";
        const acknowledgedView = getView(
            control,
            createContext({ rawValue: pendingValue }).context
        );
        acknowledgedView.props.onTagsChange(tags);

        expect(acknowledgedView.props.parseResult.tags[0]?.name).toBe("Δοκιμή");
        expect(notifyOutputChanged).toHaveBeenCalledTimes(1);
    });

    it("does not discard a pending user edit when the bound input is temporarily null", () => {
        const control = new ModernTagPickerPro();
        const initial = createContext({ rawValue: '[{"name":"Existing"}]' }).context;
        control.init(initial, vi.fn(), {});
        const initialView = getView(control, initial);

        initialView.props.onTagsChange([{ name: "Existing" }, { name: "Pending" }]);
        const pendingValue = control.getOutputs().value;
        const transientView = getView(control, createContext({ rawValue: null }).context);

        expect(control.getOutputs().value).toBe(pendingValue);
        expect(transientView.props.parseResult.tags.map((tag) => tag.name)).toEqual([
            "Existing",
            "Pending",
        ]);
    });

    it("ignores an older acknowledgement while a newer user output is pending", () => {
        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const initial = createContext({ rawValue: "[]" }).context;
        control.init(initial, notifyOutputChanged, {});
        const initialView = getView(control, initial);

        initialView.props.onTagsChange([{ name: "First" }]);
        const firstOutput = control.getOutputs().value ?? "";
        initialView.props.onTagsChange([{ name: "First" }, { name: "Second" }]);
        const secondOutput = control.getOutputs().value ?? "";

        const staleView = getView(control, createContext({ rawValue: firstOutput }).context);
        expect(staleView.props.parseResult.tags.map((tag) => tag.name)).toEqual([
            "First",
            "Second",
        ]);
        expect(control.getOutputs().value).toBe(secondOutput);

        const latestView = getView(control, createContext({ rawValue: secondOutput }).context);
        expect(latestView.props.parseResult.tags.map((tag) => tag.name)).toEqual([
            "First",
            "Second",
        ]);
        expect(notifyOutputChanged).toHaveBeenCalledTimes(2);
    });

    it("blocks mutations in read-only, disabled, secured, and destroyed states", () => {
        const cases: readonly ContextOptions[] = [
            { readOnly: true },
            { disabled: true },
            { editable: false },
            { readable: false },
        ];

        for (const contextOptions of cases) {
            const control = new ModernTagPickerPro();
            const notifyOutputChanged = vi.fn();
            const context = createContext(contextOptions).context;
            control.init(context, notifyOutputChanged, {});
            const view = getView(control, context);
            view.props.onTagsChange([{ name: "Blocked" }]);
            expect(notifyOutputChanged).not.toHaveBeenCalled();
        }

        const control = new ModernTagPickerPro();
        const notifyOutputChanged = vi.fn();
        const context = createContext().context;
        control.init(context, notifyOutputChanged, {});
        const view = getView(control, context);
        control.destroy();
        view.props.onTagsChange([{ name: "Blocked" }]);
        expect(notifyOutputChanged).not.toHaveBeenCalled();
    });
});

function getView(
    control: ModernTagPickerPro,
    context: ComponentFramework.Context<IInputs>
): React.ReactElement<ModernTagPickerProps> {
    return control.updateView(context) as React.ReactElement<ModernTagPickerProps>;
}

function createContext(options: ContextOptions = {}): {
    readonly context: ComponentFramework.Context<IInputs>;
    readonly trackContainerResize: ReturnType<typeof vi.fn>;
} {
    const trackContainerResize = vi.fn();
    const security = {
        readable: options.readable ?? true,
        editable: options.editable ?? true,
        secured: options.readable === false || options.editable === false,
    };
    const context = {
        parameters: {
            value: { raw: options.rawValue ?? null, security },
            suggestionsJson: { raw: null },
            allowCreate: { raw: null },
            allowCustomColors: { raw: null },
            defaultTagColor: { raw: null },
            maximumTags: { raw: null },
            maximumTagLength: { raw: null },
            placeholder: { raw: null },
            readOnly: { raw: options.readOnly ?? null },
            showTagCount: { raw: null },
            ariaLabel: { raw: null },
        },
        mode: {
            trackContainerResize,
            isControlDisabled: options.disabled ?? false,
            allocatedWidth: 600,
            allocatedHeight: -1,
        },
    } as unknown as ComponentFramework.Context<IInputs>;

    return { context, trackContainerResize };
}
