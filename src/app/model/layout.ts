import {
    forceCollide,
    forceLink,
    forceManyBody,
    forceSimulation,
    forceX,
    forceY,
    type ForceLink,
    type ForceX,
    type ForceY,
    type Simulation,
    type SimulationLinkDatum,
    type SimulationNodeDatum,
} from "d3";
import type { Graph, Node } from "../../types";
import type { Position } from "./editor.ts";
import { NODE_RADIUS } from "./geometry.ts";

/** A state in the force simulation; d3 keeps its position and velocity in the object. */
export interface LayoutNode extends SimulationNodeDatum {
    id: Node["id"];
}

type LayoutLink = SimulationLinkDatum<LayoutNode>;

/** The force simulation of the Auto layout. */
export type LayoutSimulation = Simulation<LayoutNode, LayoutLink>;

/**
 * The forces, shared by the one-off placement and the live Auto layout, so a model placed once
 * is already close to what the live layout settles into: transitions pull their states together,
 * states push each other apart and never overlap, and a weak pull holds them around a centre.
 */
function applyForces(simulation: LayoutSimulation, links: LayoutLink[], centre: Position): void {
    simulation
        .force(
            "link",
            forceLink<LayoutNode, LayoutLink>(links)
                .id((node) => node.id)
                .distance(NODE_RADIUS * 5),
        )
        .force("charge", forceManyBody().strength(-400))
        .force("collide", forceCollide(NODE_RADIUS * 2.5))
        .force("x", forceX<LayoutNode>(centre.x).strength(0.05))
        .force("y", forceY<LayoutNode>(centre.y).strength(0.05));
}

/** The transitions as springs; a self-loop pulls nothing. */
function linksOf(graph: Graph): LayoutLink[] {
    return graph.edges
        .filter((edge) => edge.from !== edge.to)
        .map((edge) => ({ source: edge.from, target: edge.to }));
}

/** How many steps the one-off layout runs; enough for teaching-sized models to settle. */
const STEPS = 300;

/**
 * Gives a position to every state that has none, e.g. after a model comes from the text view.
 * A short `d3-force` run, computed at once and not animated: transitions pull their states
 * together, states push each other apart and never overlap, and a weak pull keeps the graph
 * around the states that are already placed (or around the origin). Placed states do not move;
 * new states start just outside them.
 * The result is deterministic: the same graph and layout always give the same positions.
 *
 * @param graph - The model.
 * @param layout - The positions so far.
 * @returns `layout` itself when every state is placed, otherwise a new map with every state.
 */
export function placeNodes(
    graph: Graph,
    layout: ReadonlyMap<Node["id"], Position>,
): ReadonlyMap<Node["id"], Position> {
    if (graph.nodes.every((node) => layout.has(node.id))) {
        return layout;
    }

    const placed = graph.nodes.flatMap((node) => layout.get(node.id) ?? []);
    const centre = {
        x: placed.length === 0 ? 0 : placed.reduce((sum, p) => sum + p.x, 0) / placed.length,
        y: placed.length === 0 ? 0 : placed.reduce((sum, p) => sum + p.y, 0) / placed.length,
    };

    // New states start on a ring just outside the placed ones, so they settle at the edge of the
    // existing drawing instead of being squeezed between its states and transitions.
    const reach = Math.max(0, ...placed.map((p) => Math.hypot(p.x - centre.x, p.y - centre.y)));
    const ring = reach + NODE_RADIUS * 4;
    const unplaced = graph.nodes.filter((node) => !layout.has(node.id));
    const start = new Map(
        unplaced.map((node, i) => {
            const angle = (2 * Math.PI * i) / unplaced.length;
            return [
                node.id,
                { x: centre.x + ring * Math.cos(angle), y: centre.y + ring * Math.sin(angle) },
            ];
        }),
    );

    const nodes: LayoutNode[] = graph.nodes.map((node) => {
        const position = layout.get(node.id);
        if (position !== undefined) {
            return { id: node.id, x: position.x, y: position.y, fx: position.x, fy: position.y };
        }
        // With nothing placed yet, d3's own spiral start gives a compact first layout.
        return placed.length === 0 ? { id: node.id } : { id: node.id, ...start.get(node.id)! };
    });
    const simulation: LayoutSimulation = forceSimulation(nodes).stop();
    applyForces(simulation, linksOf(graph), centre);
    simulation.tick(STEPS);

    const result = new Map(layout);
    for (const node of nodes) {
        if (!layout.has(node.id)) {
            result.set(node.id, { x: round(node.x!), y: round(node.y!) });
        }
    }
    return result;
}

