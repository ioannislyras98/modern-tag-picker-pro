import * as React from "react";
import type { Tag } from "../models/Tag";
import type { TagParseResult } from "../models/TagParseResult";
import type { TagPickerConfiguration } from "../models/TagPickerConfiguration";
import type { TagSelection } from "../models/TagSelection";
import type { IRelationalTagRepository } from "../services/IRelationalTagRepository";
import { countTagCharacters, toTagComparisonKey } from "../utils/tagNormalization";
import { validateTag } from "../utils/tagValidation";
import { ModernTagPicker } from "./ModernTagPicker";
import { ValidationMessage } from "./ValidationMessage";

export interface RelationalTagPickerProps {
    readonly repository: IRelationalTagRepository;
    readonly repositoryKey: string;
    readonly recordId?: string;
    readonly textParseResult: TagParseResult;
    readonly configuration: TagPickerConfiguration;
    readonly readOnly: boolean;
    readonly disabled: boolean;
    readonly masked: boolean;
    readonly allocatedWidth?: number;
}

interface OperationMessage {
    readonly message: string;
    readonly severity: "error" | "warning" | "info";
}

const EMPTY_TAGS: readonly Tag[] = Object.freeze([]);
const EMPTY_SELECTIONS: readonly TagSelection[] = Object.freeze([]);

