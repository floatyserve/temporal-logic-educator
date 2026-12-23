import type { Formula } from "./formula.ts";
import type { Node } from "./graph.ts";

/**
 * The result of a labelling algorithm: Sat(ψ) for every subformula ψ it evaluated, in the order
 * they were labelled, each after its own parts and the whole formula last.
 */
export type Labelling = Map<Formula, Set<Node["id"]>>;
