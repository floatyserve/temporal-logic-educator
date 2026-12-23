import { stronglyConnectedComponents } from "../algorithms";
import { formulaKey } from "../formula";
import type { Formula, Graph, Node } from "../types";
import { type Automaton, type AutomatonNode, buildAutomaton } from "./automaton.ts";

/*
 * The other two steps of automata-theoretic LTL model checking (automaton.ts builds
 * the first): treat the Kripke structure itself as an automaton, build the product of
 * it with the automaton for ¬formula, and check whether that product's language is
 * empty. A product state is a (automaton node, Kripke node) pair; the product's
 * language is non-empty exactly where ¬formula has an accepting run, i.e. a path that
 * violates `formula` -- so emptiness there is exactly "formula holds on every path
 * from this state".
 */

/** A product state (automaton node, Kripke node), encoded as `"<automatonId>:<kripkeId>"` so it works as a Map/Set key. */
type ProductId = string;

/**
 * Encodes a product state as its `ProductId`.
 *
 * @param automatonId - The automaton component.
 * @param nodeId - The Kripke component.
 * @returns The id `"<automatonId>:<nodeId>"`.
 */
function productId(automatonId: AutomatonNode["id"], nodeId: Node["id"]): ProductId {
    return `${automatonId}:${nodeId}`;
}

/**
 * Decodes the automaton component of a `ProductId`; the inverse of `productId`'s first argument.
 *
 * @param id - A product state id.
 * @returns The id of its automaton node.
 */
function automatonIdOf(id: ProductId): AutomatonNode["id"] {
    return Number(id.split(":")[0]);
}

/**
 * The product of the automaton and the Kripke model.
 *
 * - `ids`: every guard-compatible (automaton node, Kripke node) pair.
 * - `successors`: product edges; a pair steps to another when both components have an edge.
 */
interface Product {
    ids: ProductId[];
    successors: Map<ProductId, ProductId[]>;
}

/**
 * An automaton node's `old` set doubles as its guard: the literals (atoms and negated
 * atoms) in it say which Kripke-state labellings this node is allowed to pair with in
 * the product. Anything else in `old` (compound formulas, deferred obligations) is
 * internal bookkeeping and plays no part in the guard.
 *
 * @param automatonNode - The automaton node whose guard is checked.
 * @param kripkeNode - The Kripke node it would be paired with.
 * @returns Whether every literal in `automatonNode.old` holds in `kripkeNode`;
 *          a missing proposition counts as false.
 */
function literalsSatisfied(automatonNode: AutomatonNode, kripkeNode: Node): boolean {
    for (const f of automatonNode.old) {
        if (f.kind === "atom") {
            const prop = kripkeNode.propositions.find((p) => p.name === f.prop);
            if (prop?.value !== true) {
                return false;
            }
        } else if (f.kind === "not") {
            const arg = f.arg;
            if (arg.kind === "atom") {
                const prop = kripkeNode.propositions.find((p) => p.name === arg.prop);
                if (prop?.value === true) {
                    return false;
                }
            }
        }
    }
    return true;
}

/**
 * If an SCC contains a cycle.
 *
 * @param scc - One strongly connected component of the product.
 * @param successors - The product edges.
 * @returns Whether `scc` contains a cycle (more than one node, or a self-loop).
 */
function sccIsNonTrivial(scc: ProductId[], successors: Map<ProductId, ProductId[]>): boolean {
    if (scc.length > 1) {
        return true;
    }
    const [only] = scc;
    return (successors.get(only) ?? []).includes(only);
}

/**
 * If an SCC contains a state from the acceptance set of one Until.
 *
 * @param scc - One strongly connected component of the product.
 * @param oldKeysById - The `formulaKey`s of each automaton node's Old.
 * @param acceptanceFormula - The Until `l U r` that defines the acceptance set.
 * @returns Whether some state in `scc` doesn't carry `l U r`, or has `r`.
 */
function sccTouchesAcceptanceSet(
    scc: ProductId[],
    oldKeysById: Map<AutomatonNode["id"], Set<string>>,
    acceptanceFormula: Formula & { kind: "until" },
): boolean {
    const acceptanceKey = formulaKey(acceptanceFormula);
    const rightKey = formulaKey(acceptanceFormula.right);
    return scc.some((id) => {
        const oldKeys = oldKeysById.get(automatonIdOf(id))!;
        return !oldKeys.has(acceptanceKey) || oldKeys.has(rightKey);
    });
}

/**
 * Pairs every automaton node with every Kripke node its guard allows, and connects two
 * pairs when the automaton and the Kripke model both have the matching edge.
 *
 * @param automaton - The automaton for ¬formula.
 * @param graph - The Kripke model.
 * @returns The product's states and edges.
 */
