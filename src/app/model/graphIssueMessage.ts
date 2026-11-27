import type { GraphIssue } from "../../graph";
import type { Translation } from "../../i18n/resources.ts";
import type { Message } from "../message.ts";
import { stateName } from "./stateName.ts";

/** A key under `model.issue` in the locale files. */
export type GraphIssueKey = keyof Translation["model"]["issue"];

export type GraphIssueMessage = Message<GraphIssueKey>;

/** Turns a parser or validation issue into a translatable message. */
export function describeGraphIssue(issue: GraphIssue): GraphIssueMessage {
    switch (issue.kind) {
        case "syntax":
            return { key: SYNTAX_KEYS[issue.code], params: issue.params };
        case "no-nodes":
            return { key: "noNodes" };
        case "duplicate-node-id":
            return { key: "duplicateNodeId", params: { state: stateName(issue.id) } };
        case "duplicate-edge-id":
            return { key: "duplicateEdgeId", params: { id: String(issue.id) } };
        case "unknown-edge-endpoint":
            return { key: "unknownEdgeEndpoint", params: { state: stateName(issue.referencedId) } };
        case "unknown-initial-state":
            return { key: "unknownInitialState", params: { state: stateName(issue.referencedId) } };
        case "no-initial-states":
            return { key: "noInitialStates" };
        case "duplicate-proposition-name":
            return {
                key: "duplicatePropositionName",
                params: { state: stateName(issue.nodeId), name: issue.name },
            };
        case "inconsistent-propositions":
            return {
                key: "inconsistentPropositions",
                params: {
                    state: stateName(issue.nodeId),
                    actual: issue.actual.join(", "),
                    expected: issue.expected.join(", "),
                },
            };
        case "not-total":
            return { key: "notTotal", params: { state: stateName(issue.nodeId) } };
    }
}

const SYNTAX_KEYS = {
    "missing-section": "missingSection",
    "bad-node-line": "badNodeLine",
    "value-count": "valueCount",
    "not-boolean": "notBoolean",
    "bad-link": "badLink",
    "not-integer": "notInteger",
    "invalid-json": "invalidJson",
    "not-graph-shape": "notGraphShape",
} as const satisfies Record<Extract<GraphIssue, { kind: "syntax" }>["code"], GraphIssueKey>;
