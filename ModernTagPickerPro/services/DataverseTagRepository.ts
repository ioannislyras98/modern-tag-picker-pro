import type { RelationalTagConfiguration } from "../models/RelationalTagConfiguration";
import type { Tag } from "../models/Tag";
import type { TagSelection } from "../models/TagSelection";
import { normalizeHexColor } from "../utils/colorValidation";
import {
    escapeODataStringLiteral,
    normalizeDataverseGuid,
} from "../utils/dataverseIdentifiers";
import {
    countTagCharacters,
    normalizeTagName,
    toTagComparisonKey,
} from "../utils/tagNormalization";
import type { IRelationalTagRepository } from "./IRelationalTagRepository";

const DEFAULT_SEARCH_LIMIT = 50;
const MAXIMUM_SEARCH_LIMIT = 50;
const MAXIMUM_SELECTED_TAGS = 5000;
const MAXIMUM_TAG_NAME_LENGTH = 250;
const MAXIMUM_NORMALIZED_NAME_LENGTH = 250;

export type DataverseTagRepositoryErrorCode =
    | "INVALID_TAG"
    | "INVALID_SORT_ORDER"
    | "INVALID_RESPONSE";

export class DataverseTagRepositoryError extends Error {
    public readonly code: DataverseTagRepositoryErrorCode;

    public constructor(code: DataverseTagRepositoryErrorCode, message: string) {
        super(message);
        this.name = "DataverseTagRepositoryError";
        this.code = code;
    }
}

/** Dataverse Web API implementation for a normalized tag/assignment schema. */
export class DataverseTagRepository implements IRelationalTagRepository {
    public constructor(
        private readonly webApi: ComponentFramework.WebApi,
        private readonly configuration: RelationalTagConfiguration
    ) {}

    public async loadSelected(recordId: string): Promise<readonly TagSelection[]> {
        const normalizedRecordId = normalizeDataverseGuid(recordId);
        const { assignment, tag } = this.configuration;
        const recordLookup = lookupValueProperty(assignment.recordLookup);
        const filter = `${recordLookup} eq ${normalizedRecordId}`;
        const expand = `${assignment.tagNavigation}($select=${tag.id},${tag.name},${tag.color})`;
        const options = createODataOptions({
            select: [assignment.id, assignment.sortOrder, lookupValueProperty(assignment.tagLookup)],
            expand,
            filter,
            orderBy: `${assignment.sortOrder} asc`,
            top: MAXIMUM_SELECTED_TAGS,
        });
        const response = await this.webApi.retrieveMultipleRecords(
            assignment.table,
            options,
            MAXIMUM_SELECTED_TAGS
        );
        const entities = response.entities as unknown as readonly unknown[];
        const selections = entities.map((entity) =>
            this.mapSelectionRecord(asEntityRecord(entity), assignment.tagNavigation)
        );

        return Object.freeze(selections);
    }

    public async search(
        query: string,
        limit: number = DEFAULT_SEARCH_LIMIT
    ): Promise<readonly Tag[]> {
        const safeLimit = normalizeSearchLimit(limit);
        const normalizedQuery = toTagComparisonKey(query);
        const { tag } = this.configuration;
        const filters = ["statecode eq 0"];

        if (normalizedQuery.length > 0) {
            filters.push(
                `contains(${tag.normalizedName},'${escapeODataStringLiteral(normalizedQuery)}')`
            );
        }

        const options = createODataOptions({
            select: [tag.id, tag.name, tag.color],
            filter: filters.join(" and "),
            orderBy: `${tag.name} asc`,
            top: safeLimit,
        });
        const response = await this.webApi.retrieveMultipleRecords(tag.table, options, safeLimit);
        const entities = response.entities as unknown as readonly unknown[];
        const tags = entities.map((entity) => this.mapTagRecord(asEntityRecord(entity)));

        return Object.freeze(tags);
    }

    public async findByNormalizedName(normalizedName: string): Promise<Tag | undefined> {
        const comparisonKey = toTagComparisonKey(normalizedName);

        if (comparisonKey.length === 0) {
            return undefined;
        }

        const { tag } = this.configuration;
        const filter = `statecode eq 0 and ${tag.normalizedName} eq '${escapeODataStringLiteral(comparisonKey)}'`;
        const options = createODataOptions({
            select: [tag.id, tag.name, tag.color],
            filter,
            orderBy: `${tag.name} asc`,
            top: 1,
        });
        const response = await this.webApi.retrieveMultipleRecords(tag.table, options, 1);
        const entities = response.entities as unknown as readonly unknown[];
        const firstEntity = entities[0];

        return firstEntity === undefined ? undefined : this.mapTagRecord(asEntityRecord(firstEntity));
    }

