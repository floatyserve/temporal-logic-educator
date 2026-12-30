import { describe, expect, it } from "vitest";
import { satisfyingStates as ctlSatisfyingStates } from "../ctl";
import { formulaKey, parseCtl, parseCtlStar, parseLtl } from "../formula";
import { satisfyingStates as ltlSatisfyingStates } from "../ltl";
import { edges, microwave, node, randomModels, sorted } from "../testing/models.ts";
import type { Formula, Graph } from "../types";
import { labelStates, satisfyingStates } from "./check.ts";

function f(text: string): Formula {
    const result = parseCtlStar(text);
    if (!result.success) {
        throw new Error(`failed to parse "${text}": ${JSON.stringify(result.errors)}`);
    }
    return result.formula;
}

function ctl(text: string): Formula {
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

describe("labelStates on a CTL* property of the microwave oven", () => {
    const labelling = labelStates(microwave, f("¬EF(¬close ∧ start ∧ E(F heat ∧ G error))"));

    /** Sat(φ) as recorded in the labelling, found by structure. */
    function labelOf(text: string): number[] {
        const key = formulaKey(f(text));
        for (const [phi, sat] of labelling) {
            if (formulaKey(phi) === key) {
                return sorted(sat);
            }
        }
        throw new Error(`${text} was not labelled`);
    }

    it.each([
        ["start", [2, 5, 6, 7]],
        ["close", [3, 4, 5, 6, 7]],
        ["heat", [4, 7]],
        ["error", [2, 5]],
        ["¬close", [1, 2]],
        ["¬close ∧ start", [2]],
        ["E(F heat ∧ G error)", []],
        ["¬close ∧ start ∧ E(F heat ∧ G error)", []],
        ["EF(¬close ∧ start ∧ E(F heat ∧ G error))", []],
        ["¬EF(¬close ∧ start ∧ E(F heat ∧ G error))", [1, 2, 3, 4, 5, 6, 7]],
    ])("labels %s on %o", (subformula, expected) => {
        expect(labelOf(subformula)).toEqual(expected);
    });

    it("labels the whole formula last", () => {
        expect(sorted([...labelling.values()].at(-1)!)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });

    it("labels heat and error, the maximal state subformulas of F heat ∧ G error", () => {
        // They are atoms, so the path formula is already LTL and nothing is replaced.
        expect(labelOf("heat")).toEqual([4, 7]);
        expect(labelOf("error")).toEqual([2, 5]);
    });

    it("is not confused by a model variable named like a fresh proposition", () => {
        // validateGraph rejects "#0" as a variable name, but the checker also takes unvalidated
        // graphs, and names its first fresh proposition "#0" too. s1 satisfies p ∧ q, so
        // E F (p ∧ q) holds in both states.
        const graph: Graph = {
            nodes: [
                node(0, { "#0": true, p: false, q: false }),
                node(1, { "#0": false, p: true, q: true }),
            ],
            edges: edges([
                [0, 1],
                [1, 1],
            ]),
            initial: [0],
        };
        expect(sorted(satisfyingStates(graph, f("E F (p ∧ q)")))).toEqual([0, 1]);
    });

    it("does not change the model it was given", () => {
        const before = structuredClone(microwave);
        labelStates(microwave, f("A G E(F heat ∧ X E X start)"));
        expect(microwave).toEqual(before);
    });
});

describe("satisfyingStates expresses both LTL and CTL properties", () => {
    /**
     * s0 (p) loops or moves to s1 (¬p), which moves to s2 (p), which loops forever. Every path
     * ends up in p forever, but on the path that stays in s0 no state has "p forever on all paths".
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

    it("A F G p (the LTL property F G p) holds in s0", () => {
        expect(satisfyingStates(graph, f("A F G p")).has(0)).toBe(true);
    });

    it("A F A G p (the CTL property AF AG p) does not hold in s0", () => {
        expect(satisfyingStates(graph, f("A F A G p")).has(0)).toBe(false);
    });
});

describe("satisfyingStates on trivial formulas", () => {
    const graph: Graph = {
        nodes: [node(0, { p: true }), node(1, {})],
        edges: edges([
            [0, 1],
            [1, 1],
        ]),
        initial: [0],
    };

    it("⊤ holds everywhere and ⊥ nowhere", () => {
        expect(sorted(satisfyingStates(graph, f("⊤")))).toEqual([0, 1]);
        expect(sorted(satisfyingStates(graph, f("⊥")))).toEqual([]);
    });

    it("a proposition missing from a state counts as false", () => {
        expect(sorted(satisfyingStates(graph, f("p")))).toEqual([0]);
    });

    it("A and E in front of a state formula change nothing", () => {
        expect(satisfyingStates(graph, f("A p"))).toEqual(satisfyingStates(graph, f("p")));
        expect(satisfyingStates(graph, f("E p"))).toEqual(satisfyingStates(graph, f("p")));
    });
});

const models = randomModels(200);

describe("satisfyingStates agrees with the CTL checker on 200 random models", () => {
    // Every CTL formula is a CTL* formula with the same meaning.
    it.each([
        "AX p",
        "EX p",
        "AF q",
        "EF q",
        "AG (p ∨ q)",
        "EG p",
        "A(p U q)",
        "E(p U q)",
        "AG EF p",
        "AG (p ⇒ AF q)",
        "E(p U EG q)",
        "¬AX ¬EX p ∧ (q ⇒ AF p)",
    ])("%s", (text) => {
        for (const model of models) {
            expect(satisfyingStates(model, f(text))).toEqual(ctlSatisfyingStates(model, ctl(text)));
        }
    });

    // Formulas that are not CTL but are equivalent to one, because A distributes over ∧ and E over ∨.
    it.each([
        ["A(F p ∧ G EX q)", "AF p ∧ AG EX q"],
        ["E(F p ∨ G q)", "EF p ∨ EG q"],
        ["A(X p ∧ X AF q)", "AX p ∧ AX AF q"],
    ])("%s has the same satisfying set as CTL %s", (ctlStarText, ctlText) => {
        for (const model of models) {
            expect(satisfyingStates(model, f(ctlStarText))).toEqual(
                ctlSatisfyingStates(model, ctl(ctlText)),
            );
        }
    });
});

describe("satisfyingStates agrees with the LTL checker on 200 random models", () => {
    // An LTL formula φ means "φ on all paths", which in CTL* is A φ.
    it.each(["F G p", "G F p", "p U (q ∧ X p)", "G (p ⇒ X F q)", "¬(p U q)", "X ¬p ∨ G q"])(
        "A(%s) has the same satisfying set as LTL %s",
        (text) => {
            for (const model of models) {
                expect(satisfyingStates(model, f(`A(${text})`))).toEqual(
                    ltlSatisfyingStates(model, ltl(text)),
                );
            }
        },
    );

    it.each(["F G p", "G F p ∧ F q", "p U (q ∧ X p)"])(
        "E(%s) is the complement of A ¬(%s)",
        (text) => {
            for (const model of models) {
                const exists = satisfyingStates(model, f(`E(${text})`));
                const forallNot = satisfyingStates(model, f(`A ¬(${text})`));
                const ids = model.nodes.map((n) => n.id);
                expect(sorted(exists)).toEqual(ids.filter((id) => !forallNot.has(id)));
            }
        },
    );
});

describe("satisfyingStates rejects formulas that are not CTL*", () => {
    it("throws for a temporal operator outside a path quantifier", () => {
        expect(() => satisfyingStates(microwave, ltl("G p"))).toThrow();
    });
});
