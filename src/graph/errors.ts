import type { Graph } from "../types";

/**
 * A problem with the input's form. `code` says what went wrong and `params` hold the
 * offending text; turning that into a sentence is left to the UI, so it can be translated.
 */
export interface GraphSyntaxError {
    kind: "syntax";
    code: GraphSyntaxCode;
    /** 1-based line in the text format; absent for JSON input. */
    line?: number;
    params?: Record<string, string>;
}

export type GraphSyntaxCode =
    /** A line appears before any `variables:`, `nodes:`, `links:` or `initial:` header. */
    | "missing-section"
    /** A node line is not `<id> | <values>`. */
    | "bad-node-line"
    /** A node line has a different number of values than there are variables. */
    | "value-count"
    /** A node value is neither `true` nor `false`. */
    | "not-boolean"
    /** A link line is not `<from> -> <to>`. */
    | "bad-link"
    /** An id is not an integer. */
    | "not-integer"
    | "invalid-json"
    /** Valid JSON that does not have the shape of a `Graph`. */
    | "not-graph-shape";

export type GraphValidationError =
    | { kind: "no-nodes" }
    | { kind: "duplicate-node-id"; id: number }
    | { kind: "duplicate-edge-id"; id: number }
    | { kind: "unknown-edge-endpoint"; edgeId: number; referencedId: number }
    | { kind: "unknown-initial-state"; referencedId: number }
    | { kind: "no-initial-states" }
    | { kind: "duplicate-proposition-name"; nodeId: number; name: string }
    | { kind: "inconsistent-propositions"; nodeId: number; expected: string[]; actual: string[] }
    | { kind: "not-total"; nodeId: number };

export type GraphIssue = GraphSyntaxError | GraphValidationError;

export type GraphParseResult =
    { success: true; graph: Graph } | { success: false; errors: GraphIssue[] };
