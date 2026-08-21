import * as React from "react";
import type { Tag } from "../models/Tag";
import { getReadableTextColor, resolveTagColor } from "../utils/colorValidation";

export interface TagChipProps {
    readonly tag: Tag;
    readonly defaultColor: string;
    readonly removable: boolean;
    readonly onRemove: (tag: Tag) => void;
}

export const TagChip = React.memo(function TagChip(props: TagChipProps): React.ReactElement {
    const { defaultColor, onRemove, removable, tag } = props;
    const backgroundColor = resolveTagColor(tag.color, defaultColor);
    const color = getReadableTextColor(backgroundColor);

    return (
        <span className="modern-tag-picker-pro__chip" style={{ backgroundColor, color }} title={tag.name}>
            <span className="modern-tag-picker-pro__chip-name">{tag.name}</span>
            {removable ? (
                <button
                    type="button"
                    className="modern-tag-picker-pro__chip-remove"
                    aria-label={`Remove ${tag.name}`}
                    onClick={() => onRemove(tag)}
                >
                    <span className="modern-tag-picker-pro__chip-remove-glyph" aria-hidden="true">&times;</span>
                </button>
            ) : null}
        </span>
    );
});
