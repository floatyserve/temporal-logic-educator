import { stronglyConnectedComponents } from "../algorithms";
import type { Formula, Graph, Node } from "../types";
import { toExistentialForm } from "./rewrite.ts";

/*
 * The CTL state-labelling algorithm (thesis, "Algoritmus pre CTL"). After rewrite.ts has
 * reduced the formula to EX, EU and EG, it walks the syntax tree bottom-up and computes, for
 * every subformula, the set of states labelled with it:
 *
 * - atoms come from the labelling L, propositional operators are set operations;
 * - EX ψ: states with at least one successor labelled ψ;
 * - E(ψ₁ U ψ₂): start from the ψ₂ states and walk R backwards through ψ₁ states, repeating
 *   until no new state is added;
 * - EG ψ: restrict the model to the ψ states (M'), find the non-trivial SCCs of M', and walk R'
 *   backwards from them.
 *
 * Every step is linear in the size of the model, and each subformula is labelled once, so the
 * whole check is linear in |φ| · (|S| + |R|).
 */

/** Sat(ψ) for every subformula ψ, in the order they were labelled: leaves first, the whole formula last. */
export type Labelling = Map<Formula, Set<Node["id"]>>;

/**
 * The model's transitions in both directions, built once per check.
 *
 * - `states`: every state id.
 * - `successors`: for each state, the states it has a transition to.
 * - `predecessors`: for each state, the states that have a transition to it.
 */
interface Transitions {
    states: Node["id"][];
    successors: Map<Node["id"], Node["id"][]>;
    predecessors: Map<Node["id"], Node["id"][]>;
}

/**
 * Indexes the edges of a model by source and by target.
 *
 * @param graph - The Kripke model.
 * @returns Its states with their successors and predecessors.
 */
function indexTransitions(graph: Graph): Transitions {
    const states = graph.nodes.map((n) => n.id);
    const successors = new Map(states.map((id) => [id, [] as Node["id"][]]));
    const predecessors = new Map(states.map((id) => [id, [] as Node["id"][]]));
    for (const edge of graph.edges) {
        successors.get(edge.from)?.push(edge.to);
        predecessors.get(edge.to)?.push(edge.from);
    }
    return { states, successors, predecessors };
}

/**
 * Every state from which a state in `targets` can be reached, walking transitions backwards
 * and only through states in `allowed` (targets included).
 *
 * @param targets - The states to reach.
 * @param allowed - The states a path may pass through before reaching a target.
 * @param predecessors - The model's transitions, reversed.
 * @returns `targets` plus every allowed state with a path of allowed states into `targets`.
 */
function reachBackwards(
    targets: Iterable<Node["id"]>,
    allowed: Set<Node["id"]>,
    predecessors: Map<Node["id"], Node["id"][]>,
): Set<Node["id"]> {
    const reached = new Set(targets);
    const queue = [...reached];
    while (queue.length > 0) {
        const current = queue.pop()!;
        for (const pred of predecessors.get(current) ?? []) {
            if (allowed.has(pred) && !reached.has(pred)) {
                reached.add(pred);
                queue.push(pred);
            }
        }
    }
    return reached;
}

/**
 * Sat(EX ψ): the states with at least one successor in Sat(ψ).
 *
 * @param sat - Sat(ψ).
 * @param transitions - The model's transitions.
 * @returns The predecessors of the states in `sat`.
 */
function existsNext(sat: Set<Node["id"]>, transitions: Transitions): Set<Node["id"]> {
    const result = new Set<Node["id"]>();
    for (const id of sat) {
        for (const pred of transitions.predecessors.get(id) ?? []) {
            result.add(pred);
        }
    }
    return result;
}

/**
 * Sat(E(ψ₁ U ψ₂)): start from the ψ₂ states and add every ψ₁ state that has a transition into an
 * already labelled state, until nothing changes.
 *
 * @param left - Sat(ψ₁).
 * @param right - Sat(ψ₂).
 * @param transitions - The model's transitions.
 * @returns The states with a path of ψ₁ states that ends in a ψ₂ state.
 */
function existsUntil(
    left: Set<Node["id"]>,
    right: Set<Node["id"]>,
    transitions: Transitions,
): Set<Node["id"]> {
    return reachBackwards(right, left, transitions.predecessors);
}