export function RelationalTagPicker(props: RelationalTagPickerProps): React.ReactElement {
    const {
        allocatedWidth,
        configuration,
        disabled,
        masked,
        readOnly,
        recordId,
        repository,
        repositoryKey,
        textParseResult,
    } = props;
    const scopeKey = `${repositoryKey}\u0000${recordId ?? ""}\u0000${masked ? "masked" : "visible"}`;
    const [selections, setSelections] = React.useState<readonly TagSelection[]>(EMPTY_SELECTIONS);
    const [suggestions, setSuggestions] = React.useState<readonly Tag[]>(EMPTY_TAGS);
    const [externalRevision, setExternalRevision] = React.useState(0);
    const [loading, setLoading] = React.useState(recordId !== undefined && !masked);
    const [loadFailed, setLoadFailed] = React.useState(false);
    const [loadRevision, setLoadRevision] = React.useState(0);
    const [searching, setSearching] = React.useState(false);
    const [busy, setBusy] = React.useState(false);
    const [searchMessage, setSearchMessage] = React.useState<string | undefined>();
    const [operationMessage, setOperationMessage] = React.useState<OperationMessage | undefined>();
    const [migrationStarted, setMigrationStarted] = React.useState(false);
    const [migrationAllowed, setMigrationAllowed] = React.useState(false);
    const [activeScopeKey, setActiveScopeKey] = React.useState(scopeKey);
    const [activeRepository, setActiveRepository] = React.useState(repository);
    const lifecycleRevision = React.useRef(0);
    const searchRevision = React.useRef(0);
    const lastSearchQuery = React.useRef("");
    const busyRef = React.useRef(false);
    const scopeMatches = activeScopeKey === scopeKey && activeRepository === repository;
    const scopedSelections = scopeMatches ? selections : EMPTY_SELECTIONS;
    const scopedLoading = scopeMatches
        ? loading
        : recordId !== undefined && !masked;
    const scopedLoadFailed = scopeMatches && loadFailed;

    React.useEffect(() => {
        const revision = lifecycleRevision.current + 1;
        lifecycleRevision.current = revision;
        searchRevision.current += 1;
        setActiveScopeKey(scopeKey);
        setActiveRepository(repository);
        setSelections(EMPTY_SELECTIONS);
        setSuggestions(EMPTY_TAGS);
        setSearchMessage(undefined);
        setOperationMessage(undefined);
        setLoadFailed(false);
        setBusy(false);
        busyRef.current = false;
        setSearching(false);
        setMigrationStarted(false);
        setMigrationAllowed(false);

        if (recordId === undefined || masked) {
            setLoading(false);
            setExternalRevision((current) => current + 1);
            return () => {
                lifecycleRevision.current += 1;
            };
        }

        setLoading(true);
        void repository.loadSelected(recordId).then(
            (loadedSelections) => {
                if (lifecycleRevision.current !== revision) {
                    return undefined;
                }

                setSelections(loadedSelections);
                setMigrationAllowed(loadedSelections.length === 0);
                setLoading(false);
                setExternalRevision((current) => current + 1);
                return undefined;
            },
            (error: unknown) => {
                if (lifecycleRevision.current !== revision) {
                    return undefined;
                }

                setLoading(false);
                setLoadFailed(true);
                setOperationMessage({
                    severity: "error",
                    message: describeDataverseError(error, "Tags could not be loaded from Dataverse."),
                });
                setExternalRevision((current) => current + 1);
                return undefined;
            }
        );

        return () => {
            lifecycleRevision.current += 1;
        };
    }, [loadRevision, masked, recordId, repository, scopeKey]);

    const retryLoad = React.useCallback(() => {
        if (!scopeMatches || recordId === undefined || masked || scopedLoading) {
            return;
        }

        setOperationMessage(undefined);
        setLoadFailed(false);
        setLoading(true);
        setLoadRevision((current) => current + 1);
    }, [masked, recordId, scopeMatches, scopedLoading]);

    const searchTags = React.useCallback(
        (query: string) => {
            lastSearchQuery.current = query;

            if (!scopeMatches || recordId === undefined || masked || scopedLoadFailed) {
                setSearching(false);
                setSuggestions(EMPTY_TAGS);
                return;
            }

            const revision = searchRevision.current + 1;
            searchRevision.current = revision;
            setSearching(true);
            setSearchMessage(undefined);

            void repository.search(query).then(
                (loadedSuggestions) => {
                    if (searchRevision.current !== revision) {
                        return undefined;
                    }

                    setSuggestions(loadedSuggestions);
                    setSearching(false);
                    return undefined;
                },
                (error: unknown) => {
                    if (searchRevision.current !== revision) {
                        return undefined;
                    }

                    setSuggestions(EMPTY_TAGS);
                    setSearching(false);
                    setSearchMessage(
                        describeDataverseError(error, "Tag suggestions could not be loaded from Dataverse.")
                    );
                    return undefined;
                }
            );
        },
        [masked, recordId, repository, scopeMatches, scopedLoadFailed]
    );

    const refreshSuggestions = React.useCallback(() => {
        searchTags(lastSearchQuery.current);
    }, [searchTags]);

    const handleTagsChange = React.useCallback(
        (nextTags: readonly Tag[]) => {
            if (
                !scopeMatches ||
                recordId === undefined ||
                readOnly ||
                disabled ||
                masked ||
                busyRef.current ||
                scopedLoading ||
                scopedLoadFailed
            ) {
                return;
            }

            const currentTags = scopedSelections.map((selection) => selection.tag);
            const currentKeys = new Set(currentTags.map(toTagIdentityKey));
            const nextKeys = new Set(nextTags.map(toTagIdentityKey));
            const addedTag = nextTags.find((tag) => !currentKeys.has(toTagIdentityKey(tag)));
            const removedSelection = scopedSelections.find(
                (selection) => !nextKeys.has(toTagIdentityKey(selection.tag))
            );

            if ((addedTag === undefined) === (removedSelection === undefined)) {
                setExternalRevision((current) => current + 1);
                return;
            }

            const revision = lifecycleRevision.current;
            busyRef.current = true;
            setBusy(true);
            setOperationMessage({
                severity: "info",
                message: "Saving the tag change to Dataverse...",
            });

            if (addedTag !== undefined) {
                const saveAddedTag = async (): Promise<void> => {
                    const catalogTag =
                        addedTag.id === undefined
                            ? await repository.getOrCreateTag(addedTag)
                            : addedTag;
                    const selection = await repository.assign(
                        recordId,
                        catalogTag,
                        getNextSortOrder(scopedSelections)
                    );

                    if (lifecycleRevision.current !== revision) {
                        return;
                    }

                    setSelections((current) => Object.freeze([...current, selection]));
                    setMigrationAllowed(false);
                    setExternalRevision((current) => current + 1);
                    setOperationMessage({
                        severity: "info",
                        message: `${catalogTag.name} was saved to Dataverse immediately.`,
                    });
                    busyRef.current = false;
                    setBusy(false);
                    refreshSuggestions();
                };

                void saveAddedTag().catch((error: unknown) => {
                    if (lifecycleRevision.current !== revision) {
                        return;
                    }

                    busyRef.current = false;
                    setBusy(false);
                    setExternalRevision((current) => current + 1);
                    setOperationMessage({
                        severity: "error",
                        message: describeDataverseError(error, `${addedTag.name} could not be assigned.`),
                    });
                });
                return;
            }

            if (removedSelection !== undefined) {
                void repository.unassign(removedSelection.assignmentId).then(
                    () => {
                        if (lifecycleRevision.current !== revision) {
                            return undefined;
                        }

                        setSelections((current) =>
                            Object.freeze(
                                current.filter(
                                    (selection) =>
                                        selection.assignmentId !== removedSelection.assignmentId
                                )
                            )
                        );
                        setExternalRevision((current) => current + 1);
                        setOperationMessage({
                            severity: "info",
                            message: `${removedSelection.tag.name} was removed from this record immediately.`,
                        });
                        busyRef.current = false;
                        setBusy(false);
                        refreshSuggestions();
                        return undefined;
                    },
                    (error: unknown) => {
                        if (lifecycleRevision.current !== revision) {
                            return undefined;
                        }

                        busyRef.current = false;
                        setBusy(false);
                        setExternalRevision((current) => current + 1);
                        setOperationMessage({
                            severity: "error",
                            message: describeDataverseError(
                                error,
                                `${removedSelection.tag.name} could not be removed.`
                            ),
                        });
                        return undefined;
                    }
                );
            }
        },
        [
            disabled,
            masked,
            readOnly,
            recordId,
            refreshSuggestions,
            repository,
            scopeMatches,
            scopedLoadFailed,
            scopedLoading,
            scopedSelections,
        ]
    );

    const migrationCandidates = React.useMemo(() => {
        if (
            !scopeMatches ||
            !migrationAllowed ||
            recordId === undefined ||
            scopedLoading ||
            scopedLoadFailed ||
            (scopedSelections.length > 0 && !migrationStarted) ||
            !textParseResult.isValid
        ) {
            return EMPTY_TAGS;
        }

        const selectedKeys = new Set(
            scopedSelections.map((selection) => toTagComparisonKey(selection.tag.name))
        );

        return Object.freeze(
            textParseResult.tags.filter(
                (tag) => !selectedKeys.has(toTagComparisonKey(tag.name))
            )
        );
    }, [
        migrationAllowed,
        migrationStarted,
        recordId,
        scopeMatches,
        scopedLoadFailed,
        scopedLoading,
        scopedSelections,
        textParseResult,
    ]);

    const migrateTextTags = React.useCallback(() => {
        if (
            !scopeMatches ||
            recordId === undefined ||
            busyRef.current ||
            disabled ||
            masked ||
            readOnly ||
            migrationCandidates.length === 0
        ) {
            return;
        }

        const migrationValidationMessage = validateMigrationSource(
            textParseResult.tags,
            configuration
        );

        if (migrationValidationMessage !== undefined) {
            setOperationMessage({ severity: "error", message: migrationValidationMessage });
            return;
        }

        const revision = lifecycleRevision.current;
        const firstSortOrder = getNextSortOrder(scopedSelections);
        busyRef.current = true;
        setMigrationStarted(true);
        setBusy(true);
        setOperationMessage({
            severity: "info",
            message: `Migrating ${migrationCandidates.length} tags to Dataverse...`,
        });

        const migrate = async (): Promise<void> => {
            for (let index = 0; index < migrationCandidates.length; index += 1) {
                const candidate = migrationCandidates[index];

                if (candidate === undefined) {
                    continue;
                }

                const catalogTag = configuration.allowCreate
                    ? await repository.getOrCreateTag({
                        name: candidate.name,
                        ...(candidate.color === undefined ? {} : { color: candidate.color }),
                    })
                    : await repository.findByNormalizedName(candidate.name);

                if (catalogTag === undefined) {
                    throw new Error(
                        `The tag "${candidate.name}" does not exist in the active Dataverse catalog. ` +
                        "Create it through an approved catalog process or enable tag creation before retrying."
                    );
                }

                await repository.assign(recordId, catalogTag, firstSortOrder + index);
            }

            const loadedSelections = await repository.loadSelected(recordId);

            if (lifecycleRevision.current !== revision) {
                return;
            }

            setSelections(loadedSelections);
            setMigrationAllowed(false);
            setMigrationStarted(false);
            busyRef.current = false;
            setBusy(false);
            setExternalRevision((current) => current + 1);
            setOperationMessage({
                severity: "info",
                message: `${loadedSelections.length} tags were migrated. The original text value was preserved for rollback.`,
            });
            refreshSuggestions();
        };

        void migrate().catch(async (error: unknown) => {
            if (lifecycleRevision.current !== revision) {
                return;
            }

            let recoveredSelections = scopedSelections;

            try {
                recoveredSelections = await repository.loadSelected(recordId);
            } catch {
                // Keep the last confirmed state; the original text value remains untouched.
            }

            if (lifecycleRevision.current !== revision) {
                return;
            }

            const recoveredKeys = new Set(
                recoveredSelections.map((selection) => toTagComparisonKey(selection.tag.name))
            );
            const hasRemainingCandidates = migrationCandidates.some(
                (candidate) => !recoveredKeys.has(toTagComparisonKey(candidate.name))
            );
            setSelections(recoveredSelections);
            setMigrationAllowed(hasRemainingCandidates);
            setMigrationStarted(hasRemainingCandidates);
            busyRef.current = false;
            setBusy(false);
            setExternalRevision((current) => current + 1);
            setOperationMessage({
                severity: "error",
                message: describeDataverseError(
                    error,
                    hasRemainingCandidates
                        ? "Migration stopped before all tags were assigned. Retry the remaining tags without leaving this form."
                        : "Migration reported an error, but all source tags are now assigned. Review the Dataverse rows before continuing."
                ),
            });
        });
    }, [
        configuration,
        disabled,
        masked,
        migrationCandidates,
        readOnly,
        recordId,
        refreshSuggestions,
        repository,
        scopeMatches,
        scopedSelections,
        textParseResult.tags,
    ]);

    const selectedTags = React.useMemo(
        () =>
            recordId === undefined
                ? textParseResult.tags
                : Object.freeze(scopedSelections.map((selection) => selection.tag)),
        [recordId, scopedSelections, textParseResult.tags]
    );
    const parseResult = React.useMemo(
        () => createRelationalParseResult(selectedTags),
        [selectedTags]
    );
    const relationalDisabled =
        disabled ||
        busy ||
        !scopeMatches ||
        scopedLoading ||
        scopedLoadFailed ||
        recordId === undefined;

    return (
        <div className="modern-tag-picker-pro__relational-shell">
            <ModernTagPicker
                parseResult={parseResult}
                externalRevision={externalRevision}
                suggestions={scopeMatches ? suggestions : EMPTY_TAGS}
                suggestionsMessage={scopeMatches ? searchMessage : undefined}
                suggestionsLoading={scopeMatches && searching}
                onSearchQueryChange={searchTags}
                configuration={configuration}
                readOnly={readOnly}
                disabled={relationalDisabled}
                masked={masked}
                loading={scopedLoading}
                allocatedWidth={allocatedWidth}
                onTagsChange={handleTagsChange}
            />

            {recordId === undefined && !masked ? (
                <ValidationMessage
                    message="Save the record before managing relational tags. No text fallback writes will be made."
                    severity="warning"
                />
            ) : null}

            {recordId !== undefined && !masked ? (
                <ValidationMessage
                    message="Relational tag changes are saved to Dataverse immediately and are not rolled back if the form is cancelled."
                    severity="info"
                />
            ) : null}

            {scopeMatches && operationMessage !== undefined ? (
                <ValidationMessage
                    message={operationMessage.message}
                    severity={operationMessage.severity}
                />
            ) : null}

            {scopeMatches && scopedLoadFailed && recordId !== undefined && !masked ? (
                <div className="modern-tag-picker-pro__relational-actions">
                    <button
                        type="button"
                        className="modern-tag-picker-pro__migration-button"
                        onClick={retryLoad}
                    >
                        Retry loading tags
                    </button>
                </div>
            ) : null}

            {migrationCandidates.length > 0 && !readOnly && !disabled && !masked ? (
                <div className="modern-tag-picker-pro__migration">
                    <span>
                        {scopedSelections.length === 0
                            ? `${migrationCandidates.length} tags are available in the bound text value and no relational assignments exist.`
                            : `${migrationCandidates.length} bound-text tags remain after the partial migration.`}
                    </span>
                    <button
                        type="button"
                        className="modern-tag-picker-pro__migration-button"
                        disabled={busy}
                        onClick={migrateTextTags}
                    >
                        {scopedSelections.length === 0
                            ? `Migrate ${migrationCandidates.length} tags`
                            : `Migrate remaining ${migrationCandidates.length} tags`}
                    </button>
                </div>
            ) : null}

            {recordId !== undefined && !textParseResult.isValid ? (
                <ValidationMessage
                    message="The bound text value is malformed and was not migrated. Relational assignments remain the source of truth."
                    severity="warning"
                />
            ) : null}
        </div>
    );
}

