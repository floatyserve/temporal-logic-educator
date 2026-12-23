import { negate } from "../formula";
import { satisfyingStates as ltlSatisfyingStates } from "../ltl";
import type { Formula, Graph, Labelling, Node } from "../types";

/*
 * CTL* model checking: the state-labelling approach of CTL, with the automata-based LTL
 * checker as a subroutine for path formulas.
 *
 * 1. Normalization: A ψ is evaluated as ¬E ¬ψ, so only E needs an algorithm of its own.
 *    (After removing the double negation this is simply Sat_LTL(ψ').)
 * 2. State subformulas are labelled from the innermost outward. Atoms come from the
 *    labelling L, and propositional operators are set operations.
 * 3. For E ψ, every maximal state subformula inside the path formula ψ has already been
 *    labelled. Each one that is not just an atom, ⊤ or ⊥ is replaced by a fresh proposition
 *    that holds exactly in the states labelled with it. What remains is a plain LTL formula ψ'.
 * 4. The LTL checker returns the states where a formula holds on all paths, so
 *    Sat(E ψ) = S \ Sat_LTL(¬ψ'): a path satisfying ψ exists exactly where ¬ψ does not hold
 *    on every path.
 *
 * Like LTL, this is linear in the size of the model and exponential in the length of the
 * formula, because each E ψ builds a Büchi automaton for ¬ψ'.
 */

/**
 * The prefix of fresh proposition names. The formula grammar does not allow "#" in a proposition,
 * so no formula can refer to a fresh name. The model text format does allow it, so model variables
 * with this prefix are dropped from the copy the LTL checker sees (see `withFreshPropositions`).
 */
const FRESH_PREFIX = "#";

/**
 * Whether a formula, read inside a path formula, is a state formula: it has no temporal
 * operator outside a path quantifier.
 *
 * @param formula - A subformula of a path formula.
 * @returns `true` for atoms, ⊤, ⊥, E ψ, A ψ and propositional combinations of those.
 */
function isStateFormula(formula: Formula): boolean {
    switch (formula.kind) {
        case "atom":
        case "true":
        case "false":
        case "exists":
        case "forall":
            return true;
        case "not":
            return isStateFormula(formula.arg);
        case "and":
        case "or":
        case "implies":
            return isStateFormula(formula.left) && isStateFormula(formula.right);
        case "next":
        case "eventually":
        case "globally":
        case "until":
            return false;
    }
}

/**
 * Copies a model and adds fresh propositions to every state. The original model is not changed.
 *
 * A model variable whose name starts with `FRESH_PREFIX` is left out of the copy: no formula can
 * refer to it, and keeping it would give the LTL checker two propositions with the same name.
 *
 * @param graph - The Kripke model.
 * @param fresh - Each fresh proposition with the states where it holds.
 * @returns The same model with every fresh proposition added to every state's labelling.
 */
function withFreshPropositions(graph: Graph, fresh: Map<string, Set<Node["id"]>>): Graph {
    return {
        ...graph,
        nodes: graph.nodes.map((node) => ({
            ...node,
            propositions: [
                ...node.propositions.filter((p) => !p.name.startsWith(FRESH_PREFIX)),
                ...[...fresh].map(([name, sat]) => ({ name, value: sat.has(node.id) })),
            ],
        })),
    };
}

/**
 * Labels every state with every state subformula it satisfies, from the innermost outward.
 *
 * @param graph - The Kripke model; it must be total (every state has an outgoing transition).
 * @param formula - A CTL* state formula.
 * @returns Sat(φ) for every state subformula φ of `formula`, including the maximal state
 *          subformulas inside path formulas, each after its own parts and `formula` last.
 *          Internal formulas, such as the E ¬ψ used for A ψ, are not included.
 * @throws If `formula` has a temporal operator outside a path quantifier, e.g. a bare `G p`.
 *         The CTL* parser never produces such formulas, so this is a programming error.
 */
