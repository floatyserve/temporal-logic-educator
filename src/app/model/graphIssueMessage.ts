import type { GraphIssue } from "../../graph";
import type { Translation } from "../../i18n/resources.ts";
import type { Message } from "../message.ts";

/** A key under `model.issue` in the locale files. */
export type GraphIssueKey = keyof Translation["model"]["issue"];

export type GraphIssueMessage = Message<GraphIssueKey>;

/**
 * Turns a parser or validation issue into a translatable message. A state that exists is
 * named by its label; a state that is only referenced, e.g. by a transition, by its number,
 * because that is how the text format refers to it.
 *
 * @param issue - The issue.
 * @param view - Where the message is shown. A few problems are fixed differently in the graph
 *               view (e.g. "tick Initial state" instead of "list it under initial:").
 * @returns The message.
 */
export function describeGraphIssue(
    issue: GraphIssue,
    view: "text" | "graph" = "text",
): GraphIssueMessage {
    switch (issue.kind) {
        case "syntax":
            return { key: SYNTAX_KEYS[issue.code], params: issue.params };
        case "no-nodes":
            return { key: view === "graph" ? "noNodesGraph" : "noNodes" };
        case "duplicate-node-id":
            return { key: "duplicateNodeId", params: { id: String(issue.id) } };
        case "invalid-label":
            return { key: "invalidLabel", params: { label: issue.label } };
        case "duplicate-label":
            return { key: "duplicateLabel", params: { state: issue.label } };
        case "invalid-variable-name":
            return { key: "invalidVariableName", params: { name: issue.name } };
        case "duplicate-edge-id":
            return { key: "duplicateEdgeId", params: { id: String(issue.id) } };
        case "duplicate-edge":
            return { key: "duplicateEdge", params: { found: `${issue.from} -> ${issue.to}` } };
        case "unknown-edge-endpoint":
            return { key: "unknownEdgeEndpoint", params: { id: String(issue.referencedId) } };
        case "unknown-initial-state":
            return { key: "unknownInitialState", params: { id: String(issue.referencedId) } };
        case "no-initial-states":
            return { key: view === "graph" ? "noInitialStatesGraph" : "noInitialStates" };
        case "duplicate-proposition-name":
            return {
                key: "duplicatePropositionName",
                params: { state: issue.label, name: issue.name },
            };
        case "inconsistent-propositions":
            return {
                key: "inconsistentPropositions",
                params: {
                    state: issue.label,
                    actual: issue.actual.join(", "),
                    expected: issue.expected.join(", "),
                },
            };
        case "not-total":
            return { key: "notTotal", params: { state: issue.label } };
    }
}

const SYNTAX_KEYS = {
    "missing-section": "missingSection",
    "bad-node-line": "badNodeLine",
    "bad-label": "badLabel",
    "bad-variable-name": "badVariableName",
    "duplicate-variable": "duplicateVariable",
    "value-count": "valueCount",
    "not-boolean": "notBoolean",
    "bad-link": "badLink",
    "duplicate-link": "duplicateEdge",
    "not-integer": "notInteger",
    "invalid-json": "invalidJson",
    "not-graph-shape": "notGraphShape",
} as const satisfies Record<Extract<GraphIssue, { kind: "syntax" }>["code"], GraphIssueKey>;
