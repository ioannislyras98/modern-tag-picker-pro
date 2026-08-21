export {
    FALLBACK_TAG_COLOR,
    getContrastRatio,
    getReadableTextColor,
    isValidHexColor,
    normalizeHexColor,
    resolveTagColor,
} from "./colorValidation";
export { deduplicateTags, findDuplicateTag, isDuplicateTag } from "./duplicateDetection";
export { escapeODataStringLiteral, normalizeDataverseGuid } from "./dataverseIdentifiers";
export { filterTagSuggestions, hasExactSuggestionMatch } from "./suggestionFiltering";
export {
    areTagNamesEqual,
    countTagCharacters,
    normalizeTagName,
    toTagComparisonKey,
} from "./tagNormalization";
export { validateTag, type TagValidationLimits } from "./tagValidation";
