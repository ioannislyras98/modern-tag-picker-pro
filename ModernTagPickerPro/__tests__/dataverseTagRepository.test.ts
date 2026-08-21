import { describe, expect, it } from "vitest";
import type { RelationalTagConfiguration } from "../models/RelationalTagConfiguration";
import { DataverseTagRepository } from "../services/DataverseTagRepository";

const TAG_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_TAG_ID = "22222222-2222-4222-8222-222222222222";
const RECORD_ID = "33333333-3333-4333-8333-333333333333";
const ASSIGNMENT_ID = "44444444-4444-4444-8444-444444444444";

const configuration: RelationalTagConfiguration = {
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
};

interface RetrieveCall {
    readonly entityType: string;
    readonly options?: string;
    readonly maxPageSize?: number;
}

interface MutationCall {
    readonly entityType: string;
    readonly id?: string;
    readonly data?: Readonly<Record<string, unknown>>;
}

class FakeWebApi implements ComponentFramework.WebApi {
    public readonly retrieveCalls: RetrieveCall[] = [];
    public readonly createCalls: MutationCall[] = [];
    public readonly deleteCalls: MutationCall[] = [];
    public readonly retrieveResults: (readonly Readonly<Record<string, unknown>>[])[] = [];
    public readonly createResults: (ComponentFramework.LookupValue | Error)[] = [];

    public createRecord(
        entityType: string,
        data: ComponentFramework.WebApi.Entity
    ): Promise<ComponentFramework.LookupValue> {
        this.createCalls.push({
            entityType,
            data: Object.freeze({ ...(data as unknown as Record<string, unknown>) }),
        });
        const result = this.createResults.shift();

        if (result instanceof Error) {
            return Promise.reject(result);
        }

        return Promise.resolve(result ?? { id: ASSIGNMENT_ID, entityType });
    }

    public deleteRecord(entityType: string, id: string): Promise<ComponentFramework.LookupValue> {
        this.deleteCalls.push({ entityType, id });
        return Promise.resolve({ entityType, id });
    }

    public updateRecord(
        entityType: string,
        id: string,
        _data: ComponentFramework.WebApi.Entity
    ): Promise<ComponentFramework.LookupValue> {
        return Promise.resolve({ entityType, id });
    }

    public retrieveMultipleRecords(
        entityType: string,
        options?: string,
        maxPageSize?: number
    ): Promise<ComponentFramework.WebApi.RetrieveMultipleResponse> {
        this.retrieveCalls.push({ entityType, options, maxPageSize });
        const records = this.retrieveResults.shift() ?? [];
        return Promise.resolve({
            entities: records as ComponentFramework.WebApi.Entity[],
            nextLink: "",
        });
    }

    public retrieveRecord(
        _entityType: string,
        _id: string,
        _options?: string
    ): Promise<ComponentFramework.WebApi.Entity> {
        return Promise.resolve({});
    }
}

