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
    /** A node line is not `<id> | <values>` or `<id> <label> | <values>`. */
    | "bad-node-line"
    /** A node's label is not one word of letters, digits and `_` starting with a letter. */
    | "bad-label"
    /** A variable name is not a proposition the formula grammar accepts. */
    | "bad-variable-name"
    /** A variable is declared twice under `variables:`. */
    | "duplicate-variable"
    /** A node line has a different number of values than there are variables. */
    | "value-count"
    /** A node value is neither `true` nor `false`. */
    | "not-boolean"
    /** A link line is not `<from> -> <to>`. */
    | "bad-link"
    /** The same `<from> -> <to>` is listed twice. */
    | "duplicate-link"
    /** An id is not an integer. */
    | "not-integer"
    | "invalid-json"
    /** Valid JSON that does not have the shape of a `Graph`. */
    | "not-graph-shape";

/**
 * A problem with the model itself. Errors about an existing state carry its `label`, so a
 * message can name it the way the user sees it.
 */
export type GraphValidationError =
    | { kind: "no-nodes" }
    | { kind: "duplicate-node-id"; id: number }
    | { kind: "invalid-label"; nodeId: number; label: string }
    | { kind: "duplicate-label"; label: string }
    | { kind: "invalid-variable-name"; name: string }
    | { kind: "duplicate-edge-id"; id: number }
    /** Two transitions with the same source and target; reported once per pair. */
    | { kind: "duplicate-edge"; from: number; to: number }
    | { kind: "unknown-edge-endpoint"; edgeId: number; referencedId: number }
    | { kind: "unknown-initial-state"; referencedId: number }
    | { kind: "no-initial-states" }
    | { kind: "duplicate-proposition-name"; nodeId: number; label: string; name: string }
    | {
          kind: "inconsistent-propositions";
          nodeId: number;
          label: string;
          expected: string[];
          actual: string[];
      }
    | { kind: "not-total"; nodeId: number; label: string };

export type GraphIssue = GraphSyntaxError | GraphValidationError;

export type GraphParseResult =
    | { success: true; graph: Graph }
    | {
          success: false;
          errors: GraphIssue[];
          /**
           * The graph as read, present when the input's form was fine and only `validateGraph`
           * failed; `errors` are then all validation errors.
           */
          graph?: Graph;
      };
