import { describe, expect, it } from "vitest";
import { parseLtl } from "../formula";
import type { Formula } from "../types";
import type { Graph } from "../types";
import { holdsOnAllInitialStates, satisfyingStates } from "./check.js";

function f(text: string): Formula {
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

/**
 * S = {s1..s4}, R = {(s1,s2),(s2,s3),(s3,s4),(s4,s4)},
 * L(s1)={p}, L(s2)={p}, L(s3)={p,q}, L(s4)={q}. Ids 0..3 stand for s1..s4.
 */
const testModel: Graph = {
    nodes: [
        node(0, { p: true, q: false }),
        node(1, { p: true, q: false }),
        node(2, { p: true, q: true }),
        node(3, { p: false, q: true }),
    ],
    edges: [
        { id: 0, from: 0, to: 1 },
        { id: 1, from: 1, to: 2 },
        { id: 2, from: 2, to: 3 },
        { id: 3, from: 3, to: 3 },
    ],
    initial: [0],
};

describe("satisfyingStates against the thesis's own worked LTL example", () => {
    it.each([
        ["Xp", [0, 1]],
        ["Fq", [0, 1, 2, 3]],
        ["Gq", [2, 3]],
        ["pUq", [0, 1, 2, 3]],
    ])("%s holds exactly on %o", (formula, expected) => {
        expect([...satisfyingStates(testModel, f(formula))].sort()).toEqual(expected);
    });
});

describe("satisfyingStates on trivial formulas", () => {
    it("⊤ holds everywhere", () => {
        expect(satisfyingStates(testModel, f("⊤"))).toEqual(new Set([0, 1, 2, 3]));
    });

    it("⊥ holds nowhere", () => {
        expect(satisfyingStates(testModel, f("⊥"))).toEqual(new Set());
    });

    it("a contradiction holds nowhere", () => {
        expect(satisfyingStates(testModel, f("p∧¬p"))).toEqual(new Set());
    });

    it("a tautology holds everywhere", () => {
        expect(satisfyingStates(testModel, f("p∨¬p"))).toEqual(new Set([0, 1, 2, 3]));
    });
});

describe("satisfyingStates respects propositional and temporal duality", () => {
    const formulas = ["p", "Xp", "Fq", "Gq", "pUq", "p∧q", "p∨q", "p⇒q"];

    it.each(formulas)("¬¬%s has the same satisfying set as %s", (text) => {
        const double = satisfyingStates(testModel, f(`¬¬(${text})`));
        const plain = satisfyingStates(testModel, f(text));
        expect(double).toEqual(plain);
    });

    it.each(formulas)("%s and its De Morgan negation partition the state space", (text) => {
        const positive = satisfyingStates(testModel, f(text));
        const negative = satisfyingStates(testModel, f(`¬(${text})`));
        const all = new Set([0, 1, 2, 3]);
        expect(new Set([...positive, ...negative])).toEqual(all);
        expect([...positive].some((id) => negative.has(id))).toBe(false);
    });

    it("Gp has the same satisfying set as ¬F¬p", () => {
        expect(satisfyingStates(testModel, f("Gp"))).toEqual(
            satisfyingStates(testModel, f("¬F¬p")),
        );
    });

    it("Fp has the same satisfying set as ¬G¬p", () => {
        expect(satisfyingStates(testModel, f("Fp"))).toEqual(
            satisfyingStates(testModel, f("¬G¬p")),
        );
    });

    it("¬(p U q) matches its direct expansion ¬q ∧ (¬p ∨ X¬(p U q))", () => {
        const direct = satisfyingStates(testModel, f("¬(pUq)"));
        const unfolded = satisfyingStates(testModel, f("¬q∧(¬p∨X¬(pUq))"));
        expect(direct).toEqual(unfolded);
    });

    it("p U q matches its direct expansion q ∨ (p ∧ X(p U q))", () => {
        const direct = satisfyingStates(testModel, f("pUq"));
        const unfolded = satisfyingStates(testModel, f("q∨(p∧X(pUq))"));
        expect(direct).toEqual(unfolded);
    });

    it("p ∧ q satisfies exactly the intersection of Sat(p) and Sat(q)", () => {
        const left = satisfyingStates(testModel, f("p"));
        const right = satisfyingStates(testModel, f("q"));
        const and = satisfyingStates(testModel, f("p∧q"));
        const expected = new Set([...left].filter((id) => right.has(id)));
        expect(and).toEqual(expected);
    });
});

describe("satisfyingStates distinguishes GF and FG", () => {
    const flipFlop: Graph = {
        nodes: [node(0, { p: true }), node(1, { p: false })],
        edges: [
            { id: 0, from: 0, to: 1 },
            { id: 1, from: 1, to: 0 },
        ],
        initial: [0],
    };

    it("GFp (p holds infinitely often) is true everywhere, since the flip-flop keeps recurring", () => {
        expect(satisfyingStates(flipFlop, f("GFp"))).toEqual(new Set([0, 1]));
    });

    it("FGp (p eventually holds forever) is false everywhere, since p keeps toggling off", () => {
        expect(satisfyingStates(flipFlop, f("FGp"))).toEqual(new Set());
    });

    it("GF¬p and FG¬p are the mirror image of the p versions", () => {
        expect(satisfyingStates(flipFlop, f("GF¬p"))).toEqual(new Set([0, 1]));
        expect(satisfyingStates(flipFlop, f("FG¬p"))).toEqual(new Set());
    });
});

describe("satisfyingStates on a terminal (self-looping) state", () => {
    const withTerminal: Graph = {
        nodes: [node(0, { done: false }), node(1, { done: true })],
        edges: [
            { id: 0, from: 0, to: 1 },
            { id: 1, from: 1, to: 1 },
        ],
        initial: [0],
    };

    it("F(done) holds at every state, since the terminal state is always reached", () => {
        expect(satisfyingStates(withTerminal, f("Fdone"))).toEqual(new Set([0, 1]));
    });

    it("G(done) holds only once inside the terminal self-loop", () => {
        expect(satisfyingStates(withTerminal, f("Gdone"))).toEqual(new Set([1]));
    });
});

describe("holdsOnAllInitialStates", () => {
    it("is true exactly when every designated initial state satisfies the formula", () => {
        expect(holdsOnAllInitialStates(testModel, f("Fq"))).toBe(true);
        expect(holdsOnAllInitialStates(testModel, f("Gq"))).toBe(false);
    });
});

describe("satisfyingStates rejects quantified (non-LTL) formulas", () => {
    it("throws for a CTL-shaped formula", () => {
        expect(() => satisfyingStates(testModel, { kind: "exists", arg: f("Xp") })).toThrow();
    });
});
