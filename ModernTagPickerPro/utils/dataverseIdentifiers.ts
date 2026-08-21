const DATAVERSE_GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** Returns a lowercase Dataverse GUID without surrounding braces. */
export function normalizeDataverseGuid(value: string): string {
    const trimmedValue = value.trim();
    const withoutBraces =
        trimmedValue.startsWith("{") && trimmedValue.endsWith("}")
            ? trimmedValue.slice(1, -1)
            : trimmedValue;

    if (!DATAVERSE_GUID.test(withoutBraces)) {
        throw new TypeError(`"${value}" is not a valid Dataverse GUID.`);
    }

    return withoutBraces.toLowerCase();
}

/** Doubles apostrophes so a value is safe inside an OData string literal. */
export function escapeODataStringLiteral(value: string): string {
    return value.replace(/'/gu, "''");
}
