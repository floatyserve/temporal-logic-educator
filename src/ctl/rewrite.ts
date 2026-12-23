import type { Formula } from "../types";

/*
 * Step 1 of the CTL labelling algorithm: rewrite the formula
 * so that its only temporal operators are EX, EU and EG. Propositional operators are kept as
 * they are, because the labelling evaluates them directly with set operations.
 *
 *   AX ψ        ≡ ¬EX ¬ψ
 *   EF ψ        ≡ E(⊤ U ψ)
 *   AG ψ        ≡ ¬EF ¬ψ
 *   AF ψ        ≡ ¬EG ¬ψ
 *   A(ψ₁ U ψ₂)  ≡ ¬(E(¬ψ₂ U (¬ψ₁ ∧ ¬ψ₂)) ∨ EG ¬ψ₂)
 *
 * The last rule needs ¬ψ₂ three times. It is built once and the same object is reused, so the
 * result is a DAG whose size stays linear in the input; check.ts caches by object identity and
 * labels each shared subformula once.
 */

/**
 * Adds a negation, removing a double one: ψ ↦ ¬ψ, but ¬ψ ↦ ψ. Applied only to negations the
 * rewrite introduces, so a ¬¬p the user wrote stays as written.
 *
 * @param formula - The formula to negate.
 * @returns `formula.arg` if `formula` is a negation, otherwise `¬formula`.
 */
function negate(formula: Formula): Formula {
    return formula.kind === "not" ? formula.arg : { kind: "not", arg: formula };
}

/**
 * Rewrites a CTL formula into the existential normal form used by the labelling algorithm.
 *
 * @param formula - A CTL formula: every temporal operator directly under A or E, and every
 *                  A or E directly followed by X, F, G or U.
 * @returns An equivalent formula whose only temporal operators are EX, EU and EG.
 * @throws If `formula` is not CTL-shaped, e.g. `E(F p ∧ G q)` or a bare `G p`. The CTL parser
 *         never produces such formulas, so this is a programming error, not a user error.
 */
export function toExistentialForm(formula: Formula): Formula {
    switch (formula.kind) {
        case "atom":
        case "true":
        case "false":
            return formula;

        case "not":
            return { kind: "not", arg: toExistentialForm(formula.arg) };

        case "and":
        case "or":
        case "implies":
            return {
                kind: formula.kind,
                left: toExistentialForm(formula.left),
                right: toExistentialForm(formula.right),
            };

        case "exists":
            return rewriteExists(formula.arg);

        case "forall":
            return rewriteForall(formula.arg);

        case "next":
        case "eventually":
        case "globally":
        case "until":
            throw new Error(`CTL needs A or E directly before ${formula.kind}`);
    }
}

/**
 * Rewrites E applied to a path formula.
 *
 * @param path - The formula directly under E.
 * @returns EX ψ, E(ψ₁ U ψ₂) or EG ψ, with ψ rewritten; EF ψ becomes E(⊤ U ψ).
 * @throws If `path` is not X, F, G or U.
 */
function rewriteExists(path: Formula): Formula {
    switch (path.kind) {
        case "next":
            return existsNext(toExistentialForm(path.arg));
        case "eventually":
            return existsUntil({ kind: "true" }, toExistentialForm(path.arg));
        case "globally":
            return existsGlobally(toExistentialForm(path.arg));
        case "until":
            return existsUntil(toExistentialForm(path.left), toExistentialForm(path.right));
        default:
            throw new Error(`CTL needs X, F, G or U directly after E, found ${path.kind}`);
    }
}

/**
 * Rewrites A applied to a path formula, using the equivalences at the top of this file.
 *
 * @param path - The formula directly under A.
 * @returns A formula built only from EX, EU, EG and propositional operators.
 * @throws If `path` is not X, F, G or U.
 */
function rewriteForall(path: Formula): Formula {
    switch (path.kind) {
        case "next":
            return negate(existsNext(negate(toExistentialForm(path.arg))));
        case "eventually":
            return negate(existsGlobally(negate(toExistentialForm(path.arg))));
        case "globally":
            return negate(existsUntil({ kind: "true" }, negate(toExistentialForm(path.arg))));
        case "until": {
            const notLeft = negate(toExistentialForm(path.left));
            const notRight = negate(toExistentialForm(path.right));
            return negate({
                kind: "or",
                left: existsUntil(notRight, { kind: "and", left: notLeft, right: notRight }),
                right: existsGlobally(notRight),
            });
        }
        default:
            throw new Error(`CTL needs X, F, G or U directly after A, found ${path.kind}`);
    }
}

/**
 * Builds EX ψ.
 *
 * @param arg - ψ, already rewritten.
 * @returns The formula EX `arg`.
 */
function existsNext(arg: Formula): Formula {
    return { kind: "exists", arg: { kind: "next", arg } };
}

/**
 * Builds E(ψ₁ U ψ₂).
 *
 * @param left - ψ₁, already rewritten.
 * @param right - ψ₂, already rewritten.
 * @returns The formula E(`left` U `right`).
 */
function existsUntil(left: Formula, right: Formula): Formula {
    return { kind: "exists", arg: { kind: "until", left, right } };
}

/**
 * Builds EG ψ.
 *
 * @param arg - ψ, already rewritten.
 * @returns The formula EG `arg`.
 */
function existsGlobally(arg: Formula): Formula {
    return { kind: "exists", arg: { kind: "globally", arg } };
}
