import type { Tag } from "../models/Tag";
import type { TagParseResult } from "../models/TagParseResult";

export interface ITagRepository {
    read(rawValue: string | null | undefined): TagParseResult;
    write(tags: readonly Tag[]): string;
    getOutputValue(
        previous: TagParseResult,
        tags: readonly Tag[],
        hasUserChanges: boolean
    ): string | null;
}