function buildProduct(automaton: Automaton, graph: Graph): Product {
    const nodeById = new Map(graph.nodes.map((n) => [n.id, n]));
    const kripkeSuccessors = new Map<Node["id"], Node["id"][]>();
    for (const node of graph.nodes) {
        kripkeSuccessors.set(node.id, []);
    }
    for (const edge of graph.edges) {
        kripkeSuccessors.get(edge.from)?.push(edge.to);
    }

    const ids: ProductId[] = [];
    const successors = new Map<ProductId, ProductId[]>();

    for (const automatonNode of automaton.nodes.values()) {
        for (const kripkeNode of graph.nodes) {
            if (!literalsSatisfied(automatonNode, kripkeNode)) {
                continue;
            }
            const id = productId(automatonNode.id, kripkeNode.id);
            ids.push(id);

            const succs: ProductId[] = [];
            for (const nextAutomatonId of automatonNode.successorIds) {
                const nextAutomatonNode = automaton.nodes.get(nextAutomatonId)!;
                for (const nextKripkeId of kripkeSuccessors.get(kripkeNode.id) ?? []) {
                    const nextKripkeNode = nodeById.get(nextKripkeId)!;
                    if (literalsSatisfied(nextAutomatonNode, nextKripkeNode)) {
                        succs.push(productId(nextAutomatonId, nextKripkeId));
                    }
                }
            }
            successors.set(id, succs);
        }
    }

    return { ids, successors };
}

/**
 * Every product state lying on an accepting cycle.
 *
 * An infinite run in a finite graph ends up circling inside one SCC forever, so an
 * accepting run exists iff some SCC contains a cycle and a state from every acceptance
 * set (generalized Büchi acceptance). Reachability from a start state is checked
 * separately, by `statesReaching`.
 *
 * @param product - The product of `automaton` and the Kripke model.
 * @param automaton - The automaton the product was built from.
 * @returns The ids of all product states that lie in an accepting SCC.
 */
function acceptingCycleStates(product: Product, automaton: Automaton): Set<ProductId> {
    const sccs = stronglyConnectedComponents(product.ids, (id) => product.successors.get(id) ?? []);
    const oldKeysById = new Map(
        [...automaton.nodes.values()].map((n) => [n.id, new Set(n.old.map(formulaKey))]),
    );

    const accepting = new Set<ProductId>();
    for (const scc of sccs) {
        if (
            sccIsNonTrivial(scc, product.successors) &&
            automaton.acceptance.every((f) =>
                sccTouchesAcceptanceSet(scc, oldKeysById, f as Formula & { kind: "until" }),
            )
        ) {
            for (const id of scc) {
                accepting.add(id);
            }
        }
    }
    return accepting;
}

/**
 * Every product state from which some state in `targets` is reachable (targets included),
 * found by one backward search from all targets at once.
 *
 * @param targets - The product states to reach.
 * @param product - The product whose edges are followed.
 * @returns `targets` plus every product state with a path to one of them.
 */
function statesReaching(targets: Set<ProductId>, product: Product): Set<ProductId> {
    const predecessors = new Map<ProductId, ProductId[]>();
    for (const id of product.ids) {
        predecessors.set(id, []);
    }
    for (const [id, succs] of product.successors) {
        for (const s of succs) {
            predecessors.get(s)?.push(id);
        }
    }

    const reached = new Set<ProductId>(targets);
    const queue = [...targets];
    while (queue.length > 0) {
        const current = queue.pop()!;
        for (const pred of predecessors.get(current) ?? []) {
            if (!reached.has(pred)) {
                reached.add(pred);
                queue.push(pred);
            }
        }
    }
    return reached;
}

/**
 * Returns every Kripke node where `formula` holds on *all* infinite paths -- the full
 * Sat(formula) set, not just a yes/no for the model's own designated initial states.
 * The thesis's CTL* algorithm needs exactly this shape when it uses this as a
 * subroutine for Eψ/Aψ, so it's built that way from the start rather than narrowed to
 * graph.initial.
 *
 * A Kripke node violates `formula` when a start pair (initial automaton node, that node)
 * can reach an accepting cycle of the product with the automaton for ¬formula.
 *
 * @param graph - The Kripke model which must be total (every node has an outgoing edge).
 * @param formula - An LTL formula, without the path quantifiers E and A.
 * @returns The ids of the Kripke nodes where `formula` holds on every path.
 */
export function satisfyingStates(graph: Graph, formula: Formula): Set<Node["id"]> {
    const automaton = buildAutomaton({ kind: "not", arg: formula });
    const product = buildProduct(automaton, graph);
    const accepting = acceptingCycleStates(product, automaton);
    const violating = statesReaching(accepting, product);

    return new Set(
        graph.nodes
            .filter((n) => !automaton.initial.some((a) => violating.has(productId(a, n.id))))
            .map((n) => n.id),
    );
}

/**
 * The top-level "does the model satisfy this property" yes/no, matching the thesis's
 * convention that a model is correct iff the formula holds at every designated initial
 * state (S0), not necessarily at every state in the model.
 *
 * @param graph - The Kripke model; it must be total.
 * @param formula - An LTL formula, without the path quantifiers E and A.
 * @returns Whether `formula` holds at every node in `graph.initial`.
 */
export function holdsOnAllInitialStates(graph: Graph, formula: Formula): boolean {
    const satisfying = satisfyingStates(graph, formula);
    return graph.initial.every((id) => satisfying.has(id));
}
