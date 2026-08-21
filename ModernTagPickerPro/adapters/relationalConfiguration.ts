import type {
    RelationalAssignmentTableConfiguration,
    RelationalRecordConfiguration,
    RelationalTagConfiguration,
    RelationalTagConfigurationError,
    RelationalTagConfigurationErrorCode,
    RelationalTagConfigurationParseResult,
    RelationalTagTableConfiguration,
} from "../models/RelationalTagConfiguration";

const DATAVERSE_IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]{0,127}$/u;

const ROOT_PROPERTIES = Object.freeze(["tag", "assignment", "record"] as const);
const TAG_PROPERTIES = Object.freeze([
    "table",
    "entitySet",
    "id",
    "name",
    "normalizedName",
    "color",
] as const);
const ASSIGNMENT_PROPERTIES = Object.freeze([
    "table",
    "id",
    "tagLookup",
    "tagNavigation",
    "recordLookup",
    "recordNavigation",
    "sortOrder",
] as const);
const RECORD_PROPERTIES = Object.freeze(["table", "entitySet"] as const);

/**
 * Parses the maker-facing relational configuration without throwing. Every
 * returned error includes the exact JSON path that needs to be corrected.
 */
export function parseRelationalTagConfiguration(
    rawValue: string | null | undefined
): RelationalTagConfigurationParseResult {
    if (rawValue === null || rawValue === undefined || rawValue.trim().length === 0) {
        return invalidResult([
            createError(
                "EMPTY_CONFIGURATION",
                "$",
                "Relational tag configuration is required. Paste the JSON table and column mapping."
            ),
        ]);
    }

    let parsedValue: unknown;

    try {
        parsedValue = JSON.parse(rawValue) as unknown;
    } catch {
        return invalidResult([
            createError(
                "INVALID_JSON",
                "$",
                "Relational tag configuration is not valid JSON. Check commas, quotes, and braces."
            ),
        ]);
    }

    if (!isRecord(parsedValue)) {
        return invalidResult([
            createError(
                "INVALID_SHAPE",
                "$",
                "Relational tag configuration must be a JSON object with tag, assignment, and record sections."
            ),
        ]);
    }

    const errors: RelationalTagConfigurationError[] = [];
    validateKnownProperties(parsedValue, ROOT_PROPERTIES, "$", errors);
    const tag = readTagConfiguration(parsedValue.tag, errors);
    const assignment = readAssignmentConfiguration(parsedValue.assignment, errors);
    const record = readRecordConfiguration(parsedValue.record, errors);

    if (errors.length > 0 || tag === undefined || assignment === undefined || record === undefined) {
        return invalidResult(errors);
    }

    return Object.freeze({
        isValid: true,
        configuration: Object.freeze({ tag, assignment, record }),
        errors: Object.freeze([]),
    });
}

function readTagConfiguration(
    value: unknown,
    errors: RelationalTagConfigurationError[]
): RelationalTagTableConfiguration | undefined {
    const section = readSection(value, "tag", TAG_PROPERTIES, errors);

    if (section === undefined) {
        return undefined;
    }

    const table = readIdentifier(section, "tag.table", errors);
    const entitySet = readIdentifier(section, "tag.entitySet", errors);
    const id = readIdentifier(section, "tag.id", errors);
    const name = readIdentifier(section, "tag.name", errors);
    const normalizedName = readIdentifier(section, "tag.normalizedName", errors);
    const color = readIdentifier(section, "tag.color", errors);

    if (
        table === undefined ||
        entitySet === undefined ||
        id === undefined ||
        name === undefined ||
        normalizedName === undefined ||
        color === undefined
    ) {
        return undefined;
    }

    return Object.freeze({ table, entitySet, id, name, normalizedName, color });
}

