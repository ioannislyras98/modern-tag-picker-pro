export interface RelationalTagTableConfiguration {
    readonly table: string;
    readonly entitySet: string;
    readonly id: string;
    readonly name: string;
    readonly normalizedName: string;
    readonly color: string;
}

export interface RelationalAssignmentTableConfiguration {
    readonly table: string;
    readonly id: string;
    readonly tagLookup: string;
    readonly tagNavigation: string;
    readonly recordLookup: string;
    readonly recordNavigation: string;
    readonly sortOrder: string;
}

export interface RelationalRecordConfiguration {
    readonly table: string;
    readonly entitySet: string;
}

/** Maker-supplied Dataverse table and column mapping. */
export interface RelationalTagConfiguration {
    readonly tag: RelationalTagTableConfiguration;
    readonly assignment: RelationalAssignmentTableConfiguration;
    readonly record: RelationalRecordConfiguration;
}

export type RelationalTagConfigurationErrorCode =
    | "EMPTY_CONFIGURATION"
    | "INVALID_JSON"
    | "INVALID_SHAPE"
    | "MISSING_PROPERTY"
    | "UNKNOWN_PROPERTY"
    | "INVALID_IDENTIFIER";

export interface RelationalTagConfigurationError {
    readonly code: RelationalTagConfigurationErrorCode;
    readonly path: string;
    readonly message: string;
}

export interface ValidRelationalTagConfigurationResult {
    readonly isValid: true;
    readonly configuration: RelationalTagConfiguration;
    readonly errors: readonly never[];
}

export interface InvalidRelationalTagConfigurationResult {
    readonly isValid: false;
    readonly configuration?: undefined;
    readonly errors: readonly RelationalTagConfigurationError[];
}

export type RelationalTagConfigurationParseResult =
    | ValidRelationalTagConfigurationResult
    | InvalidRelationalTagConfigurationResult;
