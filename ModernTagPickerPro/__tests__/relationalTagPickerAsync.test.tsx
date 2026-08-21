import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    ModernTagPicker,
    type ModernTagPickerProps,
} from "../components/ModernTagPicker";
import {
    RelationalTagPicker,
    type RelationalTagPickerProps,
} from "../components/RelationalTagPicker";
import type { Tag } from "../models/Tag";
import type { TagParseResult } from "../models/TagParseResult";
import { DEFAULT_TAG_PICKER_CONFIGURATION } from "../models/TagPickerConfiguration";
import type { TagSelection } from "../models/TagSelection";
import type { IRelationalTagRepository } from "../services/IRelationalTagRepository";
import { toTagComparisonKey } from "../utils/tagNormalization";

interface HookRuntime {
    useState(initialValue: unknown): readonly [unknown, React.Dispatch<React.SetStateAction<unknown>>];
    useRef(initialValue: unknown): React.MutableRefObject<unknown>;
    useEffect(effect: React.EffectCallback, dependencies?: React.DependencyList): void;
    useMemo(factory: () => unknown, dependencies?: React.DependencyList): unknown;
    useCallback(callback: unknown, dependencies: React.DependencyList): unknown;
}

const mockHookRuntime = vi.hoisted(
    (): { current: HookRuntime | undefined } => ({ current: undefined })
);

vi.mock("react", async (importOriginal) => {
    const actual = await importOriginal<typeof import("react")>();
    const getRuntime = (): HookRuntime => {
        if (mockHookRuntime.current === undefined) {
            throw new Error("A hook harness must be active before rendering the component.");
        }

        return mockHookRuntime.current;
    };

    return {
        ...actual,
        useState: ((initialValue: unknown) =>
            getRuntime().useState(initialValue)) as typeof actual.useState,
        useRef: ((initialValue: unknown) =>
            getRuntime().useRef(initialValue)) as typeof actual.useRef,
        useEffect: ((effect: React.EffectCallback, dependencies?: React.DependencyList) =>
            getRuntime().useEffect(effect, dependencies)) as typeof actual.useEffect,
        useMemo: ((factory: () => unknown, dependencies?: React.DependencyList) =>
            getRuntime().useMemo(factory, dependencies)) as typeof actual.useMemo,
        useCallback: ((callback: unknown, dependencies: React.DependencyList) =>
            getRuntime().useCallback(callback, dependencies)) as typeof actual.useCallback,
    };
});

const RECORD_ID = "33333333-3333-4333-8333-333333333333";
const ALPHA_ID = "11111111-1111-4111-8111-111111111111";
const BETA_ID = "22222222-2222-4222-8222-222222222222";
const GAMMA_ID = "44444444-4444-4444-8444-444444444444";
const DELTA_ID = "55555555-5555-4555-8555-555555555555";
const SECOND_RECORD_ID = "66666666-6666-4666-8666-666666666666";

afterEach(() => {
    mockHookRuntime.current = undefined;
});