/**
 * Sat(EG ψ): restrict the model to M' with S' = Sat(ψ) and R' = R ∩ (S' × S'). R' need not be
 * total. A state satisfies EG ψ iff it is in S' and can reach a non-trivial SCC of M' (one with
 * more than one state, or a single state with a self-loop) using only transitions of R'.
 *
 * @param sat - Sat(ψ), the states of M'.
 * @param transitions - The transitions of the whole model M.
 * @returns The states from which some infinite path stays in Sat(ψ) forever.
 */
function existsGlobally(sat: Set<Node["id"]>, transitions: Transitions): Set<Node["id"]> {
    const successorsInSat = (id: Node["id"]) =>
        (transitions.successors.get(id) ?? []).filter((s) => sat.has(s));

    const onCycle: Node["id"][] = [];
    for (const scc of stronglyConnectedComponents([...sat], successorsInSat)) {
        const [only] = scc;
        if (scc.length > 1 || successorsInSat(only).includes(only)) {
            onCycle.push(...scc);
        }
    }
    return reachBackwards(onCycle, sat, transitions.predecessors);
}

/**
 * Labels every state with every subformula it satisfies, bottom-up, as in the thesis's labelling
 * table. The formula is first rewritten to EX, EU and EG (rewrite.ts), so the keys are subformulas
 * of the rewritten formula, e.g. `AG p` appears as `¬E(⊤ U ¬p)`.
 *
 * @param graph - The Kripke model; it must be total (every state has an outgoing transition).
 * @param formula - A CTL formula.
 * @returns Sat(ψ) for every subformula ψ of the rewritten formula, leaves first and the whole
 *          formula last. Shared subformulas appear once.
 * @throws If `formula` is not CTL-shaped (see `toExistentialForm`).
 */
export function labelStates(graph: Graph, formula: Formula): Labelling {
    const transitions = indexTransitions(graph);
    const all = new Set(transitions.states);
    const labelling: Labelling = new Map();

    /**
     * Computes Sat(ψ) after the Sat sets of ψ's direct subformulas, and records it.
     *
     * @param psi - A subformula of the rewritten formula.
     * @returns Sat(`psi`).
     */
    function label(psi: Formula): Set<Node["id"]> {
        const known = labelling.get(psi);
        if (known) {
            return known;
        }
        const sat = compute(psi);
        labelling.set(psi, sat);
        return sat;
    }

    /**
     * Computes Sat(ψ) from the labels of ψ's direct subformulas.
     *
     * @param psi - A subformula of the rewritten formula.
     * @returns Sat(`psi`).
     * @throws If `psi` is a temporal operator other than EX, EU or EG.
     */
    function compute(psi: Formula): Set<Node["id"]> {
        switch (psi.kind) {
            case "true":
                return new Set(all);
            case "false":
                return new Set();
            case "atom":
                return new Set(
                    graph.nodes
                        .filter((n) => n.propositions.some((p) => p.name === psi.prop && p.value))
                        .map((n) => n.id),
                );
            case "not": {
                const sat = label(psi.arg);
                return new Set(transitions.states.filter((id) => !sat.has(id)));
            }
            case "and": {
                const left = label(psi.left);
                const right = label(psi.right);
                return new Set([...left].filter((id) => right.has(id)));
            }
            case "or":
                return new Set([...label(psi.left), ...label(psi.right)]);
            case "implies": {
                const left = label(psi.left);
                const right = label(psi.right);
                return new Set(transitions.states.filter((id) => !left.has(id) || right.has(id)));
            }
            case "exists": {
                const path = psi.arg;
                switch (path.kind) {
                    case "next":
                        return existsNext(label(path.arg), transitions);
                    case "until":
                        return existsUntil(label(path.left), label(path.right), transitions);
                    case "globally":
                        return existsGlobally(label(path.arg), transitions);
                }
                break;
            }
        }
        throw new Error(`labelStates expects only EX, EU and EG, found ${psi.kind}`);
    }

    label(toExistentialForm(formula));
    return labelling;
}

/**
 * Every state where a CTL formula holds: Sat(φ). M ⊨ φ iff every initial state is in it.
 *
 * @param graph - The Kripke model; it must be total.
 * @param formula - A CTL formula.
 * @returns The ids of the states that satisfy `formula`.
 * @throws If `formula` is not CTL-shaped (see `toExistentialForm`).
 */
export function satisfyingStates(graph: Graph, formula: Formula): Set<Node["id"]> {
    const labelling = labelStates(graph, formula);
    return [...labelling.values()].at(-1)!;
}
