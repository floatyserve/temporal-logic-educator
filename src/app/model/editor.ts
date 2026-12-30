import { isPropositionName } from "../../formula";
import { defaultLabel, isStateLabel } from "../../graph";
import type { Edge, Graph, Node } from "../../types";

/** Where a state is drawn, in canvas coordinates. */
export interface Position {
    x: number;
    y: number;
}

/**
 * The model while the user edits it.
 *
 * Every action keeps these invariants:
 * - node and edge ids are unique and never reused within a model, even after a delete (only
 *   "New model" starts counting again);
 * - every edge joins two existing states, and there is at most one edge per (from, to);
 * - every initial state exists and is listed once;
 * - every state has exactly the `variables`, in that order;
 * - every label is valid and unique, and every variable name can be used in a formula.
 *
 * The graph may still be an invalid model (no states, no initial state, a state without an
 * outgoing transition); `validateGraph` reports that, and Check is unavailable until it is fixed.
 */
export interface ModelState {
    readonly graph: Graph;
    /** The variables of every state. Kept here too, so they survive deleting the last state. */
    readonly variables: readonly string[];
    /**
     * Where each state is drawn. Kept outside `graph`, so moving a state does not change the
     * graph, and a check result computed on it stays valid. A state may have no position yet.
     */
    readonly layout: ReadonlyMap<Node["id"], Position>;
    /**
     * The states the user has put in place while Auto layout is on; the automatic layout does not
     * move them. Like `layout`, only about drawing. Every id is a state of the graph.
     */
    readonly pinned: ReadonlySet<Node["id"]>;
    readonly nextNodeId: number;
    readonly nextEdgeId: number;
}

export type ModelAction =
    | { kind: "addNode"; position: Position }
    /** Moves a state; with `pin`, the automatic layout leaves it there afterwards. */
    | { kind: "moveNode"; id: Node["id"]; position: Position; pin?: boolean }
    /** Pins a state where it is, or releases it to the automatic layout. */
    | { kind: "pinNode"; id: Node["id"]; pinned: boolean }
    /**
     * Sets the positions of many states at once (the automatic layout's result). Ids that are not
     * states are ignored. The graph is unchanged, so a check result stays valid.
     */
    | { kind: "setPositions"; positions: ReadonlyMap<Node["id"], Position> }
    | { kind: "deleteNode"; id: Node["id"] }
    | { kind: "addEdge"; from: Node["id"]; to: Node["id"] }
    | { kind: "deleteEdge"; id: Edge["id"] }
    | { kind: "setInitial"; id: Node["id"]; initial: boolean }
    | { kind: "setLabel"; id: Node["id"]; label: string }
    | { kind: "addVariable"; name: string }
    | { kind: "renameVariable"; from: string; to: string }
    | { kind: "removeVariable"; name: string }
    | { kind: "setValue"; id: Node["id"]; name: string; value: boolean }
    | { kind: "replaceGraph"; graph: Graph }
    /**
     * Starts a new, empty model ("New model"). Ids start from 0 again: nothing can refer to the
     * old model's ids any more, and the new model's text should read `0 | …`, not `7 s0 | …`.
     */
    | { kind: "clear" };

const EMPTY_GRAPH: Graph = { nodes: [], edges: [], initial: [] };

/**
 * A model state holding a graph, with no positions yet.
 *
 * @param graph - A graph that passes `validateGraph`; defaults to an empty one.
 * @returns The state, with id counters after the graph's largest ids.
 */
export function createModelState(graph: Graph = EMPTY_GRAPH): ModelState {
    const empty: ModelState = {
        graph: EMPTY_GRAPH,
        variables: [],
        layout: new Map(),
        pinned: new Set(),
        nextNodeId: 0,
        nextEdgeId: 0,
    };
    return editModel(empty, { kind: "replaceGraph", graph });
}

/**
 * Applies one edit. An action that would break an invariant (an unknown id, a duplicate
 * transition, an invalid or taken name) changes nothing and returns `state` itself, so React
 * skips the re-render. The UI is expected to prevent such actions and explain why.
 *
 * @param state - The current model.
 * @param action - The edit.
 * @returns The edited model, or `state` if the action changes nothing.
 */
