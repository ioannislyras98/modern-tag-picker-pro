import { describe, expect, it } from "vitest";
import { parseRelationalTagConfiguration } from "../adapters/relationalConfiguration";

const validConfiguration = {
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

describe("relational configuration", () => {
    it("parses and deeply freezes a complete table mapping", () => {
        const result = parseRelationalTagConfiguration(JSON.stringify(validConfiguration));

        expect(result).toEqual({
            isValid: true,
            configuration: validConfiguration,
            errors: [],
        });
        expect(result.isValid && Object.isFrozen(result.configuration)).toBe(true);
        expect(result.isValid && Object.isFrozen(result.configuration.tag)).toBe(true);
        expect(Object.isFrozen(result.errors)).toBe(true);
    });

    it("returns a maker-readable error for empty and malformed JSON", () => {
        const emptyResult = parseRelationalTagConfiguration("  ");
        const malformedResult = parseRelationalTagConfiguration('{"tag":');

        expect(emptyResult.isValid).toBe(false);
        expect(emptyResult.errors[0]).toMatchObject({
            code: "EMPTY_CONFIGURATION",
            path: "$",
        });
        expect(malformedResult.errors[0]).toMatchObject({ code: "INVALID_JSON", path: "$" });
    });

    it("reports every missing required property with its exact JSON path", () => {
        const invalid = {
            ...validConfiguration,
            tag: { table: "mtp_tag" },
        };
        const result = parseRelationalTagConfiguration(JSON.stringify(invalid));

        expect(result.isValid).toBe(false);
        expect(result.errors.map((error) => error.path)).toEqual([
            "tag.entitySet",
            "tag.id",
            "tag.name",
            "tag.normalizedName",
            "tag.color",
        ]);
        expect(result.errors.every((error) => Object.isFrozen(error))).toBe(true);
    });

    it("rejects OData injection characters in every identifier class", () => {
        const invalid = {
            ...validConfiguration,
            tag: { ...validConfiguration.tag, table: "mtp_tag?$filter=statecode" },
            assignment: {
                ...validConfiguration.assignment,
                tagNavigation: "mtp_Tag/ownerid",
            },
            record: { ...validConfiguration.record, entitySet: "mtp_workitems;drop" },
        };
        const result = parseRelationalTagConfiguration(JSON.stringify(invalid));

        expect(result.isValid).toBe(false);
        expect(result.errors).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ code: "INVALID_IDENTIFIER", path: "tag.table" }),
                expect.objectContaining({
                    code: "INVALID_IDENTIFIER",
                    path: "assignment.tagNavigation",
                }),
                expect.objectContaining({
                    code: "INVALID_IDENTIFIER",
                    path: "record.entitySet",
                }),
            ])
        );
    });

    it("rejects arrays, non-string values, and misspelled properties", () => {
        const invalid = {
            ...validConfiguration,
            tag: { ...validConfiguration.tag, colour: "mtp_colour", color: 42 },
            assignment: [],
        };
        const result = parseRelationalTagConfiguration(JSON.stringify(invalid));

        expect(result.isValid).toBe(false);
        expect(result.errors).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ code: "UNKNOWN_PROPERTY", path: "tag.colour" }),
                expect.objectContaining({ code: "INVALID_IDENTIFIER", path: "tag.color" }),
                expect.objectContaining({ code: "INVALID_SHAPE", path: "assignment" }),
            ])
        );
    });
});
