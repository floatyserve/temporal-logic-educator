import { describe, expect, it } from "vitest";
import type { Graph } from "../types";
import { summarizeResult } from "./resultSummary.ts";

function node(id: number) {
    return { id, label: `s${id}`, propositions: [] };
}

/** Four states, of which s0 and s2 are initial. */
const graph: Graph = {
    nodes: [node(0), node(1), node(2), node(3)],
    edges: [
        { id: 0, from: 0, to: 1 },
        { id: 1, from: 1, to: 2 },
        { id: 2, from: 2, to: 3 },
        { id: 3, from: 3, to: 0 },
    ],
    initial: [0, 2],
};

describe("summarizeResult", () => {
    it("puts the initial states first and keeps the model's node order in both groups", () => {
        const summary = summarizeResult(graph, { satisfying: new Set([0, 1]), holds: false });
        expect(summary.initialStates).toEqual([
            { id: 0, label: "s0", satisfies: true },
            { id: 2, label: "s2", satisfies: false },
        ]);
        expect(summary.otherStates).toEqual([
            { id: 1, label: "s1", satisfies: true },
            { id: 3, label: "s3", satisfies: false },
        ]);
    });

    it("names every initial state when the formula holds", () => {
        const summary = summarizeResult(graph, { satisfying: new Set([0, 2]), holds: true });
        expect(summary.deciding.map((s) => s.label)).toEqual(["s0", "s2"]);
    });

    it("names only the failing initial states when the formula does not hold", () => {
        const summary = summarizeResult(graph, { satisfying: new Set([0, 1, 3]), holds: false });
        expect(summary.deciding.map((s) => s.label)).toEqual(["s2"]);
    });

    it("leaves the other group empty when every state is initial", () => {
        const allInitial: Graph = { ...graph, initial: [0, 1, 2, 3] };
        const summary = summarizeResult(allInitial, { satisfying: new Set(), holds: false });
        expect(summary.otherStates).toEqual([]);
        expect(summary.deciding).toHaveLength(4);
    });
});
