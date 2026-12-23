import type { Formula } from "../types";

/**
 * Adds a negation, or removes one: ψ ↦ ¬ψ, but ¬ψ ↦ ψ. Used where an algorithm introduces a
 * negation itself, so it never builds a double one; a ¬¬p the user wrote is not touched.
 *
 * @param formula - The formula to negate.
 * @returns `formula.arg` if `formula` is a negation, otherwise `¬formula`.
 */
export function negate(formula: Formula): Formula {
    return formula.kind === "not" ? formula.arg : { kind: "not", arg: formula };
}
