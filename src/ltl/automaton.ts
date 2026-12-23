import { formulaKey } from "../formula";
import type { Formula } from "../types";

/**
 * One state of the Büchi automaton.
 *
 * - `id`: unique within its automaton; what `successorIds` and `Automaton.initial` refer to.
 * - `old`: the formulas that must hold at this state.
 *          Its literals act as the guard for pairing with Kripke states.
 *          Its Untils drive acceptance.
 * - `successorIds`: ids of the states reachable in one step (outgoing edges only).
 */
export interface AutomatonNode {
    id: number;
    old: Formula[];
    successorIds: AutomatonNode["id"][];
}

/**
 * A generalized Büchi automaton built from an LTL formula.
 *
 * - `nodes`: every state, keyed by its id.
 * - `initial`: ids of the start states.
 * - `acceptance`: one Until `l U r` per acceptance set (including Untils from rewritten F and ¬G).
 *                 A node is in the set if `l U r` isn't in its `old`, or `r` is.
 *                 An accepting run must keep returning to every set forever (no last visit).
 */
export interface Automaton {
    nodes: Map<AutomatonNode["id"], AutomatonNode>;
    initial: AutomatonNode["id"][];
    acceptance: Formula[];
}

/**
 * A node still being built by the tableau. Its New set (formulas still to decide)
 * isn't stored here but is passed as the `queue` argument of expand()/expandNot().
 *
 * - `old`: formulas already decided to hold at this state.
 * - `oldKeys`: `formulaKey`s of `old`.
 * - `next`: formulas every successor must satisfy.
 * - `nextKeys`: `formulaKey`s of `next`.
 */
interface Working {
    old: Formula[];
    oldKeys: Set<string>;
    next: Formula[];
    nextKeys: Set<string>;
}

/**
 * Creates an empty working node.
 *
 * @returns A working node with empty Old and Next.
 */
function freshWorking(): Working {
    return { old: [], oldKeys: new Set(), next: [], nextKeys: new Set() };
}

/**
 * Copies a working node so one branch can change it without affecting another.
 *
 * @param w - The working node to copy.
 * @returns A copy with its own lists and key sets (the formulas themselves are shared).
 */
function cloneWorking(w: Working): Working {
    return {
        old: [...w.old],
        oldKeys: new Set(w.oldKeys),
        next: [...w.next],
        nextKeys: new Set(w.nextKeys),
    };
}

/**
 * Adds a formula to the node's Old set, unless an equal formula is already there.
 *
 * @param w - The working node to change.
 * @param formula - A formula decided to hold at this state.
 */
function addOld(w: Working, formula: Formula): void {
    const key = formulaKey(formula);
    if (!w.oldKeys.has(key)) {
        w.old.push(formula);
        w.oldKeys.add(key);
    }
}

/**
 * Adds a formula to the node's Next set, unless an equal formula is already there.
 *
 * @param w - The working node to change.
 * @param formula - A formula every successor must satisfy.
 */
function addNext(w: Working, formula: Formula): void {
    const key = formulaKey(formula);
    if (!w.nextKeys.has(key)) {
        w.next.push(formula);
        w.nextKeys.add(key);
    }
}

/**
 * Adds or removes one negation: φ ↦ ¬φ and ¬φ ↦ φ.
 *
 * @param formula - The formula to complement.
 * @returns `formula.arg` if `formula` is a negation, otherwise `¬formula`.
 */
function complementFormula(formula: Formula): Formula {
    return formula.kind === "not" ? formula.arg : { kind: "not", arg: formula };
}

/**
 * Builds the generalized Büchi automaton of an LTL formula with the tableau construction.
 *
 * @param formula - An LTL formula, without the path quantifiers E and A.
 * @returns An automaton that accepts exactly the infinite paths satisfying `formula`.
 * @throws If `formula` contains E or A.
 */