describe("RelationalTagPicker async mutations", () => {
    it("uses max(sortOrder) + 1 when adding after a middle assignment was deleted", async () => {
        const alpha = createSelection("assignment-alpha", 0, ALPHA_ID, "Alpha");
        const beta = createSelection("assignment-beta", 5, BETA_ID, "Beta");
        const gamma = createSelection("assignment-gamma", 10, GAMMA_ID, "Gamma");
        const repository = new FakeRelationalTagRepository([alpha, beta, gamma]);
        const harness = mountPicker(repository, []);

        await settleUntil(harness, () => getPicker(harness).props.loading === false);
        getPicker(harness).props.onTagsChange([alpha.tag, gamma.tag]);
        await settleUntil(
            harness,
            () => getPicker(harness).props.parseResult.tags.length === 2
        );

        const delta: Tag = { id: DELTA_ID, name: "Delta" };
        getPicker(harness).props.onTagsChange([alpha.tag, gamma.tag, delta]);
        await settleUntil(harness, () => repository.assign.mock.calls.length === 1);

        expect(repository.unassign).toHaveBeenCalledWith("assignment-beta");
        expect(repository.assign.mock.calls[0]?.[2]).toBe(11);
    });

    it("does not re-offer a fully migrated source tag after that assignment is removed", async () => {
        const repository = new FakeRelationalTagRepository();
        const harness = mountPicker(repository, [{ name: "Alpha" }]);

        await settleUntil(harness, () => getPicker(harness).props.loading === false);
        getMigrationButton(harness).props.onClick();
        await settleUntil(
            harness,
            () =>
                getPicker(harness).props.parseResult.tags.length === 1 &&
                findMigrationButton(harness) === undefined
        );

        getPicker(harness).props.onTagsChange([]);
        await settleUntil(
            harness,
            () => getPicker(harness).props.parseResult.tags.length === 0
        );

        expect(findMigrationButton(harness)).toBeUndefined();
        expect(repository.assign).toHaveBeenCalledTimes(1);
    });

    it("never offers legacy-text migration when the record initially had assignments", async () => {
        const alpha = createSelection("assignment-alpha", 4, ALPHA_ID, "Alpha");
        const repository = new FakeRelationalTagRepository([alpha]);
        const harness = mountPicker(repository, [{ name: "Alpha" }]);

        await settleUntil(harness, () => getPicker(harness).props.loading === false);
        expect(findMigrationButton(harness)).toBeUndefined();

        getPicker(harness).props.onTagsChange([]);
        await settleUntil(
            harness,
            () => getPicker(harness).props.parseResult.tags.length === 0
        );

        expect(findMigrationButton(harness)).toBeUndefined();
        expect(repository.assign).not.toHaveBeenCalled();
    });

    it("does not expose the previous record tags during the render before a new load effect", async () => {
        const alpha = createSelection("assignment-alpha", 0, ALPHA_ID, "Alpha");
        const repository = new FakeRelationalTagRepository([alpha]);
        const harness = mountPicker(repository, []);

        await settleUntil(harness, () => getPicker(harness).props.loading === false);
        expect(getPicker(harness).props.parseResult.tags).toEqual([alpha.tag]);

        repository.pendingLoadRecordIds.add(SECOND_RECORD_ID);
        harness.renderWithPropsBeforeEffects(
            createPickerProps(repository, [], SECOND_RECORD_ID, "repository-key-b")
        );

        const immediateView = getPicker(harness);
        expect(immediateView.props.loading).toBe(true);
        expect(immediateView.props.disabled).toBe(true);
        expect(immediateView.props.parseResult.tags).toEqual([]);

        immediateView.props.onTagsChange([{ id: BETA_ID, name: "Beta" }]);
        expect(repository.assign).not.toHaveBeenCalled();

        harness.commitPendingEffects();
        expect(getPicker(harness).props.loading).toBe(true);
        expect(getPicker(harness).props.parseResult.tags).toEqual([]);
    });

    it("keeps only the remaining source tags retryable after a partial failure in the same mount", async () => {
        const repository = new FakeRelationalTagRepository();
        repository.failNextAssignmentFor.add("BETA");
        const harness = mountPicker(repository, [{ name: "Alpha" }, { name: "Beta" }]);

        await settleUntil(harness, () => getPicker(harness).props.loading === false);
        getMigrationButton(harness).props.onClick();
        await settleUntil(
            harness,
            () => findMigrationButton(harness)?.props.children === "Migrate remaining 1 tags"
        );

        expect(getPicker(harness).props.parseResult.tags.map((tag) => tag.name)).toEqual([
            "Alpha",
        ]);
        expect(repository.assign.mock.calls.map((call) => call[1].name)).toEqual([
            "Alpha",
            "Beta",
        ]);

        getMigrationButton(harness).props.onClick();
        await settleUntil(
            harness,
            () =>
                getPicker(harness).props.parseResult.tags.length === 2 &&
                findMigrationButton(harness) === undefined
        );

        expect(repository.assign.mock.calls.map((call) => call[1].name)).toEqual([
            "Alpha",
            "Beta",
            "Beta",
        ]);
        expect(repository.assign.mock.calls.map((call) => call[2])).toEqual([0, 1, 1]);
    });
});

