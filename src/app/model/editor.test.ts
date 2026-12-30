import { describe, expect, it } from "vitest";
import { validateGraph } from "../../graph";
import type { Graph } from "../../types";
import {
    createModelState,
    editModel,
    labelProblem,
    type ModelAction,
    type ModelState,
    variableNameProblem,
} from "./editor.ts";

const at = (x: number, y: number) => ({ x, y });

/** Two states s0 ⇄ s1 with variable p; s0 is initial and true in p. */
const twoStates: Graph = {
    nodes: [
        { id: 0, label: "s0", propositions: [{ name: "p", value: true }] },
        { id: 1, label: "s1", propositions: [{ name: "p", value: false }] },
    ],
    edges: [
        { id: 0, from: 0, to: 1 },
        { id: 1, from: 1, to: 0 },
    ],
    initial: [0],
};

function apply(state: ModelState, ...actions: ModelAction[]): ModelState {
    return actions.reduce(editModel, state);
}

describe("createModelState", () => {
    it("starts empty, with counters at 0", () => {
        const state = createModelState();
        expect(state.graph).toEqual({ nodes: [], edges: [], initial: [] });
        expect(state.variables).toEqual([]);
        expect(state.nextNodeId).toBe(0);
        expect(state.nextEdgeId).toBe(0);
    });

    it("takes over a graph as it is, with counters after its largest ids", () => {
        const state = createModelState(twoStates);
        expect(state.graph).toBe(twoStates);
        expect(state.variables).toEqual(["p"]);
        expect(state.nextNodeId).toBe(2);
        expect(state.nextEdgeId).toBe(2);
        expect(state.layout.size).toBe(0);
    });
});