export function editModel(state: ModelState, action: ModelAction): ModelState {
    const { graph } = state;
    switch (action.kind) {
        case "addNode": {
            const id = state.nextNodeId;
            const node: Node = {
                id,
                label: lowestUnusedLabel(graph.nodes),
                propositions: state.variables.map((name) => ({ name, value: false })),
            };
            return {
                ...state,
                graph: { ...graph, nodes: [...graph.nodes, node] },
                layout: new Map(state.layout).set(id, action.position),
                nextNodeId: id + 1,
            };
        }
        case "moveNode": {
            const { id, position, pin = false } = action;
            if (!hasNode(graph, id)) {
                return state;
            }
            return {
                ...state,
                layout: new Map(state.layout).set(id, position),
                pinned: pin && !state.pinned.has(id) ? new Set(state.pinned).add(id) : state.pinned,
            };
        }
        case "pinNode": {
            const { id } = action;
            if (!hasNode(graph, id) || state.pinned.has(id) === action.pinned) {
                return state;
            }
            const pinned = new Set(state.pinned);
            if (action.pinned) {
                pinned.add(id);
            } else {
                pinned.delete(id);
            }
            return { ...state, pinned };
        }
        case "setPositions": {
            let layout: Map<Node["id"], Position> | null = null;
            for (const [id, position] of action.positions) {
                const current = state.layout.get(id);
                const same =
                    current !== undefined && current.x === position.x && current.y === position.y;
                if (hasNode(graph, id) && !same) {
                    layout ??= new Map(state.layout);
                    layout.set(id, position);
                }
            }
            return layout === null ? state : { ...state, layout };
        }
        case "deleteNode": {
            if (!hasNode(graph, action.id)) {
                return state;
            }
            const layout = new Map(state.layout);
            layout.delete(action.id);
            const pinned = new Set(state.pinned);
            pinned.delete(action.id);
            return {
                ...state,
                graph: {
                    nodes: graph.nodes.filter((n) => n.id !== action.id),
                    edges: graph.edges.filter((e) => e.from !== action.id && e.to !== action.id),
                    initial: graph.initial.filter((id) => id !== action.id),
                },
                layout,
                pinned,
            };
        }
        case "addEdge": {
            const { from, to } = action;
            const duplicate = graph.edges.some((e) => e.from === from && e.to === to);
            if (!hasNode(graph, from) || !hasNode(graph, to) || duplicate) {
                return state;
            }
            const edge: Edge = { id: state.nextEdgeId, from, to };
            return {
                ...state,
                graph: { ...graph, edges: [...graph.edges, edge] },
                nextEdgeId: edge.id + 1,
            };
        }
        case "deleteEdge": {
            if (!graph.edges.some((e) => e.id === action.id)) {
                return state;
            }
            return {
                ...state,
                graph: { ...graph, edges: graph.edges.filter((e) => e.id !== action.id) },
            };
        }
        case "setInitial": {
            const isInitial = graph.initial.includes(action.id);
            if (!hasNode(graph, action.id) || isInitial === action.initial) {
                return state;
            }
            const initial = action.initial
                ? [...graph.initial, action.id]
                : graph.initial.filter((id) => id !== action.id);
            return { ...state, graph: { ...graph, initial } };
        }
        case "setLabel": {
            const { id, label } = action;
            if (!hasNode(graph, id) || labelProblem(state, id, label) !== null) {
                return state;
            }
            return updateNodes(state, (node) => (node.id === id ? { ...node, label } : node));
        }
        case "addVariable": {
            if (variableNameProblem(state, action.name) !== null) {
                return state;
            }
            const variables = [...state.variables, action.name];
            return updateNodes({ ...state, variables }, (node) => ({
                ...node,
                propositions: [...node.propositions, { name: action.name, value: false }],
            }));
        }
        case "renameVariable": {
            const { from, to } = action;
            if (!state.variables.includes(from) || variableNameProblem(state, to) !== null) {
                return state;
            }
            const variables = state.variables.map((name) => (name === from ? to : name));
            return updateNodes({ ...state, variables }, (node) => ({
                ...node,
                propositions: node.propositions.map((p) =>
                    p.name === from ? { ...p, name: to } : p,
                ),
            }));
        }
        case "removeVariable": {
            if (!state.variables.includes(action.name)) {
                return state;
            }
            const variables = state.variables.filter((name) => name !== action.name);
            return updateNodes({ ...state, variables }, (node) => ({
                ...node,
                propositions: node.propositions.filter((p) => p.name !== action.name),
            }));
        }
        case "setValue": {
            const { id, name, value } = action;
            const node = graph.nodes.find((n) => n.id === id);
            const current = node?.propositions.find((p) => p.name === name);
            if (current === undefined || current.value === value) {
                return state;
            }
            return updateNodes(state, (n) =>
                n.id === id
                    ? {
                          ...n,
                          propositions: n.propositions.map((p) =>
                              p.name === name ? { ...p, value } : p,
                          ),
                      }
                    : n,
            );
        }
        case "replaceGraph":
            return replaceGraph(state, action.graph);
        case "clear": {
            const fresh = createModelState();
            const unchanged =
                graph.nodes.length === 0 &&
                state.variables.length === 0 &&
                state.nextNodeId === fresh.nextNodeId &&
                state.nextEdgeId === fresh.nextEdgeId;
            return unchanged ? state : fresh;
        }
    }
}

