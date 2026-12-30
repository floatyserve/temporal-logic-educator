import { describe, expect, it } from "vitest";
import { randomModels } from "../../testing/models.ts";
import type { Graph } from "../../types";
import type { Position } from "./editor.ts";
import { TRAFFIC_LIGHT_TEXT } from "./examples";
import { analyzeModel } from "./analysis.ts";
import { NODE_RADIUS } from "./geometry.ts";
import {
    createLayoutSimulation,
    placeNodes,
    simulationPositions,
    syncSimulation,
} from "./layout.ts";

function trafficLight(): Graph {
    const analysis = analyzeModel(TRAFFIC_LIGHT_TEXT);
    if (analysis.status !== "valid") {
        throw new Error("example is invalid");
    }
    return analysis.graph;
}

function minimumDistance(positions: Position[]): number {
    let min = Infinity;
    for (let i = 0; i < positions.length; i++) {
        for (let j = i + 1; j < positions.length; j++) {
            const a = positions[i];
            const b = positions[j];
            min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
        }
    }
    return min;
}

describe("placeNodes", () => {
    it("places every state, without overlaps", () => {
        const graph = trafficLight();
        const layout = placeNodes(graph, new Map());
        expect([...layout.keys()].sort()).toEqual([0, 1, 2, 3]);
        expect(minimumDistance([...layout.values()])).toBeGreaterThan(2 * NODE_RADIUS);
    });

    it("is deterministic", () => {
        const graph = trafficLight();
        expect([...placeNodes(graph, new Map())]).toEqual([...placeNodes(graph, new Map())]);
    });

    it("returns the same map when every state is placed", () => {
        const graph = trafficLight();
        const layout = placeNodes(graph, new Map());
        expect(placeNodes(graph, layout)).toBe(layout);
    });

    it("does not move states that already have a position", () => {
        const graph = trafficLight();
        const given = new Map<number, Position>([
            [0, { x: 500, y: 500 }],
            [2, { x: 700, y: 500 }],
        ]);
        const layout = placeNodes(graph, given);
        expect(layout.get(0)).toEqual({ x: 500, y: 500 });
        expect(layout.get(2)).toEqual({ x: 700, y: 500 });
        expect(given.size).toBe(2);
        // The new states are placed near the existing ones, not somewhere far away.
        for (const id of [1, 3]) {
            const { x, y } = layout.get(id)!;
            expect(Math.hypot(x - 600, y - 500)).toBeLessThan(400);
        }
    });

    it("keeps states apart in random models", () => {
        for (const graph of randomModels(50)) {
            const layout = placeNodes(graph, new Map());
            expect(layout.size).toBe(graph.nodes.length);
            if (graph.nodes.length > 1) {
                expect(minimumDistance([...layout.values()])).toBeGreaterThan(2 * NODE_RADIUS);
            }
        }
    });
});

describe("the live layout simulation", () => {
    function setUp() {
        const graph = trafficLight();
        const layout = placeNodes(graph, new Map());
        const simulation = createLayoutSimulation();
        syncSimulation(simulation, graph, layout, new Set());
        return { graph, layout, simulation };
    }

    it("starts the states at their positions and reports the first sync as a structure change", () => {
        const graph = trafficLight();
        const layout = placeNodes(graph, new Map());
        const simulation = createLayoutSimulation();
        expect(syncSimulation(simulation, graph, layout, new Set())).toEqual({
            structure: true,
            pins: false,
        });
        expect(simulationPositions(simulation)).toEqual(layout);
    });

    it("reports nothing when the model did not change in a way that moves states", () => {
        const { graph, layout, simulation } = setUp();
        const relabelled = {
            ...graph,
            nodes: graph.nodes.map((n) => ({ ...n, label: `x${n.id}` })),
        };
        expect(syncSimulation(simulation, relabelled, layout, new Set())).toEqual({
            structure: false,
            pins: false,
        });
    });

    it("keeps the animated positions of known states and takes new states from the layout", () => {
        const { graph, layout, simulation } = setUp();
        simulation.tick(5);
        const animated = simulationPositions(simulation);
        const added = {
            ...graph,
            nodes: [...graph.nodes, { ...graph.nodes[0], id: 9, label: "s9" }],
            edges: [...graph.edges, { id: 9, from: 9, to: 0 }],
        };
        const withNew = new Map(layout).set(9, { x: 500, y: 500 });
        expect(syncSimulation(simulation, added, withNew, new Set()).structure).toBe(true);
        const positions = simulationPositions(simulation);
        expect(positions.get(9)).toEqual({ x: 500, y: 500 });
        expect(positions.get(0)).toEqual(animated.get(0));
    });

    it("notices a removed transition", () => {
        const { graph, layout, simulation } = setUp();
        const fewer = { ...graph, edges: graph.edges.slice(1) };
        expect(syncSimulation(simulation, fewer, layout, new Set()).structure).toBe(true);
    });

    it("holds a pinned state where the user put it while the others move", () => {
        const { graph, layout, simulation } = setUp();
        const moved = new Map(layout).set(0, { x: 300.123, y: -200 });
        expect(syncSimulation(simulation, graph, moved, new Set([0]))).toEqual({
            structure: false,
            pins: true,
        });
        simulation.alpha(1).tick(50);
        const positions = simulationPositions(simulation);
        // Exactly where it was put, not rounded like the moving states.
        expect(positions.get(0)).toEqual({ x: 300.123, y: -200 });
        expect(positions.get(1)).not.toEqual(layout.get(1));
        // Moving it again is a pin change too; releasing it lets it move.
        expect(syncSimulation(simulation, graph, moved, new Set([0])).pins).toBe(false);
        expect(syncSimulation(simulation, graph, moved, new Set()).pins).toBe(true);
        simulation.alpha(1).tick(50);
        expect(simulationPositions(simulation).get(0)).not.toEqual({ x: 300.123, y: -200 });
    });

    it("settles without overlaps", () => {
        const graph = randomModels(3)[2];
        const simulation = createLayoutSimulation();
        syncSimulation(simulation, graph, placeNodes(graph, new Map()), new Set());
        simulation.alpha(1).tick(200);
        expect(minimumDistance([...simulationPositions(simulation).values()])).toBeGreaterThan(
            2 * NODE_RADIUS,
        );
    });
});