/** How fast the live layout cools down: from full heat to rest in about 90 frames (1.5 s). */
const ALPHA_MIN = 0.005;
const ALPHA_DECAY = 1 - Math.pow(ALPHA_MIN, 1 / 90);

/**
 * A live force simulation for the Auto layout, not yet running. `syncSimulation` gives it the
 * model; the caller starts and reheats it (`alpha(…).restart()`) and reads the positions.
 */
export function createLayoutSimulation(): LayoutSimulation {
    const simulation: LayoutSimulation = forceSimulation<LayoutNode>([])
        .alphaMin(ALPHA_MIN)
        .alphaDecay(ALPHA_DECAY)
        .stop();
    applyForces(simulation, [], { x: 0, y: 0 });
    return simulation;
}

/** What `syncSimulation` changed, so the caller knows how much to reheat the layout. */
export interface SyncChange {
    /** States or transitions were added or removed: the layout has to rearrange. */
    structure: boolean;
    /** A pinned state was moved or a state was pinned or released: the others follow. */
    pins: boolean;
}

/**
 * Brings the simulation up to date with the model. States the simulation already has keep
 * their current, animated positions; new states start at their position in `layout`. Pinned
 * states are held at their position in `layout` (where the user put them). The weak pull holds
 * the states around their centre of mass, so the graph does not drift away from where the user
 * is looking.
 *
 * @param simulation - The simulation, changed in place.
 * @param graph - The model.
 * @param layout - The model's positions: used for new and pinned states.
 * @param pinned - The pinned states.
 * @returns What changed.
 */
export function syncSimulation(
    simulation: LayoutSimulation,
    graph: Graph,
    layout: ReadonlyMap<Node["id"], Position>,
    pinned: ReadonlySet<Node["id"]>,
): SyncChange {
    const known = new Map(simulation.nodes().map((node) => [node.id, node]));
    const linkForce = simulation.force("link") as ForceLink<LayoutNode, LayoutLink>;
    const links = linksOf(graph);
    const key = (link: LayoutLink) => `${idOf(link.source)}->${idOf(link.target)}`;
    const oldLinks = new Set(linkForce.links().map(key));

    let structure =
        known.size !== graph.nodes.length ||
        oldLinks.size !== links.length ||
        links.some((link) => !oldLinks.has(key(link)));
    let pins = false;

    const nodes = graph.nodes.map((node) => {
        const position = layout.get(node.id) ?? { x: 0, y: 0 };
        let simNode = known.get(node.id);
        if (simNode === undefined) {
            structure = true;
            simNode = { id: node.id, x: position.x, y: position.y };
        }
        if (pinned.has(node.id)) {
            if (simNode.fx !== position.x || simNode.fy !== position.y) {
                pins = true;
                simNode.fx = position.x;
                simNode.fy = position.y;
            }
        } else if (simNode.fx != null) {
            pins = true;
            simNode.fx = null;
            simNode.fy = null;
        }
        return simNode;
    });

    if (structure || pins) {
        simulation.nodes(nodes);
        linkForce.links(links);
        const count = Math.max(1, nodes.length);
        const centre = {
            x: nodes.reduce((sum, n) => sum + (n.fx ?? n.x ?? 0), 0) / count,
            y: nodes.reduce((sum, n) => sum + (n.fy ?? n.y ?? 0), 0) / count,
        };
        (simulation.force("x") as ForceX<LayoutNode>).x(centre.x);
        (simulation.force("y") as ForceY<LayoutNode>).y(centre.y);
    }
    return { structure, pins };
}

/**
 * The simulation's current positions, rounded like the one-off placement. A pinned state's
 * position is exactly where the user put it, not rounded.
 *
 * @param simulation - The simulation.
 * @returns A new map with the position of every state in the simulation.
 */
export function simulationPositions(simulation: LayoutSimulation): Map<Node["id"], Position> {
    return new Map(
        simulation
            .nodes()
            .map((node) => [
                node.id,
                node.fx != null && node.fy != null
                    ? { x: node.fx, y: node.fy }
                    : { x: round(node.x ?? 0), y: round(node.y ?? 0) },
            ]),
    );
}

function idOf(end: LayoutLink["source"]): Node["id"] {
    return typeof end === "object" ? end.id : (end as Node["id"]);
}

function round(value: number): number {
    return Math.round(value * 10) / 10;
}