export function labelStates(graph: Graph, formula: Formula): Labelling {
    const all = graph.nodes.map((n) => n.id);
    const labelling: Labelling = new Map();
    let freshCount = 0;

    /**
     * Computes Sat(φ) for a state formula after its parts, and records it.
     *
     * @param phi - A state formula.
     * @returns Sat(`phi`).
     */
    function label(phi: Formula): Set<Node["id"]> {
        const known = labelling.get(phi);
        if (known) {
            return known;
        }
        const sat = compute(phi);
        labelling.set(phi, sat);
        return sat;
    }

    /**
     * Computes Sat(φ) for a state formula from the labels of its parts.
     *
     * @param phi - A state formula.
     * @returns Sat(`phi`).
     * @throws If `phi` is a temporal operator, which is not a state formula.
     */
    function compute(phi: Formula): Set<Node["id"]> {
        switch (phi.kind) {
            case "true":
                return new Set(all);
            case "false":
                return new Set();
            case "atom":
                return new Set(
                    graph.nodes
                        .filter((n) => n.propositions.some((p) => p.name === phi.prop && p.value))
                        .map((n) => n.id),
                );
            case "not": {
                const sat = label(phi.arg);
                return new Set(all.filter((id) => !sat.has(id)));
            }
            case "and": {
                const left = label(phi.left);
                const right = label(phi.right);
                return new Set([...left].filter((id) => right.has(id)));
            }
            case "or":
                return new Set([...label(phi.left), ...label(phi.right)]);
            case "implies": {
                const left = label(phi.left);
                const right = label(phi.right);
                return new Set(all.filter((id) => !left.has(id) || right.has(id)));
            }
            case "exists": {
                // Sat(E ψ) = S \ Sat_LTL(¬ψ'): ψ holds on some path where ¬ψ does not hold on all.
                const allPathsFail = allPaths(phi.arg, negate);
                return new Set(all.filter((id) => !allPathsFail.has(id)));
            }
            case "forall":
                // A ψ ≡ ¬E ¬ψ. Sat(E ¬ψ) = S \ Sat_LTL(¬¬ψ') = S \ Sat_LTL(ψ'), so its
                // complement, Sat(A ψ), is Sat_LTL(ψ').
                return allPaths(phi.arg, (ltl) => ltl);
            case "next":
            case "eventually":
            case "globally":
            case "until":
                throw new Error(`CTL* needs A or E before the temporal operator ${phi.kind}`);
        }
    }

    /**
     * Replaces the maximal state subformulas of a path formula by fresh propositions and asks the
     * LTL checker where the resulting formula, or a variant of it, holds on all paths.
     *
     * @param path - The path formula ψ under E or A.
     * @param variant - Turns ψ' into the LTL formula to check, e.g. `negate` for E ψ.
     * @returns The states where `variant(ψ')` holds on every path.
     */
    function allPaths(path: Formula, variant: (ltl: Formula) => Formula): Set<Node["id"]> {
        const fresh = new Map<string, Set<Node["id"]>>();
        const ltlFormula = toLtl(path, fresh);
        return ltlSatisfyingStates(withFreshPropositions(graph, fresh), variant(ltlFormula));
    }

    /**
     * Turns a path formula into LTL: each maximal state subformula is labelled and, unless it is
     * an atom, ⊤ or ⊥, replaced by a fresh proposition recorded in `fresh`.
     *
     * @param path - A path formula, or a part of one.
     * @param fresh - Collects each fresh proposition with the states where it holds.
     * @returns An LTL formula (no E or A) that holds on exactly the same paths.
     */
    function toLtl(path: Formula, fresh: Map<string, Set<Node["id"]>>): Formula {
        if (isStateFormula(path)) {
            const sat = label(path);
            if (path.kind === "atom" || path.kind === "true" || path.kind === "false") {
                return path;
            }
            const name = `${FRESH_PREFIX}${freshCount++}`;
            fresh.set(name, sat);
            return { kind: "atom", prop: name };
        }

        switch (path.kind) {
            case "not":
            case "next":
            case "eventually":
            case "globally":
                return { kind: path.kind, arg: toLtl(path.arg, fresh) };
            case "and":
            case "or":
            case "implies":
            case "until":
                return {
                    kind: path.kind,
                    left: toLtl(path.left, fresh),
                    right: toLtl(path.right, fresh),
                };
            default:
                throw new Error(`unexpected ${path.kind} in a path formula`);
        }
    }

    label(formula);
    return labelling;
}

/**
 * Every state where a CTL* state formula holds: Sat(φ). M ⊨ φ iff every initial state is in it.
 *
 * @param graph - The Kripke model; it must be total.
 * @param formula - A CTL* state formula.
 * @returns The ids of the states that satisfy `formula`.
 * @throws If `formula` has a temporal operator outside a path quantifier (see `labelStates`).
 */
export function satisfyingStates(graph: Graph, formula: Formula): Set<Node["id"]> {
    return labelStates(graph, formula).get(formula)!;
}
