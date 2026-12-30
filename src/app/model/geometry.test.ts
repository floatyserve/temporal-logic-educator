import { describe, expect, it } from "vitest";
import {
    graphBounds,
    initialArrowPath,
    loopDirection,
    NODE_RADIUS,
    pendingTransitionPath,
    selfLoopPath,
    stateAt,
    transitionPath,
} from "./geometry.ts";

/** The numbers of an SVG path as [x, y] points. */
function points(path: string): [number, number][] {
    const numbers = path.match(/-?\d+(\.\d+)?/g)!.map(Number);
    return Array.from({ length: numbers.length / 2 }, (_, i) => [
        numbers[2 * i],
        numbers[2 * i + 1],
    ]);
}

const distance = ([x, y]: [number, number], c: { x: number; y: number }) =>
    Math.hypot(x - c.x, y - c.y);

describe("transitionPath", () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };

    it("draws a straight arrow from circle edge to circle edge", () => {
        expect(transitionPath(a, b, false)).toBe(`M ${NODE_RADIUS} 0 L ${100 - NODE_RADIUS} 0`);
    });

    it("draws both directions of a pair as the two halves of one straight line", () => {
        const there = points(transitionPath(a, b, true));
        const back = points(transitionPath(b, a, true));
        expect(there).toHaveLength(2);
        expect(back).toHaveLength(2);
        // Both start in the middle between the states and end on their own target's circle.
        const middle = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        for (const [x, y] of [there[0], back[0]]) {
            expect(x).toBeCloseTo(middle[0], 1);
            expect(y).toBeCloseTo(middle[1], 1);
        }
        expect(distance(there[1], b)).toBeCloseTo(NODE_RADIUS, 1);
        expect(distance(back[1], a)).toBeCloseTo(NODE_RADIUS, 1);
        // All on the line between the states: no bend to either side.
        for (const [, y] of [...there, ...back]) expect(y).toBeCloseTo(middle[1], 1);
    });

    it("does not break when two states are at the same place", () => {
        expect(transitionPath(a, a, false)).not.toContain("NaN");
        expect(transitionPath(a, a, true)).not.toContain("NaN");
    });
});

describe("selfLoopPath", () => {
    it("leaves and re-enters the circle at its top", () => {
        const at = { x: 10, y: 20 };
        const path = points(selfLoopPath(at));
        const [start, , , end] = path;
        expect(distance(start, at)).toBeCloseTo(NODE_RADIUS, 1);
        expect(distance(end, at)).toBeCloseTo(NODE_RADIUS, 1);
        expect(start[1]).toBeLessThan(at.y);
        expect(end[1]).toBeLessThan(at.y);
        expect(start[0]).toBeLessThan(end[0]);
    });
});

describe("selfLoopPath in other directions", () => {
    const at = { x: 0, y: 0 };

    it.each([
        [0, "right", ([x]: [number, number]) => x > 0],
        [180, "left", ([x]: [number, number]) => x < 0],
        [-45, "up-right", ([x, y]: [number, number]) => x > 0 && y < 0],
    ])("points %s degrees (%s)", (direction, _, onSide) => {
        const path = points(selfLoopPath(at, direction));
        for (const p of path) {
            expect(onSide(p)).toBe(true);
        }
        expect(distance(path[0], at)).toBeCloseTo(NODE_RADIUS, 1);
        expect(distance(path[3], at)).toBeCloseTo(NODE_RADIUS, 1);
    });

    it("is the same loop as before for the default direction", () => {
        expect(selfLoopPath(at, -90)).toBe(selfLoopPath(at));
    });
});

describe("loopDirection", () => {
    const at = { x: 0, y: 0 };
    const up = { x: 0, y: -100 };
    const right = { x: 100, y: 0 };
    const upRight = { x: 100, y: -100 };

    it("prefers up when nothing is there", () => {
        expect(loopDirection(at, [], false)).toBe(-90);
        expect(loopDirection(at, [right], true)).toBe(-90);
    });

    it("moves away from a transition coming from above", () => {
        // Up-left and up-right are only 45° from it; right is the first side 60° clear.
        expect(loopDirection(at, [up], false)).toBe(0);
    });

    it("avoids the initial-state arrow and every transition", () => {
        // Up, up-right, right and (initial arrow) left are taken: no side is 60° clear, and
        // up-left is the furthest from all of them (45°).
        const direction = loopDirection(at, [up, upRight, right], true);
        expect(direction).toBe(-135);
    });

    it("never points down, under the state's variables", () => {
        const around = [-90, -45, -135, 0, 180].map((d) => ({
            x: 100 * Math.cos((d * Math.PI) / 180),
            y: 100 * Math.sin((d * Math.PI) / 180),
        }));
        expect([-90, -45, -135, 0, 180]).toContain(loopDirection(at, around, false));
    });

    it("ignores a neighbour at the same place", () => {
        expect(loopDirection(at, [at], false)).toBe(-90);
    });
});

describe("initialArrowPath", () => {
    it("points into the state from its left and ends on the circle", () => {
        const [start, end] = points(initialArrowPath({ x: 50, y: 50 }));
        expect(end).toEqual([50 - NODE_RADIUS, 50]);
        expect(start[0]).toBeLessThan(end[0]);
        expect(start[1]).toBe(50);
    });
});

describe("graphBounds", () => {
    it("is null for no states", () => {
        expect(graphBounds([])).toBeNull();
    });

    it("covers every state with its loop, arrow and variables", () => {
        const bounds = graphBounds([
            { x: 0, y: 0 },
            { x: 200, y: 100 },
        ])!;
        expect(bounds.minX).toBeLessThan(-NODE_RADIUS);
        expect(bounds.minY).toBeLessThan(-NODE_RADIUS);
        expect(bounds.maxX).toBeGreaterThan(200 + NODE_RADIUS);
        expect(bounds.maxY).toBeGreaterThan(100 + NODE_RADIUS);
    });
});

describe("pendingTransitionPath", () => {
    it("runs from the source's circle to the pointer", () => {
        expect(pendingTransitionPath({ x: 0, y: 0 }, { x: 100, y: 0 })).toBe(
            `M ${NODE_RADIUS} 0 L 100 0`,
        );
    });

    it("is empty while the pointer is inside the source", () => {
        expect(pendingTransitionPath({ x: 0, y: 0 }, { x: 5, y: 5 })).toBe("");
    });
});

describe("stateAt", () => {
    const layout = new Map([
        [0, { x: 0, y: 0 }],
        [1, { x: 30, y: 0 }],
    ]);

    it("finds the state whose circle contains the point", () => {
        expect(stateAt([0, 1], layout, { x: -10, y: 5 })).toBe(0);
        expect(stateAt([0, 1], layout, { x: 50, y: 0 })).toBe(1);
    });

    it("prefers the state drawn on top where circles overlap", () => {
        expect(stateAt([0, 1], layout, { x: 15, y: 0 })).toBe(1);
        expect(stateAt([1, 0], layout, { x: 15, y: 0 })).toBe(0);
    });

    it("returns null on empty canvas or for states without a position", () => {
        expect(stateAt([0, 1], layout, { x: 200, y: 200 })).toBeNull();
        expect(stateAt([7], layout, { x: 0, y: 0 })).toBeNull();
    });
});