function mountPicker(
    repository: IRelationalTagRepository,
    sourceTags: readonly Tag[]
): HookHarness<RelationalTagPickerProps> {
    const harness = new HookHarness<RelationalTagPickerProps>(
        RelationalTagPicker,
        createPickerProps(repository, sourceTags)
    );
    mockHookRuntime.current = harness;
    harness.mount();
    return harness;
}

function createPickerProps(
    repository: IRelationalTagRepository,
    sourceTags: readonly Tag[],
    recordId = RECORD_ID,
    repositoryKey = "repository-key"
): RelationalTagPickerProps {
    return {
        repository,
        repositoryKey,
        recordId,
        textParseResult: createParseResult(sourceTags),
        configuration: DEFAULT_TAG_PICKER_CONFIGURATION,
        readOnly: false,
        disabled: false,
        masked: false,
        allocatedWidth: 600,
    };
}

async function settleUntil(
    harness: HookHarness<RelationalTagPickerProps>,
    predicate: () => boolean
): Promise<void> {
    for (let attempt = 0; attempt < 50; attempt += 1) {
        await Promise.resolve();
        harness.flush();

        if (predicate()) {
            return;
        }
    }

    throw new Error("The component did not reach the expected state.");
}

function getPicker(
    harness: HookHarness<RelationalTagPickerProps>
): React.ReactElement<ModernTagPickerProps> {
    const picker = findElements(harness.tree).find(
        (element) => element.type === ModernTagPicker
    );

    if (picker === undefined) {
        throw new Error("ModernTagPicker was not rendered.");
    }

    return picker as React.ReactElement<ModernTagPickerProps>;
}

function getMigrationButton(
    harness: HookHarness<RelationalTagPickerProps>
): React.ReactElement<{ readonly children: React.ReactNode; readonly onClick: () => void }> {
    const button = findMigrationButton(harness);

    if (button === undefined) {
        throw new Error("The migration button was not rendered.");
    }

    return button;
}

function findMigrationButton(
    harness: HookHarness<RelationalTagPickerProps>
): React.ReactElement<{
    readonly children: React.ReactNode;
    readonly onClick: () => void;
}> | undefined {
    return findElements(harness.tree).find(
        (element) => element.type === "button"
    ) as
        | React.ReactElement<{
              readonly children: React.ReactNode;
              readonly onClick: () => void;
          }>
        | undefined;
}

function findElements(node: React.ReactNode): readonly React.ReactElement[] {
    const elements: React.ReactElement[] = [];

    const visit = (candidate: React.ReactNode): void => {
        if (Array.isArray(candidate)) {
            for (const child of candidate as readonly React.ReactNode[]) {
                visit(child);
            }
            return;
        }

        if (!React.isValidElement(candidate)) {
            return;
        }

        elements.push(candidate);
        visit((candidate.props as { readonly children?: React.ReactNode }).children);
    };

    visit(node);
    return elements;
}

function createParseResult(tags: readonly Tag[]): TagParseResult {
    return Object.freeze({
        isValid: true,
        status: tags.length === 0 ? "empty" : "json",
        rawValue: tags.length === 0 ? null : JSON.stringify(tags),
        tags: Object.freeze(tags.map((tag) => Object.freeze({ ...tag }))),
        issues: Object.freeze([]),
    });
}

function createSelection(
    assignmentId: string,
    sortOrder: number,
    tagId: string,
    tagName: string
): TagSelection {
    return Object.freeze({
        assignmentId,
        sortOrder,
        tag: Object.freeze({ id: tagId, name: tagName }),
    });
}

class FakeRelationalTagRepository implements IRelationalTagRepository {
    public readonly failNextAssignmentFor = new Set<string>();
    public readonly pendingLoadRecordIds = new Set<string>();
    private selections: readonly TagSelection[];
    private assignmentSequence = 0;

    public constructor(initialSelections: readonly TagSelection[] = []) {
        this.selections = [...initialSelections];
    }

    public readonly loadSelected = vi.fn(
        (recordId: string): Promise<readonly TagSelection[]> =>
            this.pendingLoadRecordIds.has(recordId)
                ? new Promise<readonly TagSelection[]>(() => undefined)
                : Promise.resolve(this.snapshotSelections())
    );