function createRelationalParseResult(tags: readonly Tag[]): TagParseResult {
    return Object.freeze({
        isValid: true,
        status: tags.length === 0 ? "empty" : "json",
        rawValue: null,
        tags: Object.freeze(tags.map((tag) => Object.freeze({ ...tag }))),
        issues: Object.freeze([]),
    });
}

function toTagIdentityKey(tag: Tag): string {
    return tag.id === undefined
        ? `name:${toTagComparisonKey(tag.name)}`
        : `id:${tag.id.replace(/[{}]/gu, "").toLowerCase()}`;
}

function getNextSortOrder(selections: readonly TagSelection[]): number {
    return selections.reduce(
        (highestSortOrder, selection) => Math.max(highestSortOrder, selection.sortOrder),
        -1
    ) + 1;
}

function validateMigrationSource(
    tags: readonly Tag[],
    configuration: TagPickerConfiguration
): string | undefined {
    const validatedTags: Tag[] = [];

    for (const tag of tags) {
        const validation = validateTag(tag.name, validatedTags, configuration);

        if (!validation.isValid) {
            return `The bound text tags cannot be migrated: ${validation.message}`;
        }

        if (countTagCharacters(toTagComparisonKey(validation.normalizedName)) > 250) {
            return "The bound text tags cannot be migrated: a normalized tag name exceeds the 250-character Dataverse column limit.";
        }

        validatedTags.push({ name: validation.normalizedName });
    }

    return undefined;
}

function describeDataverseError(error: unknown, fallback: string): string {
    const message = error instanceof Error
        ? error.message.trim()
        : typeof error === "string"
            ? error.trim()
            : "";

    if (/\b403\b|privilege|permission|access denied|not authorized/iu.test(message)) {
        return `${fallback} Your security role does not have the required Dataverse privileges.`;
    }

    return message.length === 0 ? fallback : `${fallback} ${message}`;
}
