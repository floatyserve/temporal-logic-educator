import { describe, expect, it } from "vitest";
import { parseCtl, parseCtlStar, parseLtl } from "../formula";
import type { Formula } from "../types";
import { toExistentialForm } from "./rewrite.ts";

function f(text: string): Formula {
    const result = parseCtl(text);
    if (!result.success) {
        throw new Error(`failed to parse "${text}": ${JSON.stringify(result.errors)}`);
    }
    return result.formula;
}

describe("toExistentialForm applies the standard CTL equivalences", () => {
    it.each([
        ["AX p", "¬EX ¬p"],
        ["EF p", "E(⊤ U p)"],
        ["AG p", "¬E(⊤ U ¬p)"],
        ["AF p", "¬EG ¬p"],
        ["A(p U q)", "¬(E(¬q U (¬p ∧ ¬q)) ∨ EG ¬q)"],
    ])("%s becomes %s", (input, expected) => {
        expect(toExistentialForm(f(input))).toEqual(f(expected));
    });

    it("keeps EX, EU, EG and propositional operators as they are", () => {
        const formula = f("EX p ∧ E(p U q) ∨ (EG p ⇒ ⊤) ∨ ¬⊥");
        expect(toExistentialForm(formula)).toEqual(formula);
    });

    it("rewrites nested operators inside out", () => {
        expect(toExistentialForm(f("AG EF p"))).toEqual(f("¬E(⊤ U ¬E(⊤ U p))"));
    });

    it("removes the double negations it introduces, e.g. AX ¬p becomes ¬EX p", () => {
        expect(toExistentialForm(f("AX ¬p"))).toEqual(f("¬EX p"));
    });

    it("keeps a double negation the user wrote", () => {
        expect(toExistentialForm(f("¬¬EX p"))).toEqual(f("¬¬EX p"));
    });

    it("reuses one ¬ψ₂ object in the A(ψ₁ U ψ₂) rewrite instead of copying it", () => {
        const rewritten = toExistentialForm(f("A(p U q)"));
        if (rewritten.kind !== "not" || rewritten.arg.kind !== "or") {
            throw new Error("unexpected shape");
        }
        const { left, right } = rewritten.arg;
        if (left.kind !== "exists" || left.arg.kind !== "until" || right.kind !== "exists") {
            throw new Error("unexpected shape");
        }
        const until = left.arg;
        if (until.right.kind !== "and" || right.arg.kind !== "globally") {
            throw new Error("unexpected shape");
        }
        expect(until.right.right).toBe(until.left);
        expect(right.arg.arg).toBe(until.left);
    });
});

describe("toExistentialForm rejects formulas that are not CTL", () => {
    it.each([
        ["E(F p ∧ G q)", parseCtlStar],
        ["A p", parseCtlStar],
        ["G p", parseLtl],
    ])("throws for %s", (text, parse) => {
        const parsed = parse(text);
        if (!parsed.success) {
            throw new Error(`failed to parse "${text}"`);
        }
        expect(() => toExistentialForm(parsed.formula)).toThrow();
    });
});
