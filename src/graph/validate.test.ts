import { describe, expect, it } from "vitest";
import type { Graph } from "../types";
import { validateGraph } from "./validate.ts";

const semaphore: Graph = {
    nodes: [
        { id: 0, label: "s0", propositions: [{ name: "green", value: true }] },
        { id: 1, label: "s1", propositions: [{ name: "green", value: false }] },
    ],
    edges: [
        { id: 0, from: 0, to: 1 },
        { id: 1, from: 1, to: 0 },
    ],
    initial: [0],
};

describe("validateGraph", () => {
    it("accepts a well-formed total model", () => {
        expect(validateGraph(semaphore)).toEqual([]);
    });

    it("flags an empty model", () => {
        expect(validateGraph({ nodes: [], edges: [], initial: [] })).toEqual([
            { kind: "no-nodes" },
            { kind: "no-initial-states" },
        ]);
    });

    it("flags a node with no outgoing transition", () => {
        const graph: Graph = {
            ...semaphore,
            edges: [{ id: 0, from: 0, to: 1 }],
        };
        expect(validateGraph(graph)).toEqual([{ kind: "not-total", nodeId: 1, label: "s1" }]);
    });

    it("flags an edge referencing an unknown node", () => {
        const graph: Graph = {
            ...semaphore,
            edges: [...semaphore.edges, { id: 2, from: 1, to: 99 }],
        };
        expect(validateGraph(graph)).toContainEqual({
            kind: "unknown-edge-endpoint",
            edgeId: 2,
            referencedId: 99,
        });
    });

    it("flags an initial state referencing an unknown node", () => {
        const graph: Graph = { ...semaphore, initial: [99] };
        expect(validateGraph(graph)).toContainEqual({
            kind: "unknown-initial-state",
            referencedId: 99,
        });
    });

    it("flags nodes with inconsistent proposition sets", () => {
        const graph: Graph = {
            ...semaphore,
            nodes: [
                semaphore.nodes[0],
                { id: 1, label: "s1", propositions: [{ name: "yellow", value: true }] },
            ],
        };
        expect(validateGraph(graph)).toContainEqual({
            kind: "inconsistent-propositions",
            nodeId: 1,
            label: "s1",
            expected: ["green"],
            actual: ["yellow"],
        });
    });

    it("flags a duplicate proposition name on one node", () => {
        const graph: Graph = {
            ...semaphore,
            nodes: [
                {
                    id: 0,
                    label: "s0",
                    propositions: [
                        { name: "green", value: true },
                        { name: "green", value: false },
                    ],
                },
                semaphore.nodes[1],
            ],
        };
        expect(validateGraph(graph)).toContainEqual({
            kind: "duplicate-proposition-name",
            nodeId: 0,
            label: "s0",
            name: "green",
        });
    });

    it("flags a transition listed more than once, once per pair", () => {
        const graph: Graph = {
            ...semaphore,
            edges: [...semaphore.edges, { id: 2, from: 0, to: 1 }, { id: 3, from: 0, to: 1 }],
        };
        expect(validateGraph(graph)).toEqual([{ kind: "duplicate-edge", from: 0, to: 1 }]);
    });

    it("flags a label that is not one word starting with a letter", () => {
        for (const label of ["", "my state", "1st", "a|b", "s-1"]) {
            const graph: Graph = {
                ...semaphore,
                nodes: [{ ...semaphore.nodes[0], label }, semaphore.nodes[1]],
            };
            expect(validateGraph(graph)).toEqual([{ kind: "invalid-label", nodeId: 0, label }]);
        }
    });

    it("accepts labels with digits, _ and non-English letters", () => {
        const graph: Graph = {
            ...semaphore,
            nodes: [
                { ...semaphore.nodes[0], label: "Červená_1" },
                { ...semaphore.nodes[1], label: "s1" },
            ],
        };
        expect(validateGraph(graph)).toEqual([]);
    });

    it("flags a label used by more than one state, once", () => {
        const graph: Graph = {
            ...semaphore,
            nodes: [
                { ...semaphore.nodes[0], label: "go" },
                { ...semaphore.nodes[1], label: "go" },
                { id: 2, label: "go", propositions: [{ name: "green", value: false }] },
            ],
            edges: [...semaphore.edges, { id: 2, from: 2, to: 2 }],
        };
        expect(validateGraph(graph)).toEqual([{ kind: "duplicate-label", label: "go" }]);
    });

    it("flags a variable name that a formula could not refer to, once", () => {
        const rename = (name: string) => ({ name, value: true });
        const graph: Graph = {
            ...semaphore,
            nodes: semaphore.nodes.map((node) => ({ ...node, propositions: [rename("#0")] })),
        };
        expect(validateGraph(graph)).toEqual([{ kind: "invalid-variable-name", name: "#0" }]);
    });
});
