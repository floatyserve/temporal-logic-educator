import { describe, expect, it } from "vitest";
import { formulaKey, parseCtl, parseLtl } from "../formula";
import { satisfyingStates as ltlSatisfyingStates } from "../ltl";
import type { Formula, Graph } from "../types";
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

function node(id: number, values: Record<string, boolean>) {
    return {
        id,
        label: `s${id}`,
        propositions: Object.entries(values).map(([name, value]) => ({ name, value })),
    };
}

function edges(pairs: [number, number][]) {
    return pairs.map(([from, to], id) => ({ id, from, to }));
}

function sorted(states: Set<number>): number[] {
    return [...states].sort((a, b) => a - b);
}

/**
 * The branching model from the thesis's CTL semantics section. Ids 1..3 stand for s1..s3.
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

/**
 * The microwave oven of Clarke, Grumberg and Peled, as in the thesis's CTL example.
 * Ids 1..7 stand for s1..s7; propositions are lowercase because the grammar requires it.
 */
const microwave: Graph = {
    nodes: [
        node(1, { start: false, close: false, heat: false, error: false }),
        node(2, { start: true, close: false, heat: false, error: true }),
        node(3, { start: false, close: true, heat: false, error: false }),
        node(4, { start: false, close: true, heat: true, error: false }),
        node(5, { start: true, close: true, heat: false, error: true }),
        node(6, { start: true, close: true, heat: false, error: false }),
        node(7, { start: true, close: true, heat: true, error: false }),
    ],
    edges: edges([
        [1, 2],
        [1, 3],
        [2, 5],
        [3, 1],
        [3, 6],
        [4, 1],
        [4, 3],
        [4, 4],
        [5, 2],
        [5, 3],
        [6, 7],
        [7, 4],
    ]),
    initial: [1],
};

describe("satisfyingStates against the thesis's CTL semantics example", () => {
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

describe("labelStates against the thesis's microwave example", () => {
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
    ])("labels %s on %o, as in the thesis's table", (subformula, expected) => {
        expect(labelOf(subformula)).toEqual(expected);
    });

    it("labels no state with the whole formula, so the property does not hold", () => {
        expect(sorted([...labelling.values()].at(-1)!)).toEqual([]);
    });

    it("finds E(⊤ U (start ∧ EG ¬heat)) in every state, as in the thesis's table", () => {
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

/** A small deterministic pseudo-random generator (mulberry32), so failures are reproducible. */
function random(seed: number): () => number {
    let state = seed;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** A random total model with 1–6 states over the propositions p and q. */
function randomModel(next: () => number): Graph {
    const size = 1 + Math.floor(next() * 6);
    const nodes = Array.from({ length: size }, (_, id) =>
        node(id, { p: next() < 0.5, q: next() < 0.5 }),
    );
    const pairs: [number, number][] = [];
    for (let from = 0; from < size; from++) {
        const targets = nodes.map((n) => n.id).filter(() => next() < 0.35);
        if (targets.length === 0) {
            targets.push(Math.floor(next() * size));
        }
        for (const to of targets) {
            pairs.push([from, to]);
        }
    }
    return { nodes, edges: edges(pairs), initial: [0] };
}

const randomModels = Array.from({ length: 200 }, (_, i) => randomModel(random(i + 1)));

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
        for (const model of randomModels) {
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
        for (const model of randomModels) {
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
