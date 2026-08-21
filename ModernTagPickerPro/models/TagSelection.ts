import type { Tag } from "./Tag";

/** A tag selected for the current Dataverse row through an assignment record. */
export interface TagSelection {
    readonly tag: Tag;
    readonly assignmentId: string;
    readonly sortOrder: number;
}
