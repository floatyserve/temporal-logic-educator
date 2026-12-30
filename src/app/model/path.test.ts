import { describe, expect, it } from "vitest";
import type { Graph } from "../../types";
import { cutPath, followPath, repairPath, startPath, successors } from "./path.ts";

/** Builds a graph from transitions "a->b"; states 0…n-1 with no variables. */
function graph(states: number, transitions: string[], initial: number[] = [0]): Graph {
    return {
        nodes: Array.from({ length: states }, (_, id) => ({
            id,
            label: `s${id}`,
            propositions: [],
        })),
        edges: transitions.map((t, id) => {
            const [from, to] = t.split("->").map(Number);
            return { id, from, to };
        }),
        initial,
    };
}

/** A cycle 0 → 1 → 2 → 0, no choices anywhere. */
const cycle = graph(3, ["0->1", "1->2", "2->0"]);
/** 0 branches to 1 and 2; 1 loops on itself; 2 goes back to 0. */
const branching = graph(3, ["0->1", "0->2", "1->1", "2->0"]);

describe("successors", () => {
    it("lists each successor once, in the order of the transitions", () => {
        expect(successors(branching, 0)).toEqual([1, 2]);
        expect(successors(branching, 1)).toEqual([1]);
    });
});

describe("startPath", () => {
    it("follows every step without a choice and closes the lasso", () => {
        expect(startPath(cycle, 0)).toEqual({ states: [0, 1, 2], loop: 0 });
    });

    it("stops where the model branches", () => {
        expect(startPath(branching, 0)).toEqual({ states: [0], loop: null });
    });

    it("stops at a state without a successor", () => {
        expect(startPath(graph(2, ["0->1"]), 0)).toEqual({ states: [0, 1], loop: null });
    });
});

describe("followPath", () => {
    it("takes the chosen step and then the forced ones", () => {
        const path = startPath(branching, 0);
        expect(followPath(branching, path, 2)).toEqual({ states: [0, 2], loop: 0 });
        // A self-loop closes the lasso on the last state itself.
        expect(followPath(branching, path, 1)).toEqual({ states: [0, 1], loop: 1 });
    });

    it("refuses a step that is not a transition, or on a closed path", () => {
        const open = startPath(branching, 0);
        expect(followPath(branching, open, 0)).toBe(open);
        const closed = startPath(cycle, 0);
        expect(followPath(cycle, closed, 0)).toBe(closed);
    });
});

describe("cutPath", () => {
    it("keeps the states up to the given one and opens the path", () => {
        expect(cutPath({ states: [0, 1, 2], loop: 0 }, 1)).toEqual({ states: [0, 1], loop: null });
    });

    it("reopens a closed path at its last state", () => {
        expect(cutPath({ states: [0, 1, 2], loop: 0 }, 2)).toEqual({
            states: [0, 1, 2],
            loop: null,
        });
    });

    it("changes nothing at the end of an open path or outside it", () => {
        const open = { states: [0, 1], loop: null };
        expect(cutPath(open, 1)).toBe(open);
        expect(cutPath(open, 5)).toBe(open);
    });
});

describe("repairPath", () => {
    it("starts in the first initial state when there is no path yet", () => {
        expect(repairPath(cycle, null)).toEqual({ states: [0, 1, 2], loop: 0 });
    });

    it("has no path without an initial state", () => {
        expect(repairPath(graph(2, ["0->1", "1->0"], []), null)).toBeNull();
    });

    it("keeps a path that is still possible as the same object", () => {
        const path = startPath(cycle, 0);
        expect(repairPath({ ...cycle, nodes: [...cycle.nodes] }, path)).toBe(path);
    });

    it("cuts at the first transition that is gone and follows forced steps from there", () => {
        const path = followPath(branching, startPath(branching, 0), 2); // 0 2 ↺0
        const without02 = graph(3, ["0->1", "1->1", "2->0"]);
        expect(repairPath(without02, path)).toEqual({ states: [0, 1], loop: 1 });
    });

    it("opens a lasso whose closing transition is gone", () => {
        const path = startPath(cycle, 0); // 0 1 2 ↺0
        const opened = graph(3, ["0->1", "1->2"]);
        expect(repairPath(opened, path)).toEqual({ states: [0, 1, 2], loop: null });
    });

    it("starts again when the first state is no longer initial", () => {
        const path = startPath(cycle, 0);
        expect(repairPath({ ...cycle, initial: [1] }, path)).toEqual({
            states: [1, 2, 0],
            loop: 0,
        });
    });
});