/**
 * Replaces the whole graph, e.g. with one parsed from the text view. Positions and pins are kept
 * for the ids that still exist; new states get no position and are not pinned. The id counters only move forward, so an id
 * deleted earlier is not handed out again.
 *
 * The graph is kept as it is when its states already list the variables in the same order
 * (always true for a parsed graph), so a check result computed on it stays valid.
 *
 * @param state - The current model.
 * @param given - A graph whose only `validateGraph` problems, if any, are those of an unfinished
 *                model (no states, no initial state, a state without an outgoing transition).
 * @returns The model holding the graph.
 */
function replaceGraph(state: ModelState, given: Graph): ModelState {
    // The text format allows "initial: 0, 0"; the model lists every initial state once.
    const initial = [...new Set(given.initial)];
    const graph = initial.length === given.initial.length ? given : { ...given, initial };
    const variables = graph.nodes[0]?.propositions.map((p) => p.name) ?? [];
    const ordered = graph.nodes.map((node) =>
        node.propositions.every((p, i) => p.name === variables[i])
            ? node
            : {
                  ...node,
                  propositions: variables.map((name) =>
                      node.propositions.find((p) => p.name === name)!,
                  ),
              },
    );
    const nodes = ordered.every((node, i) => node === graph.nodes[i]) ? graph.nodes : ordered;

    const layout = new Map<Node["id"], Position>();
    for (const node of graph.nodes) {
        const position = state.layout.get(node.id);
        if (position !== undefined) {
            layout.set(node.id, position);
        }
    }

    const ids = new Set(graph.nodes.map((n) => n.id));
    const pinned = new Set([...state.pinned].filter((id) => ids.has(id)));

    return {
        graph: nodes === graph.nodes ? graph : { ...graph, nodes },
        variables,
        layout,
        pinned,
        nextNodeId: Math.max(state.nextNodeId, ...graph.nodes.map((n) => n.id + 1)),
        nextEdgeId: Math.max(state.nextEdgeId, ...graph.edges.map((e) => e.id + 1)),
    };
}

function hasNode(graph: Graph, id: Node["id"]): boolean {
    return graph.nodes.some((n) => n.id === id);
}

/** Why a name cannot be used: not of the right form, or already used by another one. */
export type NameProblem = "invalid" | "taken";

/**
 * Whether a state can be given a label. The reducer refuses a label with a problem; the
 * inspector uses this to explain why while the user types.
 *
 * @param state - The model.
 * @param id - The state to rename.
 * @param label - The new label.
 * @returns `null` if the label can be used, otherwise the problem.
 */
export function labelProblem(state: ModelState, id: Node["id"], label: string): NameProblem | null {
    if (!isStateLabel(label)) {
        return "invalid";
    }
    return state.graph.nodes.some((n) => n.id !== id && n.label === label) ? "taken" : null;
}

/**
 * Whether a new variable can have this name (when adding one, or as the new name of one). The
 * reducer refuses a name with a problem; the variables panel uses this to explain why.
 *
 * @param state - The model.
 * @param name - The name.
 * @returns `null` if the name can be used, otherwise the problem.
 */
export function variableNameProblem(state: ModelState, name: string): NameProblem | null {
    if (!isPropositionName(name)) {
        return "invalid";
    }
    return state.variables.includes(name) ? "taken" : null;
}

/** The first of s0, s1, s2, … that no state uses. Labels are not renumbered after a delete. */
function lowestUnusedLabel(nodes: readonly Node[]): string {
    const used = new Set(nodes.map((n) => n.label));
    for (let n = 0; ; n++) {
        if (!used.has(defaultLabel(n))) {
            return defaultLabel(n);
        }
    }
}

function updateNodes(state: ModelState, update: (node: Node) => Node): ModelState {
    return { ...state, graph: { ...state.graph, nodes: state.graph.nodes.map(update) } };
}
