import type { Tag } from "../models/Tag";
import type { TagParseResult } from "../models/TagParseResult";
import type { ITagRepository } from "./ITagRepository";
import {
    TagSerializationService,
    type TagSerializationOptions,
} from "./TagSerializationService";

export class TextTagRepository implements ITagRepository {
    private readonly serializationService: TagSerializationService;

    public constructor(options: TagSerializationOptions = {}) {
        this.serializationService = new TagSerializationService(options);
    }

    public read(rawValue: string | null | undefined): TagParseResult {
        return this.serializationService.parse(rawValue);
    }

    public write(tags: readonly Tag[]): string {
        return this.serializationService.serialize(tags);
    }

    public getOutputValue(
        previous: TagParseResult,
        tags: readonly Tag[],
        hasUserChanges: boolean
    ): string | null {
        return this.serializationService.getOutputValue(previous, tags, hasUserChanges);
    }

    public parse(rawValue: string | null | undefined): TagParseResult {
        return this.read(rawValue);
    }

    public serialize(tags: readonly Tag[]): string {
        return this.write(tags);
    }
}
