import type { Graph, Node } from "../../types";

/**
 * One run through the model, as the user follows it in the path view: a start that may close
 * into a lasso. In a finite model every infinite run that is followed far enough comes back to a
 * state it has visited, so a closed path stands for the infinite run
 * `states[0] … states[loop - 1] (states[loop] … states[last])^ω`.
 */
export interface ModelPath {
    /** The states in order, each at most once. The first is an initial state. */
    readonly states: readonly Node["id"][];
    /**
     * Where the last state goes next when it goes back to a state already on the path: an index
     * into `states` (the last index for a self-loop). `null` while the path is still open.
     */
    readonly loop: number | null;
}

/**
 * The states a state has transitions to, each once, in the order of the transitions.
 *
 * @param graph - The model.
 * @param id - A state.
 * @returns Its successors.
 */
export function successors(graph: Graph, id: Node["id"]): Node["id"][] {
    return [...new Set(graph.edges.filter((e) => e.from === id).map((e) => e.to))];
}

/**
 * A path from an initial state, already following every step that has no choice.
 *
 * @param graph - The model.
 * @param start - The initial state to start in.
 * @returns The path.
 */
export function startPath(graph: Graph, start: Node["id"]): ModelPath {
    return followForced(graph, { states: [start], loop: null });
}

/**
 * Goes one step further along an open path, then on through every step that has no choice.
 * A step to a state already on the path closes the lasso.
 *
 * @param graph - The model.
 * @param path - An open path.
 * @param next - A successor of the path's last state.
 * @returns The longer path, or `path` itself if the step is not possible.
 */
export function followPath(graph: Graph, path: ModelPath, next: Node["id"]): ModelPath {
    const last = path.states[path.states.length - 1];
    if (path.loop !== null || !hasEdge(graph, last, next)) {
        return path;
    }
    return followForced(graph, step(path, next));
}

/**
 * Cuts a path after one of its states, so the user can take a different way from there. The
 * steps after it are forgotten and no step is taken automatically, so the choice is the user's.
 *
 * @param path - The path.
 * @param index - The position of the state to keep as the last one.
 * @returns The shorter, open path, or `path` itself when there is nothing to cut.
 */
export function cutPath(path: ModelPath, index: number): ModelPath {
    if (index < 0 || index >= path.states.length) {
        return path;
    }
    if (index === path.states.length - 1 && path.loop === null) {
        return path;
    }
    return { states: path.states.slice(0, index + 1), loop: null };
}

/**
 * The path still possible after the model was edited: the longest part of it whose steps all
 * still exist. When something was cut, it goes on through the steps that have no choice. A path
 * that no longer starts in an initial state (or no path yet) is replaced by one from the first
 * initial state.
 *
 * @param graph - The model.
 * @param path - The path the user followed, or `null`.
 * @returns The path, `path` itself if nothing changed, or `null` if the model has no initial state.
 */
export function repairPath(graph: Graph, path: ModelPath | null): ModelPath | null {
    if (graph.initial.length === 0) {
        return null;
    }
    if (path === null || !graph.initial.includes(path.states[0])) {
        return startPath(graph, graph.initial[0]);
    }
    for (let i = 1; i < path.states.length; i++) {
        if (!hasEdge(graph, path.states[i - 1], path.states[i])) {
            return followForced(graph, { states: path.states.slice(0, i), loop: null });
        }
    }
    const last = path.states[path.states.length - 1];
    if (path.loop !== null && !hasEdge(graph, last, path.states[path.loop])) {
        return followForced(graph, { states: path.states, loop: null });
    }
    return path;
}

/** Follows the path while its last state has exactly one successor and the lasso is not closed. */
function followForced(graph: Graph, path: ModelPath): ModelPath {
    let current = path;
    while (current.loop === null) {
        const next = successors(graph, current.states[current.states.length - 1]);
        if (next.length !== 1) {
            break;
        }
        current = step(current, next[0]);
    }
    return current;
}

/** One step to `next`; a state already on the path closes the lasso there. */
function step(path: ModelPath, next: Node["id"]): ModelPath {
    const seen = path.states.indexOf(next);
    return seen === -1
        ? { states: [...path.states, next], loop: null }
        : { states: path.states, loop: seen };
}

function hasEdge(graph: Graph, from: Node["id"], to: Node["id"]): boolean {
    return graph.edges.some((e) => e.from === from && e.to === to);
}