    public async getOrCreateTag(candidate: Tag): Promise<Tag> {
        const preparedCandidate = prepareCandidate(candidate);

        if (preparedCandidate.id !== undefined) {
            return preparedCandidate;
        }

        if (countTagCharacters(preparedCandidate.name) > MAXIMUM_TAG_NAME_LENGTH) {
            throw new DataverseTagRepositoryError(
                "INVALID_TAG",
                `The tag name cannot exceed ${MAXIMUM_TAG_NAME_LENGTH} characters.`
            );
        }

        const comparisonKey = toTagComparisonKey(preparedCandidate.name);

        if (countTagCharacters(comparisonKey) > MAXIMUM_NORMALIZED_NAME_LENGTH) {
            throw new DataverseTagRepositoryError(
                "INVALID_TAG",
                `The normalized tag name cannot exceed ${MAXIMUM_NORMALIZED_NAME_LENGTH} characters.`
            );
        }

        const existingTag = await this.findByNormalizedName(preparedCandidate.name);

        if (existingTag !== undefined) {
            return existingTag;
        }

        const { tag } = this.configuration;
        const data: Record<string, unknown> = {
            [tag.name]: preparedCandidate.name,
            [tag.normalizedName]: comparisonKey,
        };

        if (preparedCandidate.color !== undefined) {
            data[tag.color] = preparedCandidate.color;
        }

        try {
            const createdRecord = await this.webApi.createRecord(tag.table, data);
            return freezeTag({
                id: normalizeDataverseGuid(createdRecord.id),
                name: preparedCandidate.name,
                color: preparedCandidate.color,
            });
        } catch (error: unknown) {
            const conflictingTag = await this.tryFindByNormalizedName(preparedCandidate.name);

            if (conflictingTag !== undefined) {
                return conflictingTag;
            }

            throw error;
        }
    }

    public async assign(recordId: string, tag: Tag, sortOrder: number): Promise<TagSelection> {
        const normalizedRecordId = normalizeDataverseGuid(recordId);
        const preparedTag = prepareCandidate(tag);

        if (preparedTag.id === undefined) {
            throw new DataverseTagRepositoryError(
                "INVALID_TAG",
                "A persisted tag ID is required before an assignment can be created."
            );
        }

        if (!Number.isSafeInteger(sortOrder) || sortOrder < 0) {
            throw new DataverseTagRepositoryError(
                "INVALID_SORT_ORDER",
                "Tag assignment sort order must be a non-negative whole number."
            );
        }

        const existingAssignment = await this.findAssignment(
            normalizedRecordId,
            preparedTag,
            preparedTag.id
        );

        if (existingAssignment !== undefined) {
            return existingAssignment;
        }

        const { assignment, record, tag: tagConfiguration } = this.configuration;
        const data: Record<string, unknown> = {
            [assignment.sortOrder]: sortOrder,
            [`${assignment.tagNavigation}@odata.bind`]: `/${tagConfiguration.entitySet}(${preparedTag.id})`,
            [`${assignment.recordNavigation}@odata.bind`]: `/${record.entitySet}(${normalizedRecordId})`,
        };

        try {
            const createdRecord = await this.webApi.createRecord(assignment.table, data);
            return freezeSelection({
                assignmentId: normalizeDataverseGuid(createdRecord.id),
                tag: preparedTag,
                sortOrder,
            });
        } catch (error: unknown) {
            const conflictingAssignment = await this.tryFindAssignment(
                normalizedRecordId,
                preparedTag,
                preparedTag.id
            );

            if (conflictingAssignment !== undefined) {
                return conflictingAssignment;
            }

            throw error;
        }
    }

    public async unassign(assignmentId: string): Promise<void> {
        const normalizedAssignmentId = normalizeDataverseGuid(assignmentId);
        await this.webApi.deleteRecord(this.configuration.assignment.table, normalizedAssignmentId);
    }

    private mapTagRecord(record: Readonly<Record<string, unknown>>): Tag {
        const { tag } = this.configuration;
        const id = readGuid(record, tag.id, `tag field "${tag.id}"`);
        const name = readNonEmptyString(record, tag.name, `tag field "${tag.name}"`);
        const rawColor = record[tag.color];
        let color: string | undefined;

        if (rawColor !== null && rawColor !== undefined && rawColor !== "") {
            color = normalizeHexColor(rawColor);

            if (color === undefined) {
                throw invalidResponse(`Tag field "${tag.color}" must contain a CSS hex colour.`);
            }
        }

        return freezeTag({ id, name, color });
    }

    private mapSelectionRecord(
        record: Readonly<Record<string, unknown>>,
        tagNavigation: string
    ): TagSelection {
        const { assignment } = this.configuration;
        const assignmentId = readGuid(
            record,
            assignment.id,
            `assignment field "${assignment.id}"`
        );
        const sortOrder = readNonNegativeInteger(
            record,
            assignment.sortOrder,
            `assignment field "${assignment.sortOrder}"`
        );
        const tagRecord = asEntityRecord(record[tagNavigation]);

        return freezeSelection({
            assignmentId,
            sortOrder,
            tag: this.mapTagRecord(tagRecord),
        });
    }

