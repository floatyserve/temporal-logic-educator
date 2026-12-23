import type { Formula } from "../types";

/**
 * Canonical string form of a formula: two formulas get the same key iff they are
 * structurally equal, e.g. `p U q` ↦ `until(atom(p),atom(q))`.
 *
 * Formulas are compared by object identity in JS, so keys are what make structural
 * equality usable in Sets and Maps.
 *
 * @param formula - The formula to encode.
 * @returns Its canonical key.
 */
export function formulaKey(formula: Formula): string {
    switch (formula.kind) {
        case "atom":
            return `atom(${formula.prop})`;
        case "true":
            return "true";
        case "false":
            return "false";
        case "not":
            return `not(${formulaKey(formula.arg)})`;
        case "next":
            return `next(${formulaKey(formula.arg)})`;
        case "eventually":
            return `eventually(${formulaKey(formula.arg)})`;
        case "globally":
            return `globally(${formulaKey(formula.arg)})`;
        case "and":
            return `and(${formulaKey(formula.left)},${formulaKey(formula.right)})`;
        case "or":
            return `or(${formulaKey(formula.left)},${formulaKey(formula.right)})`;
        case "implies":
            return `implies(${formulaKey(formula.left)},${formulaKey(formula.right)})`;
        case "until":
            return `until(${formulaKey(formula.left)},${formulaKey(formula.right)})`;
        case "exists":
            return `exists(${formulaKey(formula.arg)})`;
        case "forall":
            return `forall(${formulaKey(formula.arg)})`;
    }
}
