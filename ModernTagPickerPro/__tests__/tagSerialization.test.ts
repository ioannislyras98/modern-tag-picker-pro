import { describe, expect, it } from "vitest";
import type { Tag } from "../models/Tag";
import {
    parseStoredTags,
    serializeTags,
    TagSerializationError,
} from "../services/TagSerializationService";
import { TextTagRepository } from "../services/TextTagRepository";

describe("stored tag parsing", () => {
    it.each([null, undefined, "", " \t "])('parses empty input "%s"', (rawValue) => {
        const result = parseStoredTags(rawValue);

        expect(result).toMatchObject({ isValid: true, status: "empty", tags: [] });
        expect(result.rawValue).toBe(rawValue ?? null);
    });

    it("parses and normalizes valid JSON without losing Unicode text", () => {
        const rawValue =
            '[{"name":"  Urgent  ","color":"#d13438"},{"id":" gr-1 ","name":"Επείγον θέμα"}]';

        const result = parseStoredTags(rawValue);

        expect(result).toMatchObject({
            isValid: true,
            status: "json",
            rawValue,
            tags: [
                { name: "Urgent", color: "#D13438" },
                { id: "gr-1", name: "Επείγον θέμα" },
            ],
        });
        expect(Object.isFrozen(result.tags)).toBe(true);
        expect(Object.isFrozen(result.tags[0])).toBe(true);
    });

    it("parses legacy comma-separated values", () => {
        const result = parseStoredTags("Urgent, Finance,  Needs   Review");

        expect(result).toMatchObject({
            isValid: true,
            status: "legacy",
            tags: [{ name: "Urgent" }, { name: "Finance" }, { name: "Needs Review" }],
        });
    });

    it("deduplicates names case-insensitively while keeping the first value", () => {
        const result = parseStoredTags(
            '[{"name":"Urgent","color":"#D13438"},{"name":" urgent ","color":"#000"}]'
        );

        expect(result.tags).toEqual([{ name: "Urgent", color: "#D13438" }]);
        expect(result.issues).toContainEqual(
            expect.objectContaining({ code: "DUPLICATE_TAG_IGNORED", index: 1 })
        );
    });

    it("accepts an older JSON string-array shape with a diagnostic", () => {
        const result = parseStoredTags('["Urgent","Finance"]');

        expect(result.tags).toEqual([{ name: "Urgent" }, { name: "Finance" }]);
        expect(result.issues).toHaveLength(2);
        expect(result.issues[0]?.code).toBe("LEGACY_STRING_ITEM_CONVERTED");
    });

    it("replaces invalid supplied colours with the configured default", () => {
        const result = parseStoredTags('[{"name":"Urgent","color":"red"}]', {
            defaultTagColor: "#123",
        });

        expect(result.tags).toEqual([{ name: "Urgent", color: "#112233" }]);
        expect(result.issues[0]?.code).toBe("INVALID_COLOR_REPLACED");
    });

    it("marks malformed JSON invalid and preserves the exact source", () => {
        const rawValue = "  [{broken json]  ";
        const result = parseStoredTags(rawValue);

        expect(result).toMatchObject({
            isValid: false,
            status: "malformed",
            errorCode: "INVALID_JSON",
            rawValue,
            tags: [],
        });
    });

    it("rejects valid JSON with an incompatible shape", () => {
        expect(parseStoredTags('{"name":"Urgent"}')).toMatchObject({
            isValid: false,
            status: "malformed",
            errorCode: "INVALID_JSON_SHAPE",
        });
    });

    it("rejects an invalid item instead of silently dropping source data", () => {
        expect(parseStoredTags('[{"name":"Urgent"},{"color":"#fff"}]')).toMatchObject({
            isValid: false,
            status: "malformed",
            errorCode: "INVALID_TAG",
            tags: [],
        });
    });
});

describe("tag serialization", () => {
    it("emits compact, deterministic JSON with stable property ordering", () => {
        const tags: readonly Tag[] = [
            { id: " 1 ", name: " Urgent ", color: "#d13438" },
            { name: "Finance" },
        ];

        expect(serializeTags(tags)).toBe(
            '[{"name":"Urgent","color":"#D13438","id":"1"},{"name":"Finance"}]'
        );
        expect(serializeTags(tags)).toBe(serializeTags(tags));
    });

    it("does not mutate frozen input objects or arrays", () => {
        const tags = Object.freeze([
            Object.freeze({ id: " 1 ", name: " Urgent ", color: "#abc" }),
        ]);

        serializeTags(tags);

        expect(tags).toEqual([{ id: " 1 ", name: " Urgent ", color: "#abc" }]);
    });

    it("round-trips serialized data", () => {
        const tags: readonly Tag[] = [
            { id: "1", name: "Urgent", color: "#D13438" },
            { name: "Ελληνικά" },
        ];
        const serialized = serializeTags(tags);
        const parsed = parseStoredTags(serialized);

        expect(parsed).toMatchObject({ isValid: true, status: "json", tags });
    });

    it("rejects duplicates rather than silently deleting caller data", () => {
        expect(() => serializeTags([{ name: "Urgent" }, { name: "urgent" }])).toThrowError(
            TagSerializationError
        );

        try {
            serializeTags([{ name: "Urgent" }, { name: "urgent" }]);
        } catch (error: unknown) {
            expect(error).toMatchObject({ code: "DUPLICATE_TAG", index: 1 });
        }
    });
});

describe("TextTagRepository", () => {
    it("preserves a malformed raw value until the user deliberately changes tags", () => {
        const repository = new TextTagRepository();
        const rawValue = "[{broken]";
        const previous = repository.read(rawValue);

        expect(repository.getOutputValue(previous, [], false)).toBe(rawValue);
        expect(repository.getOutputValue(previous, [{ name: "Corrected" }], true)).toBe(
            '[{"name":"Corrected"}]'
        );
    });

    it("provides equivalent read/write and parse/serialize entry points", () => {
        const repository = new TextTagRepository({ defaultTagColor: "#123456" });
        const tags: readonly Tag[] = [{ name: "One", color: "invalid" }];

        expect(repository.write(tags)).toBe(repository.serialize(tags));
        expect(repository.read(repository.write(tags))).toEqual(repository.parse(repository.serialize(tags)));
    });
});
