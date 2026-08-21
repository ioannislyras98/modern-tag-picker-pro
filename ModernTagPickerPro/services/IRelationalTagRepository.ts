import type { Tag } from "../models/Tag";
import type { TagSelection } from "../models/TagSelection";

export interface IRelationalTagRepository {
    loadSelected(recordId: string): Promise<readonly TagSelection[]>;
    search(query: string, limit?: number): Promise<readonly Tag[]>;
    findByNormalizedName(normalizedName: string): Promise<Tag | undefined>;
    getOrCreateTag(candidate: Tag): Promise<Tag>;
    assign(recordId: string, tag: Tag, sortOrder: number): Promise<TagSelection>;
    unassign(assignmentId: string): Promise<void>;
}