    public readonly search = vi.fn(
        (_query: string, _limit?: number): Promise<readonly Tag[]> => Promise.resolve([])
    );

    public readonly findByNormalizedName = vi.fn(
        (normalizedName: string): Promise<Tag | undefined> =>
            Promise.resolve(
                this.selections.find(
                    (selection) =>
                        toTagComparisonKey(selection.tag.name) ===
                        toTagComparisonKey(normalizedName)
                )?.tag
            )
    );

    public readonly getOrCreateTag = vi.fn((candidate: Tag): Promise<Tag> => {
        const comparisonKey = toTagComparisonKey(candidate.name);
        const existingTag = this.selections.find(
            (selection) => toTagComparisonKey(selection.tag.name) === comparisonKey
        )?.tag;

        if (existingTag !== undefined) {
            return Promise.resolve(existingTag);
        }

        const id = comparisonKey === "ALPHA"
            ? ALPHA_ID
            : comparisonKey === "BETA"
                ? BETA_ID
                : DELTA_ID;
        return Promise.resolve(Object.freeze({ ...candidate, id }));
    });

    public readonly assign = vi.fn(
        (recordId: string, tag: Tag, sortOrder: number): Promise<TagSelection> => {
            const comparisonKey = toTagComparisonKey(tag.name);

            if (this.failNextAssignmentFor.delete(comparisonKey)) {
                return Promise.reject(new Error(`Assignment failed for ${tag.name}.`));
            }

            this.assignmentSequence += 1;
            const selection = createSelection(
                `assignment-${this.assignmentSequence}`,
                sortOrder,
                tag.id ?? DELTA_ID,
                tag.name
            );
            this.selections = Object.freeze([...this.selections, selection]);
            expect(recordId).toBe(RECORD_ID);
            return Promise.resolve(selection);
        }
    );

    public readonly unassign = vi.fn((assignmentId: string): Promise<void> => {
        this.selections = Object.freeze(
            this.selections.filter((selection) => selection.assignmentId !== assignmentId)
        );
        return Promise.resolve();
    });

    private snapshotSelections(): readonly TagSelection[] {
        return Object.freeze([...this.selections]);
    }
}

type ComponentFunction<Props> = (props: Props) => React.ReactElement;

interface StateSlot {
    readonly kind: "state";
    value: unknown;
    readonly setter: React.Dispatch<React.SetStateAction<unknown>>;
}

interface RefSlot {
    readonly kind: "ref";
    readonly ref: React.MutableRefObject<unknown>;
}

interface EffectSlot {
    readonly kind: "effect";
    dependencies: React.DependencyList | undefined;
    initialized: boolean;
    effect: React.EffectCallback;
    cleanup: (() => void) | undefined;
}

interface MemoSlot {
    readonly kind: "memo";
    dependencies: React.DependencyList | undefined;
    initialized: boolean;
    value: unknown;
}

type HookSlot = StateSlot | RefSlot | EffectSlot | MemoSlot;

class HookHarness<Props> implements HookRuntime {
    public tree: React.ReactElement;
    private readonly slots: HookSlot[] = [];
    private readonly pendingEffectIndexes: number[] = [];
    private cursor = 0;
    private dirty = false;

    public constructor(
        private readonly component: ComponentFunction<Props>,
        private props: Props
    ) {
        this.tree = React.createElement("div");
    }

    public mount(): void {
        this.renderOnce();
        this.runEffects();
        this.flush();
    }

    public flush(): void {
        let renderCount = 0;

        while (this.dirty) {
            this.dirty = false;
            this.renderOnce();
            this.runEffects();
            renderCount += 1;

            if (renderCount > 100) {
                throw new Error("The hook harness exceeded its render limit.");
            }
        }
    }

    public renderWithPropsBeforeEffects(props: Props): void {
        this.props = props;
        this.renderOnce();
    }

    public commitPendingEffects(): void {
        this.runEffects();
        this.flush();
    }

