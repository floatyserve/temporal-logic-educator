import { describe, expect, it } from "vitest";
import { formulaKey, parseCtl, parseLtl } from "../formula";
import { satisfyingStates as ltlSatisfyingStates } from "../ltl";
import type { Formula, Graph } from "../types";
import { edges, microwave, node, randomModels, sorted } from "../testing/models.ts";
import { labelStates, satisfyingStates } from "./check.ts";
import { toExistentialForm } from "./rewrite.ts";

function f(text: string): Formula {
    const result = parseCtl(text);
    if (!result.success) {
        throw new Error(`failed to parse "${text}": ${JSON.stringify(result.errors)}`);
    }
    return result.formula;
}

function ltl(text: string): Formula {
    const result = parseLtl(text);
    if (!result.success) {
        throw new Error(`failed to parse "${text}": ${JSON.stringify(result.errors)}`);
    }
    return result.formula;
}

/**
 * A small branching model on which AG p and EG p differ. Ids 1..3 stand for s1..s3.
 * R = {(s1,s2),(s2,s3),(s1,s3),(s3,s3)}, L(s1)={p}, L(s2)={q}, L(s3)={p,q}.
 */
const branching: Graph = {
    nodes: [
        node(1, { p: true, q: false }),
        node(2, { p: false, q: true }),
        node(3, { p: true, q: true }),
    ],
    edges: edges([
        [1, 2],
        [2, 3],
        [1, 3],
        [3, 3],
    ]),
    initial: [1],
};

describe("satisfyingStates on a branching model where A and E differ", () => {
    it.each([
        ["AG p", [3]],
        ["EG p", [1, 3]],
        ["AX p", [2, 3]],
        ["EX p", [1, 2, 3]],
        ["EX ¬q", []],
    ])("%s holds exactly on %o", (formula, expected) => {
        expect(sorted(satisfyingStates(branching, f(formula)))).toEqual(expected);
    });
});

describe("labelStates on the microwave oven example of Clarke, Grumberg and Peled", () => {
    const labelling = labelStates(microwave, f("AG(start ⇒ AF heat)"));

    /** Sat(ψ) as recorded in the labelling, found by structure. */
    function labelOf(text: string): number[] {
        const key = formulaKey(toExistentialForm(f(text)));
        for (const [psi, sat] of labelling) {
            if (formulaKey(psi) === key) {
                return sorted(sat);
            }
        }
        throw new Error(`${text} was not labelled`);
    }

    it.each([
        ["start", [2, 5, 6, 7]],
        ["heat", [4, 7]],
        ["¬heat", [1, 2, 3, 5, 6]],
        ["EG ¬heat", [1, 2, 3, 5]],
    ])("labels %s on %o", (subformula, expected) => {
        expect(labelOf(subformula)).toEqual(expected);
    });

    it("labels no state with the whole formula, so the property does not hold", () => {
        expect(sorted([...labelling.values()].at(-1)!)).toEqual([]);
    });

    it("finds E(⊤ U (start ∧ EG ¬heat)) in every state", () => {
        const sat = satisfyingStates(microwave, f("E(⊤ U (start ∧ EG ¬heat))"));
        expect(sorted(sat)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    it("leaves s6 out of EG ¬heat: in M' it has no transition, so no path stays in ¬heat", () => {
        expect(labelOf("EG ¬heat")).not.toContain(6);
    });
});

describe("satisfyingStates on trivial formulas", () => {
    it("⊤ holds everywhere and ⊥ nowhere", () => {
        expect(sorted(satisfyingStates(branching, f("⊤")))).toEqual([1, 2, 3]);
        expect(sorted(satisfyingStates(branching, f("⊥")))).toEqual([]);
    });

    it("a proposition missing from a state counts as false", () => {
        const graph: Graph = { nodes: [node(0, {})], edges: edges([[0, 0]]), initial: [0] };
        expect(sorted(satisfyingStates(graph, f("p")))).toEqual([]);
        expect(sorted(satisfyingStates(graph, f("AG ¬p")))).toEqual([0]);
    });
});

describe("satisfyingStates separates CTL from LTL", () => {
    /**
     * s0 (p) loops or moves to s1 (¬p), which moves to s2 (p), which loops forever. Every path
     * ends up in p forever, but no single state from which all paths reach "p forever" exists
     * on the path that stays in s0.
     */
    const graph: Graph = {
        nodes: [node(0, { p: true }), node(1, { p: false }), node(2, { p: true })],
        edges: edges([
            [0, 0],
            [0, 1],
            [1, 2],
            [2, 2],
        ]),
        initial: [0],
    };

    it("F G p (LTL) holds in s0, but AF AG p (CTL) does not", () => {
        expect(ltlSatisfyingStates(graph, ltl("F G p")).has(0)).toBe(true);
        expect(satisfyingStates(graph, f("AF AG p")).has(0)).toBe(false);
    });
});

const models = randomModels(200);

describe("satisfyingStates agrees with the LTL checker on 200 random models", () => {
    // For these formulas, A in CTL means "on all paths", exactly as the LTL checker reads them.
    it.each([
        ["AX p", "X p"],
        ["AF q", "F q"],
        ["AG (p ∨ q)", "G (p ∨ q)"],
        ["A(p U q)", "p U q"],
        ["A(¬p U (p ∧ q))", "¬p U (p ∧ q)"],
        ["AX AX p", "X X p"],
        ["AG (p ⇒ AF q)", "G (p ⇒ F q)"],
        ["AG AF p", "G F p"],
    ])("%s has the same satisfying set as LTL %s", (ctlText, ltlText) => {
        for (const model of models) {
            expect(satisfyingStates(model, f(ctlText))).toEqual(
                ltlSatisfyingStates(model, ltl(ltlText)),
            );
        }
    });

    // E ψ holds exactly where ¬ψ does not hold on all paths.
    it.each([
        ["EX p", "X p"],
        ["EF q", "F q"],
        ["EG (p ∨ q)", "G (p ∨ q)"],
        ["E(p U q)", "p U q"],
    ])("%s is the complement of LTL ¬(%s)", (ctlText, ltlText) => {
        for (const model of models) {
            const allPathsFail = ltlSatisfyingStates(model, ltl(`¬(${ltlText})`));
            const expected = new Set(
                model.nodes.map((n) => n.id).filter((id) => !allPathsFail.has(id)),
            );
            expect(satisfyingStates(model, f(ctlText))).toEqual(expected);
        }
    });
});

describe("labelStates stays linear in the formula", () => {
    it("labels a 30-deep nested A(p U …) quickly, each shared subformula once", () => {
        const depth = 30;
        const text = "A(p U ".repeat(depth) + "q" + ")".repeat(depth);
        const labelling = labelStates(branching, f(text));
        // Copying ¬ψ₂ instead of sharing it would need about 3^30 entries.
        expect(labelling.size).toBeLessThan(10 * depth);
    });
});

describe("satisfyingStates rejects formulas that are not CTL", () => {
    it("throws for a bare temporal operator", () => {
        expect(() => satisfyingStates(branching, ltl("G p"))).toThrow();
    });
});
