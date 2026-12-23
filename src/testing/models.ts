import type { Graph } from "../types";

/*
 * Models and helpers shared by the model-checker tests. Test-only: nothing in the app imports this.
 */

/**
 * A state with the given propositions, labelled "s" + id like the text format does.
 *
 * @param id - The state id.
 * @param values - Each proposition's truth value in this state.
 * @returns A node of a Kripke model.
 */
export function node(id: number, values: Record<string, boolean>) {
    return {
        id,
        label: `s${id}`,
        propositions: Object.entries(values).map(([name, value]) => ({ name, value })),
    };
}

/**
 * Numbered transitions from (from, to) pairs.
 *
 * @param pairs - The transitions.
 * @returns Edges with ids 0, 1, 2, … in the given order.
 */
export function edges(pairs: [number, number][]) {
    return pairs.map(([from, to], id) => ({ id, from, to }));
}

/**
 * A set of state ids as a sorted array, for readable test expectations.
 *
 * @param states - State ids.
 * @returns The ids in ascending order.
 */
export function sorted(states: Set<number>): number[] {
    return [...states].sort((a, b) => a - b);
}

/**
 * The microwave oven of Clarke, Grumberg and Peled, used for the CTL and the CTL* worked examples.
 * Ids 1..7 stand for s1..s7; propositions are lowercase because the grammar requires it.
 */
export const microwave: Graph = {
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

/**
 * Random total models for cross-checking the checkers against each other. The same seeds give
 * the same models on every run, so a failure can be reproduced.
 *
 * @param count - How many models to generate.
 * @returns `count` models with 1–6 states over p and q, each with initial state 0.
 */
export function randomModels(count: number): Graph[] {
    return Array.from({ length: count }, (_, i) => randomModel(random(i + 1)));
}
