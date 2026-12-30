import { LOGICS, type LogicId } from "../logics.ts";
import type { Formula, Graph, Node } from "../types";

/** A result together with everything it was computed from. */
export interface ShownResult {
    graph: Graph;
    logic: LogicId;
    text: string;
    outcome: CheckResult;
}

export interface CheckResult {
    /** States in which the formula holds. */
    satisfying: ReadonlySet<Node["id"]>;
    /** Whether the formula holds in every initial state, i.e. whether M ⊨ φ. */
    holds: boolean;
}

/** Model-checks a formula, or returns `null` when the logic has no checker yet. */
export function runCheck(logic: LogicId, graph: Graph, formula: Formula): CheckResult | null {
    const check = LOGICS[logic].check;
    if (check === null) {
        return null;
    }
    const satisfying = check(graph, formula);
    // Same rule as holdsOnAllInitialStates, derived from the set instead of checking twice.
    return { satisfying, holds: graph.initial.every((id) => satisfying.has(id)) };
}