function readAssignmentConfiguration(
    value: unknown,
    errors: RelationalTagConfigurationError[]
): RelationalAssignmentTableConfiguration | undefined {
    const section = readSection(value, "assignment", ASSIGNMENT_PROPERTIES, errors);

    if (section === undefined) {
        return undefined;
    }

    const table = readIdentifier(section, "assignment.table", errors);
    const id = readIdentifier(section, "assignment.id", errors);
    const tagLookup = readIdentifier(section, "assignment.tagLookup", errors);
    const tagNavigation = readIdentifier(section, "assignment.tagNavigation", errors);
    const recordLookup = readIdentifier(section, "assignment.recordLookup", errors);
    const recordNavigation = readIdentifier(section, "assignment.recordNavigation", errors);
    const sortOrder = readIdentifier(section, "assignment.sortOrder", errors);

    if (
        table === undefined ||
        id === undefined ||
        tagLookup === undefined ||
        tagNavigation === undefined ||
        recordLookup === undefined ||
        recordNavigation === undefined ||
        sortOrder === undefined
    ) {
        return undefined;
    }

    return Object.freeze({
        table,
        id,
        tagLookup,
        tagNavigation,
        recordLookup,
        recordNavigation,
        sortOrder,
    });
}

function readRecordConfiguration(
    value: unknown,
    errors: RelationalTagConfigurationError[]
): RelationalRecordConfiguration | undefined {
    const section = readSection(value, "record", RECORD_PROPERTIES, errors);

    if (section === undefined) {
        return undefined;
    }

    const table = readIdentifier(section, "record.table", errors);
    const entitySet = readIdentifier(section, "record.entitySet", errors);

    if (table === undefined || entitySet === undefined) {
        return undefined;
    }

    return Object.freeze({ table, entitySet });
}

function readSection(
    value: unknown,
    path: string,
    expectedProperties: readonly string[],
    errors: RelationalTagConfigurationError[]
): Readonly<Record<string, unknown>> | undefined {
    if (!isRecord(value)) {
        errors.push(
            createError(
                value === undefined ? "MISSING_PROPERTY" : "INVALID_SHAPE",
                path,
                value === undefined
                    ? `The required section "${path}" is missing.`
                    : `The property "${path}" must be a JSON object.`
            )
        );
        return undefined;
    }

    validateKnownProperties(value, expectedProperties, path, errors);
    return value;
}

function readIdentifier(
    source: Readonly<Record<string, unknown>>,
    path: string,
    errors: RelationalTagConfigurationError[]
): string | undefined {
    const propertyName = path.slice(path.lastIndexOf(".") + 1);
    const value = source[propertyName];

    if (value === undefined) {
        errors.push(
            createError(
                "MISSING_PROPERTY",
                path,
                `The required property "${path}" is missing.`
            )
        );
        return undefined;
    }

    if (typeof value !== "string" || !DATAVERSE_IDENTIFIER.test(value.trim())) {
        errors.push(
            createError(
                "INVALID_IDENTIFIER",
                path,
                `The property "${path}" must start with a letter and contain only letters, numbers, and underscores (maximum 128 characters).`
            )
        );
        return undefined;
    }

    return value.trim();
}

function validateKnownProperties(
    source: Readonly<Record<string, unknown>>,
    expectedProperties: readonly string[],
    path: string,
    errors: RelationalTagConfigurationError[]
): void {
    const expected = new Set(expectedProperties);

    for (const propertyName of Object.keys(source)) {
        if (!expected.has(propertyName)) {
            const propertyPath = path === "$" ? propertyName : `${path}.${propertyName}`;
            errors.push(
                createError(
                    "UNKNOWN_PROPERTY",
                    propertyPath,
                    `The property "${propertyPath}" is not supported. Check its spelling.`
                )
            );
        }
    }
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createError(
    code: RelationalTagConfigurationErrorCode,
    path: string,
    message: string
): RelationalTagConfigurationError {
    return Object.freeze({ code, path, message });
}

function invalidResult(
    errors: readonly RelationalTagConfigurationError[]
): RelationalTagConfigurationParseResult {
    return Object.freeze({ isValid: false, errors: Object.freeze([...errors]) });
}