describe("editModel", () => {
    it("adds a state with the lowest unused label, every variable false and its position", () => {
        const state = apply(createModelState(twoStates), { kind: "addNode", position: at(5, 6) });
        expect(state.graph.nodes[2]).toEqual({
            id: 2,
            label: "s2",
            propositions: [{ name: "p", value: false }],
        });
        expect(state.layout.get(2)).toEqual(at(5, 6));
        expect(state.nextNodeId).toBe(3);
    });

    it("never reuses an id, but reuses a freed label", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "deleteNode", id: 1 },
            { kind: "addNode", position: at(0, 0) },
        );
        expect(state.graph.nodes.map((n) => [n.id, n.label])).toEqual([
            [0, "s0"],
            [2, "s1"],
        ]);
    });

    it("deletes a state with its transitions, initial mark and position", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "moveNode", id: 0, position: at(1, 1) },
            { kind: "deleteNode", id: 0 },
        );
        expect(state.graph).toEqual({
            nodes: [twoStates.nodes[1]],
            edges: [],
            initial: [],
        });
        expect(state.layout.has(0)).toBe(false);
    });

    it("moves a state without changing the graph object", () => {
        const before = createModelState(twoStates);
        const after = editModel(before, { kind: "moveNode", id: 1, position: at(3, 4) });
        expect(after.graph).toBe(before.graph);
        expect(after.layout.get(1)).toEqual(at(3, 4));
        expect(before.layout.has(1)).toBe(false);
    });

    it("adds transitions, including self-loops, with fresh ids", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "addEdge", from: 0, to: 0 },
            { kind: "deleteEdge", id: 2 },
            { kind: "addEdge", from: 1, to: 1 },
        );
        expect(state.graph.edges.slice(2)).toEqual([{ id: 3, from: 1, to: 1 }]);
    });

    it("toggles the initial mark", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "setInitial", id: 1, initial: true },
            { kind: "setInitial", id: 0, initial: false },
        );
        expect(state.graph.initial).toEqual([1]);
    });

    it("renames a state", () => {
        const state = editModel(createModelState(twoStates), {
            kind: "setLabel",
            id: 0,
            label: "start",
        });
        expect(state.graph.nodes[0].label).toBe("start");
    });

    it("adds, renames and removes a variable in every state", () => {
        const added = apply(createModelState(twoStates), { kind: "addVariable", name: "q" });
        expect(added.variables).toEqual(["p", "q"]);
        expect(added.graph.nodes.map((n) => n.propositions)).toEqual([
            [
                { name: "p", value: true },
                { name: "q", value: false },
            ],
            [
                { name: "p", value: false },
                { name: "q", value: false },
            ],
        ]);

        const renamed = editModel(added, { kind: "renameVariable", from: "p", to: "red" });
        expect(renamed.variables).toEqual(["red", "q"]);
        expect(renamed.graph.nodes[0].propositions[0]).toEqual({ name: "red", value: true });

        const removed = editModel(renamed, { kind: "removeVariable", name: "red" });
        expect(removed.variables).toEqual(["q"]);
        expect(removed.graph.nodes.map((n) => n.propositions)).toEqual([
            [{ name: "q", value: false }],
            [{ name: "q", value: false }],
        ]);
    });

    it("keeps the variables when the last state is deleted", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "deleteNode", id: 0 },
            { kind: "deleteNode", id: 1 },
            { kind: "addNode", position: at(0, 0) },
        );
        expect(state.graph.nodes[0].propositions).toEqual([{ name: "p", value: false }]);
    });

    it("sets one value of one state", () => {
        const state = editModel(createModelState(twoStates), {
            kind: "setValue",
            id: 1,
            name: "p",
            value: true,
        });
        expect(state.graph.nodes[1].propositions).toEqual([{ name: "p", value: true }]);
        expect(state.graph.nodes[0]).toBe(twoStates.nodes[0]);
    });

    it("starts a new model with ids from 0 again", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "moveNode", id: 0, position: at(1, 1) },
            { kind: "clear" },
        );
        expect(state.graph).toEqual({ nodes: [], edges: [], initial: [] });
        expect(state.variables).toEqual([]);
        expect(state.layout.size).toBe(0);
        expect(apply(state, { kind: "addNode", position: at(0, 0) }).graph.nodes[0]).toMatchObject({
            id: 0,
            label: "s0",
        });
        expect(editModel(state, { kind: "clear" })).toBe(state);
    });

    describe("returns the same state for an action that would break an invariant", () => {
        const state = createModelState(twoStates);
        const refused: [string, ModelAction][] = [
            ["move an unknown state", { kind: "moveNode", id: 9, position: at(0, 0) }],
            ["delete an unknown state", { kind: "deleteNode", id: 9 }],
            ["add a duplicate transition", { kind: "addEdge", from: 0, to: 1 }],
            ["add a transition to an unknown state", { kind: "addEdge", from: 0, to: 9 }],
            ["delete an unknown transition", { kind: "deleteEdge", id: 9 }],
            ["mark an initial state again", { kind: "setInitial", id: 0, initial: true }],
            ["mark an unknown state initial", { kind: "setInitial", id: 9, initial: true }],
            ["give a label that is taken", { kind: "setLabel", id: 0, label: "s1" }],
            ["give an invalid label", { kind: "setLabel", id: 0, label: "my state" }],
            ["add a variable that exists", { kind: "addVariable", name: "p" }],
            ["add a variable no formula can use", { kind: "addVariable", name: "Red" }],
            ["rename to an existing variable", { kind: "renameVariable", from: "p", to: "p" }],
            ["rename an unknown variable", { kind: "renameVariable", from: "x", to: "y" }],
            ["rename to an invalid name", { kind: "renameVariable", from: "p", to: "#0" }],
            ["remove an unknown variable", { kind: "removeVariable", name: "x" }],
            [
                "set a value that is already set",
                { kind: "setValue", id: 0, name: "p", value: true },
            ],
            ["set an unknown variable", { kind: "setValue", id: 0, name: "x", value: true }],
            ["pin an unknown state", { kind: "pinNode", id: 9, pinned: true }],
            ["release a state that is not pinned", { kind: "pinNode", id: 0, pinned: false }],
            [
                "set positions that are already set",
                { kind: "setPositions", positions: state.layout },
            ],
            [
                "set the position of an unknown state",
                { kind: "setPositions", positions: new Map([[9, at(0, 0)]]) },
            ],
        ];
        it.each(refused)("%s", (_, action) => {
            expect(editModel(state, action)).toBe(state);
        });
    });

    describe("pinning and positions", () => {
        const state = createModelState(twoStates);

        it("pins a state moved with pin, and leaves others free", () => {
            const moved = apply(state, { kind: "moveNode", id: 0, position: at(5, 6), pin: true });
            expect(moved.layout.get(0)).toEqual(at(5, 6));
            expect([...moved.pinned]).toEqual([0]);
            const free = apply(state, { kind: "moveNode", id: 1, position: at(5, 6) });
            expect(free.pinned.size).toBe(0);
        });

        it("pins and releases a state", () => {
            const pinned = apply(state, { kind: "pinNode", id: 1, pinned: true });
            expect([...pinned.pinned]).toEqual([1]);
            expect(apply(pinned, { kind: "pinNode", id: 1, pinned: false }).pinned.size).toBe(0);
        });

        it("forgets the pin of a deleted state", () => {
            const pinned = apply(state, { kind: "pinNode", id: 1, pinned: true });
            expect(apply(pinned, { kind: "deleteNode", id: 1 }).pinned.size).toBe(0);
        });

        it("sets many positions without changing the graph", () => {
            const positioned = apply(state, {
                kind: "setPositions",
                positions: new Map([
                    [0, at(1, 1)],
                    [1, at(2, 2)],
                    [9, at(3, 3)],
                ]),
            });
            expect(positioned.graph).toBe(state.graph);
            expect([...positioned.layout]).toEqual([
                [0, at(1, 1)],
                [1, at(2, 2)],
            ]);
        });

        it("keeps pins of states that still exist when the graph is replaced", () => {
            const pinned = apply(
                state,
                { kind: "pinNode", id: 0, pinned: true },
                { kind: "pinNode", id: 1, pinned: true },
            );
            const replaced = editModel(pinned, {
                kind: "replaceGraph",
                graph: { ...twoStates, nodes: [twoStates.nodes[0]], edges: [], initial: [0] },
            });
            expect([...replaced.pinned]).toEqual([0]);
        });
    });

    describe("replaceGraph", () => {
        it("keeps positions of ids that still exist and drops the others", () => {
            const placed = apply(
                createModelState(twoStates),
                { kind: "moveNode", id: 0, position: at(1, 2) },
                { kind: "moveNode", id: 1, position: at(3, 4) },
            );
            const replaced = editModel(placed, {
                kind: "replaceGraph",
                graph: { ...twoStates, nodes: [twoStates.nodes[0]], edges: [], initial: [0] },
            });
            expect([...replaced.layout]).toEqual([[0, at(1, 2)]]);
        });

        it("lists every initial state once", () => {
            const state = createModelState({ ...twoStates, initial: [0, 1, 0] });
            expect(state.graph.initial).toEqual([0, 1]);
        });

        it("never moves the id counters back", () => {
            const grown = apply(
                createModelState(twoStates),
                { kind: "addNode", position: at(0, 0) },
                { kind: "addEdge", from: 2, to: 2 },
            );
            const replaced = editModel(grown, { kind: "replaceGraph", graph: twoStates });
            expect(replaced.nextNodeId).toBe(3);
            expect(replaced.nextEdgeId).toBe(3);
        });

        it("orders every state's variables like the first state's", () => {
            const shuffled: Graph = {
                ...twoStates,
                nodes: [
                    {
                        id: 0,
                        label: "s0",
                        propositions: [
                            { name: "p", value: true },
                            { name: "q", value: false },
                        ],
                    },
                    {
                        id: 1,
                        label: "s1",
                        propositions: [
                            { name: "q", value: true },
                            { name: "p", value: false },
                        ],
                    },
                ],
            };
            const state = createModelState(shuffled);
            expect(state.graph.nodes[1].propositions).toEqual([
                { name: "p", value: false },
                { name: "q", value: true },
            ]);
            expect(state.graph.nodes[0]).toBe(shuffled.nodes[0]);
        });
    });

    it("keeps a model valid through a sequence of edits", () => {
        const state = apply(
            createModelState(twoStates),
            { kind: "addNode", position: at(0, 0) },
            { kind: "addEdge", from: 1, to: 2 },
            { kind: "addEdge", from: 2, to: 2 },
            { kind: "setLabel", id: 2, label: "end" },
            { kind: "addVariable", name: "q" },
            { kind: "setValue", id: 2, name: "q", value: true },
            { kind: "deleteNode", id: 0 },
            { kind: "setInitial", id: 1, initial: true },
        );
        expect(validateGraph(state.graph)).toEqual([]);
    });
});

describe("name checks", () => {
    const state = createModelState(twoStates);

    it("explains why a label cannot be used", () => {
        expect(labelProblem(state, 0, "start")).toBeNull();
        expect(labelProblem(state, 0, "s0")).toBeNull();
        expect(labelProblem(state, 0, "s1")).toBe("taken");
        expect(labelProblem(state, 0, "my state")).toBe("invalid");
        expect(labelProblem(state, 0, "")).toBe("invalid");
    });

    it("explains why a variable name cannot be used", () => {
        expect(variableNameProblem(state, "q")).toBeNull();
        expect(variableNameProblem(state, "p")).toBe("taken");
        expect(variableNameProblem(state, "Red")).toBe("invalid");
        expect(variableNameProblem(state, "")).toBe("invalid");
    });
});