describe("DataverseTagRepository", () => {
    it("searches active tags with a bounded, escaped, normalized OData query", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([
            {
                mtp_tagid: `{${TAG_ID.toUpperCase()}}`,
                mtp_name: "O'Brien",
                mtp_color: "#abc",
            },
        ]);
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.search(" o'brien ", 1000);
        const call = webApi.retrieveCalls[0];
        const decodedOptions = decodeURIComponent(call?.options ?? "");

        expect(call).toMatchObject({ entityType: "mtp_tag", maxPageSize: 50 });
        expect(decodedOptions).toContain("$select=mtp_tagid,mtp_name,mtp_color");
        expect(decodedOptions).toContain("statecode eq 0");
        expect(decodedOptions).toContain("contains(mtp_normalizedname,'O''BRIEN')");
        expect(decodedOptions).toContain("$orderby=mtp_name asc");
        expect(decodedOptions).toContain("$top=50");
        expect(result).toEqual([{ id: TAG_ID, name: "O'Brien", color: "#AABBCC" }]);
        expect(Object.isFrozen(result)).toBe(true);
        expect(Object.isFrozen(result[0])).toBe(true);
    });

    it("lists active tags when the dropdown query is empty", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([]);
        const repository = new DataverseTagRepository(webApi, configuration);

        await repository.search("", 10);

        const decodedOptions = decodeURIComponent(webApi.retrieveCalls[0]?.options ?? "");
        expect(decodedOptions).toContain("$filter=statecode eq 0");
        expect(decodedOptions).not.toContain("contains(");
    });

    it("finds an active tag by its exact comparison key", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([
            { mtp_tagid: TAG_ID, mtp_name: "Needs Review", mtp_color: null },
        ]);
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.findByNormalizedName(" needs   review ");

        expect(result).toEqual({ id: TAG_ID, name: "Needs Review" });
        expect(decodeURIComponent(webApi.retrieveCalls[0]?.options ?? "")).toContain(
            "mtp_normalizedname eq 'NEEDS REVIEW'"
        );
    });

    it("returns an existing catalog tag without creating a duplicate", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([
            { mtp_tagid: TAG_ID, mtp_name: "Finance", mtp_color: "#123456" },
        ]);
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.getOrCreateTag({ name: " finance " });

        expect(result.id).toBe(TAG_ID);
        expect(webApi.createCalls).toHaveLength(0);
    });

    it("creates a catalog tag with display, comparison, and colour fields", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([]);
        webApi.createResults.push({ id: `{${TAG_ID}}`, entityType: "mtp_tag" });
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.getOrCreateTag({ name: "  Needs   Review ", color: "#0fc" });

        expect(webApi.createCalls[0]).toEqual({
            entityType: "mtp_tag",
            data: {
                mtp_name: "Needs Review",
                mtp_normalizedname: "NEEDS REVIEW",
                mtp_color: "#00FFCC",
            },
        });
        expect(result).toEqual({ id: TAG_ID, name: "Needs Review", color: "#00FFCC" });
        expect(Object.isFrozen(result)).toBe(true);
    });

    it("re-queries and returns the winning row after a create conflict", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([], [
            { mtp_tagid: SECOND_TAG_ID, mtp_name: "Urgent", mtp_color: "#FF0000" },
        ]);
        webApi.createResults.push(new Error("duplicate alternate key"));
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.getOrCreateTag({ name: "Urgent", color: "#FF0000" });

        expect(result.id).toBe(SECOND_TAG_ID);
        expect(webApi.retrieveCalls).toHaveLength(2);
    });

    it("rejects a normalized name that expands beyond the Dataverse column limit", async () => {
        const webApi = new FakeWebApi();
        const repository = new DataverseTagRepository(webApi, configuration);

        await expect(repository.getOrCreateTag({ name: "ß".repeat(250) })).rejects.toThrow(
            "normalized tag name cannot exceed 250 characters"
        );
        expect(webApi.retrieveCalls).toHaveLength(0);
        expect(webApi.createCalls).toHaveLength(0);
    });

    it("rejects a display name beyond the Dataverse column limit", async () => {
        const webApi = new FakeWebApi();
        const repository = new DataverseTagRepository(webApi, configuration);

        await expect(repository.getOrCreateTag({ name: "a".repeat(251) })).rejects.toThrow(
            "tag name cannot exceed 250 characters"
        );
        expect(webApi.retrieveCalls).toHaveLength(0);
        expect(webApi.createCalls).toHaveLength(0);
    });

    it("loads selected tags through the assignment navigation property", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([
            {
                mtp_tagassignmentid: ASSIGNMENT_ID,
                mtp_sortorder: 2,
                _mtp_tag_value: TAG_ID,
                mtp_Tag: { mtp_tagid: TAG_ID, mtp_name: "Urgent", mtp_color: "#FF0000" },
            },
        ]);
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.loadSelected(`{${RECORD_ID}}`);
        const options = decodeURIComponent(webApi.retrieveCalls[0]?.options ?? "");

        expect(options).toContain("$expand=mtp_Tag($select=mtp_tagid,mtp_name,mtp_color)");
        expect(options).toContain(`_mtp_workitem_value eq ${RECORD_ID}`);
        expect(options).not.toContain("mtp_Tag/statecode eq 0");
        expect(options).toContain("$orderby=mtp_sortorder asc");
        expect(result).toEqual([
            {
                assignmentId: ASSIGNMENT_ID,
                sortOrder: 2,
                tag: { id: TAG_ID, name: "Urgent", color: "#FF0000" },
            },
        ]);
        expect(Object.isFrozen(result)).toBe(true);
        expect(Object.isFrozen(result[0]?.tag)).toBe(true);
    });

    it("creates only an assignment and uses configured navigation/entity-set bindings", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([]);
        webApi.createResults.push({ id: ASSIGNMENT_ID, entityType: "mtp_tagassignment" });
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.assign(
            RECORD_ID,
            { id: `{${TAG_ID.toUpperCase()}}`, name: "Urgent" },
            3
        );

        expect(webApi.createCalls[0]).toEqual({
            entityType: "mtp_tagassignment",
            data: {
                mtp_sortorder: 3,
                "mtp_Tag@odata.bind": `/mtp_tags(${TAG_ID})`,
                "mtp_WorkItem@odata.bind": `/mtp_workitems(${RECORD_ID})`,
            },
        });
        expect(result).toEqual({
            assignmentId: ASSIGNMENT_ID,
            tag: { id: TAG_ID, name: "Urgent" },
            sortOrder: 3,
        });
    });

    it("re-queries an assignment after a concurrent-create conflict", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([], [
            { mtp_tagassignmentid: ASSIGNMENT_ID, mtp_sortorder: 8 },
        ]);
        webApi.createResults.push(new Error("duplicate assignment key"));
        const repository = new DataverseTagRepository(webApi, configuration);

        const result = await repository.assign(RECORD_ID, { id: TAG_ID, name: "Urgent" }, 9);

        expect(result.sortOrder).toBe(8);
        expect(result.assignmentId).toBe(ASSIGNMENT_ID);
        expect(webApi.retrieveCalls).toHaveLength(2);
    });

    it("deletes only the assignment row when a tag is removed", async () => {
        const webApi = new FakeWebApi();
        const repository = new DataverseTagRepository(webApi, configuration);

        await repository.unassign(`{${ASSIGNMENT_ID.toUpperCase()}}`);

        expect(webApi.deleteCalls).toEqual([
            { entityType: "mtp_tagassignment", id: ASSIGNMENT_ID },
        ]);
    });

    it("rejects unpersisted tags and invalid sort values before making mutations", async () => {
        const webApi = new FakeWebApi();
        const repository = new DataverseTagRepository(webApi, configuration);

        await expect(repository.assign(RECORD_ID, { name: "Urgent" }, 1)).rejects.toMatchObject({
            code: "INVALID_TAG",
        });
        await expect(
            repository.assign(RECORD_ID, { id: TAG_ID, name: "Urgent" }, -1)
        ).rejects.toMatchObject({ code: "INVALID_SORT_ORDER" });
        expect(webApi.createCalls).toHaveLength(0);
    });

    it("fails safely when Dataverse returns a malformed tag row", async () => {
        const webApi = new FakeWebApi();
        webApi.retrieveResults.push([{ mtp_tagid: "not-a-guid", mtp_name: "Broken" }]);
        const repository = new DataverseTagRepository(webApi, configuration);

        await expect(repository.search("Broken")).rejects.toMatchObject({
            code: "INVALID_RESPONSE",
        });
    });
});
