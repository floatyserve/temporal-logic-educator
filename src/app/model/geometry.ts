import type { Position } from "./editor.ts";

/** The radius of a state's circle, in canvas units. */
export const NODE_RADIUS = 24;

/** The length of the arrow pointing into an initial state. */
const INITIAL_ARROW_LENGTH = 28;

/** How far a self-loop reaches above its state. */
const LOOP_HEIGHT = 46;
const LOOP_HALF_WIDTH = 26;

/*
 * SVG path data for the shapes of the graph. Every arrow path ends exactly on the target's
 * circle; the arrowhead is an SVG marker whose tip is at the path's end.
 */

/**
 * A transition between two different states: a straight arrow.
 *
 * @param from - The source state's centre.
 * @param to - The target state's centre.
 * @param shared - Whether the opposite transition exists too. The two then share one straight
 *                 line with an arrowhead at each end: each is drawn from the middle of the line to
 *                 its own target, so each half can still be pointed at, selected and highlighted
 *                 on its own.
 * @returns SVG path data ending on the target's circle, starting on the source's circle (or in the
 *          middle between the states when `shared`).
 */
export function transitionPath(from: Position, to: Position, shared: boolean): string {
    const direction = unit(from, to);
    const start = shared
        ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
        : along(from, direction, NODE_RADIUS);
    const end = along(to, direction, -NODE_RADIUS);
    return `M ${point(start)} L ${point(end)}`;
}

/**
 * A transition from a state to itself: a loop on one side of the state.
 *
 * @param at - The state's centre.
 * @param direction - Where the loop points, in degrees (0 = right, -90 = up, the default); see
 *                    `loopDirection`.
 * @returns SVG path data leaving and re-entering the circle on that side.
 */
export function selfLoopPath(at: Position, direction = -90): string {
    const radians = (direction * Math.PI) / 180;
    const out = { x: Math.cos(radians), y: Math.sin(radians) };
    // Sideways, to the left when looking along `out` (for an upward loop: towards smaller x).
    const side = { x: out.y, y: -out.x };
    const leave = angle(at, direction - 30);
    const enter = angle(at, direction + 30);
    const tip = along(at, out, NODE_RADIUS + LOOP_HEIGHT);
    const c1 = along(tip, side, LOOP_HALF_WIDTH * 1.6);
    const c2 = along(tip, side, -LOOP_HALF_WIDTH * 1.6);
    return `M ${point(leave)} C ${point(c1)} ${point(c2)} ${point(enter)}`;
}

/**
 * The sides a self-loop may take, in order of preference. Not downwards: the state's true
 * variables are written below it.
 */
const LOOP_DIRECTIONS = [-90, -45, -135, 0, 180];
/** A side is free when nothing leaves the state within this angle of it. */
const LOOP_CLEARANCE = 60;

/**
 * The side of a state where its self-loop crosses nothing: up if that is free, otherwise the
 * free side furthest from every transition (and from the initial-state arrow).
 *
 * @param at - The state's centre.
 * @param neighbours - The centres of the other states it has transitions to or from.
 * @param initial - Whether the state has the initial-state arrow, which comes from the left.
 * @returns The direction for `selfLoopPath`, in degrees.
 */
export function loopDirection(
    at: Position,
    neighbours: Iterable<Position>,
    initial: boolean,
): number {
    const taken: number[] = [];
    for (const other of neighbours) {
        if (other.x !== at.x || other.y !== at.y) {
            taken.push((Math.atan2(other.y - at.y, other.x - at.x) * 180) / Math.PI);
        }
    }
    if (initial) {
        taken.push(180);
    }
    const clearance = (direction: number) =>
        Math.min(180, ...taken.map((t) => angleBetween(direction, t)));
    let best = LOOP_DIRECTIONS[0];
    for (const direction of LOOP_DIRECTIONS) {
        if (clearance(direction) >= LOOP_CLEARANCE) {
            return direction;
        }
        if (clearance(direction) > clearance(best)) {
            best = direction;
        }
    }
    return best;
}

/** The angle between two directions in degrees, from 0 to 180. */
function angleBetween(a: number, b: number): number {
    const difference = Math.abs(a - b) % 360;
    return difference > 180 ? 360 - difference : difference;
}

/**
 * The short arrow from nowhere into an initial state, from its left.
 *
 * @param at - The state's centre.
 * @returns SVG path data ending on the circle.
 */
export function initialArrowPath(at: Position): string {
    const end = { x: at.x - NODE_RADIUS, y: at.y };
    const start = { x: end.x - INITIAL_ARROW_LENGTH, y: at.y };
    return `M ${point(start)} L ${point(end)}`;
}

/**
 * The arrow shown while the user drags a new transition: from the source's circle to the pointer.
 *
 * @param from - The source state's centre.
 * @param pointer - The pointer, in canvas coordinates.
 * @returns SVG path data, empty while the pointer is still inside the source's circle.
 */
export function pendingTransitionPath(from: Position, pointer: Position): string {
    if (Math.hypot(pointer.x - from.x, pointer.y - from.y) <= NODE_RADIUS) {
        return "";
    }
    const start = along(from, unit(from, pointer), NODE_RADIUS);
    return `M ${point(start)} L ${point(pointer)}`;
}

/**
 * The state under a point. States drawn later are on top, so they win when circles overlap.
 *
 * @param ids - The states in drawing order.
 * @param layout - Where each state is drawn.
 * @param at - A point in canvas coordinates.
 * @returns The topmost state whose circle contains `at`, or `null`.
 */
export function stateAt(
    ids: readonly number[],
    layout: ReadonlyMap<number, Position>,
    at: Position,
): number | null {
    for (let i = ids.length - 1; i >= 0; i--) {
        const centre = layout.get(ids[i]);
        if (centre !== undefined && Math.hypot(at.x - centre.x, at.y - centre.y) <= NODE_RADIUS) {
            return ids[i];
        }
    }
    return null;
}

/**
 * The smallest rectangle around every state, including its loop, initial arrow and the
 * variables written under it.
 *
 * @param positions - The states' centres.
 * @returns The bounds, or `null` when there are no states.
 */
export function graphBounds(
    positions: Iterable<Position>,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
    let bounds: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
    for (const { x, y } of positions) {
        const minX = x - NODE_RADIUS - INITIAL_ARROW_LENGTH;
        const maxX = x + NODE_RADIUS + LOOP_HALF_WIDTH;
        const minY = y - NODE_RADIUS - LOOP_HEIGHT;
        const maxY = y + NODE_RADIUS + 24;
        bounds =
            bounds === null
                ? { minX, minY, maxX, maxY }
                : {
                      minX: Math.min(bounds.minX, minX),
                      minY: Math.min(bounds.minY, minY),
                      maxX: Math.max(bounds.maxX, maxX),
                      maxY: Math.max(bounds.maxY, maxY),
                  };
    }
    return bounds;
}

/** The unit vector from `a` towards `b`; to the right when they coincide. */
function unit(a: Position, b: Position): Position {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    return length === 0 ? { x: 1, y: 0 } : { x: dx / length, y: dy / length };
}

function along(p: Position, direction: Position, distance: number): Position {
    return { x: p.x + direction.x * distance, y: p.y + direction.y * distance };
}

/** The point on a state's circle at an angle in degrees (0 = right, -90 = top). */
function angle(at: Position, degrees: number): Position {
    const radians = (degrees * Math.PI) / 180;
    return { x: at.x + NODE_RADIUS * Math.cos(radians), y: at.y + NODE_RADIUS * Math.sin(radians) };
}

function point({ x, y }: Position): string {
    return `${round(x)} ${round(y)}`;
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}