    private async findAssignment(
        recordId: string,
        tag: Tag,
        tagId: string
    ): Promise<TagSelection | undefined> {
        const { assignment } = this.configuration;
        const filter = `${lookupValueProperty(assignment.recordLookup)} eq ${recordId} and ${lookupValueProperty(assignment.tagLookup)} eq ${tagId}`;
        const options = createODataOptions({
            select: [assignment.id, assignment.sortOrder],
            filter,
            orderBy: `${assignment.sortOrder} asc`,
            top: 1,
        });
        const response = await this.webApi.retrieveMultipleRecords(assignment.table, options, 1);
        const entities = response.entities as unknown as readonly unknown[];
        const firstEntity = entities[0];

        if (firstEntity === undefined) {
            return undefined;
        }

        const record = asEntityRecord(firstEntity);
        return freezeSelection({
            assignmentId: readGuid(
                record,
                assignment.id,
                `assignment field "${assignment.id}"`
            ),
            sortOrder: readNonNegativeInteger(
                record,
                assignment.sortOrder,
                `assignment field "${assignment.sortOrder}"`
            ),
            tag,
        });
    }

    private async tryFindByNormalizedName(name: string): Promise<Tag | undefined> {
        try {
            return await this.findByNormalizedName(name);
        } catch {
            return undefined;
        }
    }

    private async tryFindAssignment(
        recordId: string,
        tag: Tag,
        tagId: string
    ): Promise<TagSelection | undefined> {
        try {
            return await this.findAssignment(recordId, tag, tagId);
        } catch {
            return undefined;
        }
    }
}

interface PreparedTag {
    readonly id?: string;
    readonly name: string;
    readonly color?: string;
}

interface ODataOptions {
    readonly select: readonly string[];
    readonly expand?: string;
    readonly filter: string;
    readonly orderBy: string;
    readonly top: number;
}

function prepareCandidate(candidate: Tag): Tag {
    const name = normalizeTagName(candidate.name);

    if (name.length === 0) {
        throw new DataverseTagRepositoryError("INVALID_TAG", "Tag name cannot be empty.");
    }

    const prepared: PreparedTag = { name };

    if (candidate.id !== undefined) {
        Object.assign(prepared, { id: normalizeDataverseGuid(candidate.id) });
    }

    if (candidate.color !== undefined) {
        const color = normalizeHexColor(candidate.color);

        if (color === undefined) {
            throw new DataverseTagRepositoryError(
                "INVALID_TAG",
                "Tag colour must be a three- or six-digit CSS hex value."
            );
        }

        Object.assign(prepared, { color });
    }

    return freezeTag(prepared);
}

function freezeTag(tag: PreparedTag): Tag {
    const frozenTag: { id?: string; name: string; color?: string } = { name: tag.name };

    if (tag.id !== undefined) {
        frozenTag.id = tag.id;
    }

    if (tag.color !== undefined) {
        frozenTag.color = tag.color;
    }

    return Object.freeze(frozenTag);
}

function freezeSelection(selection: TagSelection): TagSelection {
    return Object.freeze({
        assignmentId: selection.assignmentId,
        tag: freezeTag(selection.tag),
        sortOrder: selection.sortOrder,
    });
}

function normalizeSearchLimit(limit: number): number {
    if (!Number.isFinite(limit)) {
        return DEFAULT_SEARCH_LIMIT;
    }

    return Math.min(MAXIMUM_SEARCH_LIMIT, Math.max(1, Math.floor(limit)));
}

function lookupValueProperty(lookupLogicalName: string): string {
    return `_${lookupLogicalName}_value`;
}

function createODataOptions(options: ODataOptions): string {
    const parts = [`$select=${options.select.join(",")}`];

    if (options.expand !== undefined) {
        parts.push(`$expand=${options.expand}`);
    }

    parts.push(`$filter=${encodeURIComponent(options.filter)}`);
    parts.push(`$orderby=${encodeURIComponent(options.orderBy)}`);
    parts.push(`$top=${options.top}`);
    return `?${parts.join("&")}`;
}

function asEntityRecord(value: unknown): Readonly<Record<string, unknown>> {
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
        throw invalidResponse("Dataverse returned a record in an unexpected format.");
    }

    return value as Readonly<Record<string, unknown>>;
}

function readGuid(
    record: Readonly<Record<string, unknown>>,
    propertyName: string,
    description: string
): string {
    const value = record[propertyName];

    if (typeof value !== "string") {
        throw invalidResponse(`Dataverse ${description} is missing or is not a GUID.`);
    }

    try {
        return normalizeDataverseGuid(value);
    } catch {
        throw invalidResponse(`Dataverse ${description} is not a valid GUID.`);
    }
}

function readNonEmptyString(
    record: Readonly<Record<string, unknown>>,
    propertyName: string,
    description: string
): string {
    const value = record[propertyName];

    if (typeof value !== "string" || normalizeTagName(value).length === 0) {
        throw invalidResponse(`Dataverse ${description} is missing or empty.`);
    }

    return normalizeTagName(value);
}

function readNonNegativeInteger(
    record: Readonly<Record<string, unknown>>,
    propertyName: string,
    description: string
): number {
    const value = record[propertyName];

    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
        throw invalidResponse(`Dataverse ${description} must be a non-negative whole number.`);
    }

    return value;
}

function invalidResponse(message: string): DataverseTagRepositoryError {
    return new DataverseTagRepositoryError("INVALID_RESPONSE", message);
}