export function buildAutomaton(formula: Formula): Automaton {
    const nodesBySignature = new Map<string, AutomatonNode>();
    let nextId = 0;

    /**
     * A string that identifies a finished node by its Old and Next sets alone.
     * Two nodes get the same signature iff they hold the same formulas now and owe the
     * same formulas to their successors, so `finish` treats them as one automaton state.
     *
     * - Keys are sorted, so the order formulas were added in doesn't matter.
     * - `||` separates the two halves, so a formula in Old can't match one in Next.
     *
     * @param w - A working node whose New is empty.
     * @returns The sorted `formulaKey`s of Old and Next, joined as `old||next`.
     */
    function signature(w: Working): string {
        const oldKeys = [...w.oldKeys].sort();
        const nextKeys = [...w.nextKeys].sort();
        return `${oldKeys.join(",")}||${nextKeys.join(",")}`;
    }

    /**
     * Turns a fully expanded node (New is empty) into an automaton state and returns its id.
     *
     * - Reuses the existing state with the same signature instead of creating a duplicate.
     * - Registers the new state before building its successors, so loops (e.g. `G p`) close on it.
     * - Builds the successors by expanding this node's Next as the next state's New.
     *
     * @param w - A working node whose New is empty.
     * @returns The id of the newly created or reused state.
     */
    function finish(w: Working): AutomatonNode["id"] {
        const sig = signature(w);
        const existing = nodesBySignature.get(sig);
        if (existing) {
            return existing.id;
        }

        const node: AutomatonNode = { id: nextId++, old: [...w.old], successorIds: [] };
        nodesBySignature.set(sig, node);

        node.successorIds.push(...expand(w.next, freshWorking()));
        return node.id;
    }

    /**
     * Expands the node's New set (`queue`) one formula at a time and returns the ids of
     * every state it leads to. ∨ and Until branch into two independent copies of `w`;
     * a contradiction (`p` and `¬p`) or `false` ends the branch with no state.
     *
     * - Each formula goes into Old before it's decomposed or rewritten, even rewrites
     *   like ¬¬p → p. Acceptance asks "is `r` in Old?" for each `l U r`, using `r`'s exact
     *   form, so in `F ¬G p` (= `true U ¬G p`) the `¬G p` must be recorded before
     *   becoming `F ¬p`.
     *
     * @param queue - The formulas still to decide (New); the head is processed first.
     * @param w - The working node; it may be modified.
     * @returns The ids of all states reached; empty if every branch ends in a contradiction.
     */
    function expand(queue: Formula[], w: Working): AutomatonNode["id"][] {
        if (queue.length === 0) {
            return [finish(w)];
        }

        const [current, ...rest] = queue;
        if (w.oldKeys.has(formulaKey(current))) {
            return expand(rest, w);
        }

        switch (current.kind) {
            case "true":
                addOld(w, current);
                return expand(rest, w);

            case "false":
                return [];

            case "atom": {
                if (w.oldKeys.has(formulaKey(complementFormula(current)))) {
                    return [];
                }
                addOld(w, current);
                return expand(rest, w);
            }

            case "and":
                addOld(w, current);
                return expand([current.left, current.right, ...rest], w);

            case "or": {
                addOld(w, current);
                const a = expand([current.left, ...rest], cloneWorking(w));
                const b = expand([current.right, ...rest], w);
                return [...a, ...b];
            }

            case "implies": {
                addOld(w, current);
                const rewritten: Formula = {
                    kind: "or",
                    left: { kind: "not", arg: current.left },
                    right: current.right,
                };
                return expand([rewritten, ...rest], w);
            }

            case "next": {
                addOld(w, current);
                addNext(w, current.arg);
                return expand(rest, w);
            }

            case "globally": {
                addOld(w, current);
                addNext(w, current);
                return expand([current.arg, ...rest], w);
            }

            case "eventually": {
                addOld(w, current);
                const rewritten: Formula = {
                    kind: "until",
                    left: { kind: "true" },
                    right: current.arg,
                };
                return expand([rewritten, ...rest], w);
            }

            case "until": {
                addOld(w, current);
                const a = expand([current.right, ...rest], cloneWorking(w));
                addNext(w, current);
                const b = expand([current.left, ...rest], w);
                return [...a, ...b];
            }

            case "not":
                return expandNot(current, current.arg, rest, w);

            case "exists":
            case "forall":
                throw new Error("buildAutomaton expects a quantifier-free (LTL) formula");
        }
    }

    /**
     * The `expand` case for `original` = ¬inner: pushes the negation one level down and
     * queues the result. Like `expand`, it records `original` in Old first.
     *
     * - ¬X ψ becomes X ¬ψ, which only holds because paths are infinite.
     * - ¬(l U r) ≡ ¬r ∧ (¬l ∨ X ¬(l U r)), i.e., Release. It gets no acceptance set:
     *   postponing forever is allowed, since then `r` never happens.
     *
     * @param original - The negation being expanded (¬inner); this is what goes into Old.
     * @param inner - The formula under the negation.
     * @param rest - The queue after `original`.
     * @param w - The working node; it may be modified.
     * @returns The ids of all states reached, as for `expand`.
     */
    function expandNot(
        original: Formula,
        inner: Formula,
        rest: Formula[],
        w: Working,
    ): AutomatonNode["id"][] {
        switch (inner.kind) {
            case "atom": {
                if (w.oldKeys.has(formulaKey(inner))) {
                    return [];
                }
                addOld(w, original);
                return expand(rest, w);
            }

            case "true":
                return [];

            case "false":
                addOld(w, original);
                return expand(rest, w);

            case "not":
                addOld(w, original);
                return expand([inner.arg, ...rest], w);

            case "and": {
                addOld(w, original);
                const left: Formula = { kind: "not", arg: inner.left };
                const right: Formula = { kind: "not", arg: inner.right };
                const a = expand([left, ...rest], cloneWorking(w));
                const b = expand([right, ...rest], w);
                return [...a, ...b];
            }

            case "or": {
                addOld(w, original);
                const left: Formula = { kind: "not", arg: inner.left };
                const right: Formula = { kind: "not", arg: inner.right };
                return expand([left, right, ...rest], w);
            }

            case "implies": {
                addOld(w, original);
                const right: Formula = { kind: "not", arg: inner.right };
                return expand([inner.left, right, ...rest], w);
            }

            case "next": {
                addOld(w, original);
                addNext(w, { kind: "not", arg: inner.arg });
                return expand(rest, w);
            }

            case "globally": {
                addOld(w, original);
                const rewritten: Formula = {
                    kind: "eventually",
                    arg: { kind: "not", arg: inner.arg },
                };
                return expand([rewritten, ...rest], w);
            }

            case "eventually": {
                addOld(w, original);
                const rewritten: Formula = {
                    kind: "globally",
                    arg: { kind: "not", arg: inner.arg },
                };
                return expand([rewritten, ...rest], w);
            }

            case "until": {
                addOld(w, original);
                const notRight: Formula = { kind: "not", arg: inner.right };
                const notLeft: Formula = { kind: "not", arg: inner.left };
                const a = expand([notRight, notLeft, ...rest], cloneWorking(w));
                addNext(w, original);
                const b = expand([notRight, ...rest], w);

                return [...a, ...b];
            }

            case "exists":
            case "forall":
                throw new Error("buildAutomaton expects a quantifier-free (LTL) formula");
        }
    }

    const initial = expand([formula], freshWorking());
    const nodes = [...nodesBySignature.values()];

    const acceptance: Formula[] = [];
    const acceptanceKeys = new Set<string>();
    for (const node of nodes) {
        for (const f of node.old) {
            if (f.kind === "until") {
                const key = formulaKey(f);
                if (!acceptanceKeys.has(key)) {
                    acceptanceKeys.add(key);
                    acceptance.push(f);
                }
            }
        }
    }

    return {
        nodes: new Map(nodes.map((n) => [n.id, n])),
        initial,
        acceptance,
    };
}