    public useState(
        initialValue: unknown
    ): readonly [unknown, React.Dispatch<React.SetStateAction<unknown>>] {
        const index = this.nextIndex();
        const existingSlot = this.slots[index];

        if (existingSlot === undefined) {
            const slot = {} as StateSlot;
            const setter: React.Dispatch<React.SetStateAction<unknown>> = (action) => {
                const nextValue = typeof action === "function"
                    ? (action as (previousValue: unknown) => unknown)(slot.value)
                    : action;

                if (!Object.is(slot.value, nextValue)) {
                    slot.value = nextValue;
                    this.dirty = true;
                }
            };
            Object.assign(slot, {
                kind: "state" as const,
                value: typeof initialValue === "function"
                    ? (initialValue as () => unknown)()
                    : initialValue,
                setter,
            });
            this.slots[index] = slot;
            return [slot.value, setter];
        }

        assertSlotKind(existingSlot, "state");
        return [existingSlot.value, existingSlot.setter];
    }

    public useRef(initialValue: unknown): React.MutableRefObject<unknown> {
        const index = this.nextIndex();
        const existingSlot = this.slots[index];

        if (existingSlot === undefined) {
            const slot: RefSlot = {
                kind: "ref",
                ref: { current: initialValue },
            };
            this.slots[index] = slot;
            return slot.ref;
        }

        assertSlotKind(existingSlot, "ref");
        return existingSlot.ref;
    }

    public useEffect(
        effect: React.EffectCallback,
        dependencies?: React.DependencyList
    ): void {
        const index = this.nextIndex();
        const existingSlot = this.slots[index];

        if (existingSlot === undefined) {
            this.slots[index] = {
                kind: "effect",
                dependencies,
                initialized: true,
                effect,
                cleanup: undefined,
            };
            this.pendingEffectIndexes.push(index);
            return;
        }

        assertSlotKind(existingSlot, "effect");
        const changed =
            dependencies === undefined ||
            !existingSlot.initialized ||
            !sameDependencies(existingSlot.dependencies, dependencies);
        existingSlot.effect = effect;

        if (changed) {
            existingSlot.dependencies = dependencies;
            existingSlot.initialized = true;
            this.pendingEffectIndexes.push(index);
        }
    }

    public useMemo(factory: () => unknown, dependencies?: React.DependencyList): unknown {
        const index = this.nextIndex();
        const existingSlot = this.slots[index];

        if (existingSlot === undefined) {
            const slot: MemoSlot = {
                kind: "memo",
                dependencies,
                initialized: true,
                value: factory(),
            };
            this.slots[index] = slot;
            return slot.value;
        }

        assertSlotKind(existingSlot, "memo");

        if (
            dependencies === undefined ||
            !existingSlot.initialized ||
            !sameDependencies(existingSlot.dependencies, dependencies)
        ) {
            existingSlot.dependencies = dependencies;
            existingSlot.initialized = true;
            existingSlot.value = factory();
        }

        return existingSlot.value;
    }

    public useCallback(callback: unknown, dependencies: React.DependencyList): unknown {
        return this.useMemo(() => callback, dependencies);
    }

    private nextIndex(): number {
        const index = this.cursor;
        this.cursor += 1;
        return index;
    }

    private renderOnce(): void {
        this.cursor = 0;
        this.tree = this.component(this.props);
    }

    private runEffects(): void {
        while (this.pendingEffectIndexes.length > 0) {
            const index = this.pendingEffectIndexes.shift();

            if (index === undefined) {
                continue;
            }

            const slot = this.slots[index];

            if (slot === undefined) {
                continue;
            }

            assertSlotKind(slot, "effect");
            slot.cleanup?.();
            const cleanup = slot.effect();
            slot.cleanup = typeof cleanup === "function" ? cleanup : undefined;
        }
    }
}

function sameDependencies(
    first: React.DependencyList | undefined,
    second: React.DependencyList
): boolean {
    return (
        first !== undefined &&
        first.length === second.length &&
        first.every((value, index) => Object.is(value, second[index]))
    );
}

function assertSlotKind<Kind extends HookSlot["kind"]>(
    slot: HookSlot,
    expectedKind: Kind
): asserts slot is Extract<HookSlot, { readonly kind: Kind }> {
    if (slot.kind !== expectedKind) {
        throw new Error(`Hook order changed: expected ${expectedKind}, received ${slot.kind}.`);
    }
}
