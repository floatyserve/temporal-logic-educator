import type { Graph, Node } from "../types";
import type { CheckResult } from "./check.ts";

/** One state's row in the result: whether the formula holds when a run starts there. */
export interface StateResult {
    id: Node["id"];
    label: string;
    satisfies: boolean;
}

/**
 * A check result arranged the way the user should read it.
 *
 * - `initialStates`: the states that decide M ⊨ φ.
 * - `otherStates`: the rest; shown for learning, they don't affect the verdict.
 * - `deciding`: the states the verdict names: every initial state when φ holds,
 *               only the failing initial states when it doesn't.
 */
export interface ResultSummary {
    initialStates: StateResult[];
    otherStates: StateResult[];
    deciding: StateResult[];
}

/**
 * Splits the states of a checked model into those that decide the verdict and the rest.
 *
 * @param graph - The model the result was computed on.
 * @param outcome - The result of `runCheck` on that model.
 * @returns The states grouped for display, each group in the model's node order.
 */
export function summarizeResult(graph: Graph, outcome: CheckResult): ResultSummary {
    const initial = new Set(graph.initial);
    const initialStates: StateResult[] = [];
    const otherStates: StateResult[] = [];

    for (const node of graph.nodes) {
        const row = { id: node.id, label: node.label, satisfies: outcome.satisfying.has(node.id) };
        (initial.has(node.id) ? initialStates : otherStates).push(row);
    }

    const deciding = outcome.holds ? initialStates : initialStates.filter((s) => !s.satisfies);
    return { initialStates, otherStates, deciding };
}
