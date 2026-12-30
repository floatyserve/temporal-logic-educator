import { select, zoom, type ZoomBehavior, zoomIdentity, type ZoomTransform } from "d3";
import { Maximize, Pin } from "lucide-react";
import {
    type MouseEvent as ReactMouseEvent,
    type PointerEvent,
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
} from "react";
import { useTranslation } from "react-i18next";
import type { ModelAction, ModelState, Position } from "../../app/model/editor.ts";
import {
    graphBounds,
    initialArrowPath,
    loopDirection,
    NODE_RADIUS,
    pendingTransitionPath,
    selfLoopPath,
    stateAt,
    transitionPath,
} from "../../app/model/geometry.ts";
import type { Edge, Node } from "../../types";
import type { Tool } from "./tools.ts";

/** The selected state or transition. */
export type Selection = { kind: "node"; id: Node["id"] } | { kind: "edge"; id: Edge["id"] } | null;

/** What the pointer is doing between press and release. */
type Gesture =
    | { kind: "move"; id: Node["id"]; offset: Position }
    | { kind: "connect"; from: Node["id"]; pointer: Position };

interface GraphCanvasProps {
    model: ModelState;
    /** Where to draw each state: the model's positions, or the Auto layout's animated ones. */
    layout: ReadonlyMap<Node["id"], Position>;
    /**
     * The pinned states while Auto layout is on, `null` while it is off. With Auto layout on,
     * a state the user drags is pinned, and a double-click releases it.
     */
    pinned: ReadonlySet<Node["id"]> | null;
    /** The states where the checked formula holds, or `null` while there is no current result. */
    satisfying: ReadonlySet<Node["id"]> | null;
    tool: Tool;
    selection: Selection;
    onSelect: (selection: Selection) => void;
    onEdit: (action: ModelAction) => void;
}

/** How far the view may zoom out and in. */
const SCALE_EXTENT: [number, number] = [0.2, 4];
/** Fitting never enlarges a small graph beyond this, so a single state does not fill the view. */
const MAX_FIT_SCALE = 1.5;
const FIT_MARGIN = 24;

/** Marks the elements that handle their own pointer input, so `d3-zoom` does not pan on them. */
const NODE_ATTRIBUTE = "data-node-id";
/** The size of the pin drawn inside a pinned state. */
const PIN_SIZE = 9;
const EDGE_ATTRIBUTE = "data-edge-id";

const CURSOR: Record<Tool, string> = {
    select: "cursor-grab active:cursor-grabbing",
    state: "cursor-crosshair",
    transition: "cursor-crosshair",
    delete: "cursor-default",
};

/**
 * The model drawn as a graph, and the place where it is edited. React renders every element;
 * D3 only handles pan and zoom (`d3-zoom` reports a transform that React applies to one group).
 * Pointer input on states and transitions is handled here with pointer events, depending on the
 * tool; dragging the empty background always pans.
 */
export function GraphCanvas({
    model,
    layout,
    pinned,
    satisfying,
    tool,
    selection,
    onSelect,
    onEdit,
}: GraphCanvasProps) {
    const { t } = useTranslation();
    const { graph } = model;
    const svgRef = useRef<SVGSVGElement>(null);
    const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
    const [gesture, setGesture] = useState<Gesture | null>(null);
    // A press on a state or transition captures the pointer on the canvas, so the click that
    // follows lands on the background; it must not count as a background click.
    const pressedOnElement = useRef(false);
    // An id for the arrowhead marker that is unique on the page and valid inside url(#…).
    const markerId = `arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

    useEffect(() => {
        const svg = select(svgRef.current!);
        const behavior = zoom<SVGSVGElement, unknown>()
            .scaleExtent(SCALE_EXTENT)
            // Wheel zooms anywhere; a press pans only on the background, not on states or arrows.
            .filter((event: Event) => {
                if (event.type === "wheel") {
                    return true;
                }
                const target = event.target as Element;
                const onElement = target.closest(`[${NODE_ATTRIBUTE}],[${EDGE_ATTRIBUTE}]`);
                return onElement === null && !(event as MouseEvent).button;
            })
            .on("zoom", (event: { transform: ZoomTransform }) => setTransform(event.transform));
        zoomRef.current = behavior;
        // No zoom on double-click: an accidental one (e.g. while placing states) should not move
        // the view. Zooming stays on the wheel and the Fit button.
        svg.call(behavior).on("dblclick.zoom", null);
        return () => {
            svg.on(".zoom", null);
        };
    }, []);

    /** Zooms and pans so the whole graph is centred in the view. */
    const fit = useCallback(() => {
        const svgElement = svgRef.current;
        const behavior = zoomRef.current;
        if (svgElement === null || behavior === null) {
            return;
        }
        const { width, height } = svgElement.getBoundingClientRect();
        const bounds = graphBounds(layout.values());
        let target = zoomIdentity.translate(width / 2, height / 2);
        if (bounds !== null) {
            const scale = Math.min(
                MAX_FIT_SCALE,
                (width - 2 * FIT_MARGIN) / (bounds.maxX - bounds.minX),
                (height - 2 * FIT_MARGIN) / (bounds.maxY - bounds.minY),
            );
            const centreX = (bounds.minX + bounds.maxX) / 2;
            const centreY = (bounds.minY + bounds.maxY) / 2;
            target = zoomIdentity
                .translate(width / 2 - centreX * scale, height / 2 - centreY * scale)
                .scale(scale);
        }
        select(svgElement).call(behavior.transform, target);
    }, [layout]);

    // Fit once when the canvas appears, i.e. each time the user switches to the graph view.
    const fitted = useRef(false);
    useEffect(() => {
        if (!fitted.current) {
            fitted.current = true;
            fit();
        }
    }, [fit]);

    /** The pointer's position in canvas coordinates, i.e. before pan and zoom. */
    const pointAt = (event: { clientX: number; clientY: number }): Position => {
        const rect = svgRef.current!.getBoundingClientRect();
        const [x, y] = transform.invert([event.clientX - rect.left, event.clientY - rect.top]);
        return { x, y };
    };

    const onNodePointerDown = (event: PointerEvent, id: Node["id"]) => {
        if (event.button !== 0) {
            return;
        }
        finishEditing();
        pressedOnElement.current = true;
        const pointer = pointAt(event);
        switch (tool) {
            case "select":
            case "state": {
                onSelect({ kind: "node", id });
                const centre = layout.get(id)!;
                setGesture({
                    kind: "move",
                    id,
                    offset: { x: pointer.x - centre.x, y: pointer.y - centre.y },
                });
                break;
            }
            case "transition":
                setGesture({ kind: "connect", from: id, pointer });
                break;
            case "delete":
                onEdit({ kind: "deleteNode", id });
                return;
        }
        // Keep receiving the moves and the release even when the pointer leaves the state.
        svgRef.current!.setPointerCapture(event.pointerId);
    };

    const onEdgePointerDown = (event: PointerEvent, id: Edge["id"]) => {
        if (event.button !== 0) {
            return;
        }
        finishEditing();
        pressedOnElement.current = true;
        if (tool === "delete") {
            onEdit({ kind: "deleteEdge", id });
        } else if (tool === "select") {
            onSelect({ kind: "edge", id });
        }
    };

    const onPointerMove = (event: PointerEvent) => {
        if (gesture === null) {
            return;
        }
        const pointer = pointAt(event);
        if (gesture.kind === "move") {
            onEdit({
                kind: "moveNode",
                id: gesture.id,
                position: { x: pointer.x - gesture.offset.x, y: pointer.y - gesture.offset.y },
                // With Auto layout on, the layout must not pull it away from where it is put.
                pin: pinned !== null,
            });
        } else {
            setGesture({ ...gesture, pointer });
        }
    };

    const onPointerUp = (event: PointerEvent) => {
        if (gesture?.kind === "connect") {
            // Released on a state: a transition to it; on the source itself: a self-loop.
            const target = stateAt(
                graph.nodes.map((n) => n.id),
                layout,
                pointAt(event),
            );
            if (target !== null) {
                onEdit({ kind: "addEdge", from: gesture.from, to: target });
            }
        }
        setGesture(null);
    };

    /** A press on the background; element handlers run first and set the flag again. */
    const onPointerDown = (event: PointerEvent) => {
        const target = event.target as Element;
        if (target.closest(`[${NODE_ATTRIBUTE}],[${EDGE_ATTRIBUTE}]`) === null) {
            pressedOnElement.current = false;
        }
    };

    /**
     * A double-click on a pinned state releases it to the Auto layout. Handled on the canvas:
     * the press captured the pointer there, so the browser sends the double-click to the canvas,
     * not to the state.
     */
    const onDoubleClick = (event: ReactMouseEvent) => {
        if (pinned === null || tool !== "select") {
            return;
        }
        const id = stateAt(
            graph.nodes.map((n) => n.id),
            layout,
            pointAt(event),
        );
        if (id !== null && pinned.has(id)) {
            onEdit({ kind: "pinNode", id, pinned: false });
        }
    };

    /** A click on the empty background (a pan that moved is not a click; d3-zoom swallows it). */
    const onBackgroundClick = (event: ReactMouseEvent) => {
        if (pressedOnElement.current) {
            pressedOnElement.current = false;
            return;
        }
        if (tool === "state") {
            onSelect({ kind: "node", id: model.nextNodeId });
            onEdit({ kind: "addNode", position: pointAt(event) });
        } else {
            onSelect(null);
        }
    };

    // Transitions whose opposite exists too share one line (see transitionPath).
    const pairs = new Set(graph.edges.map((e) => `${e.from}->${e.to}`));
    const hasOutgoing = new Set(graph.edges.map((e) => e.from));
    // The states each state has transitions with, so its self-loop can take a free side.
    const neighbours = new Map<Node["id"], Position[]>();
    for (const { from, to } of graph.edges) {
        const [a, b] = [layout.get(from), layout.get(to)];
        if (from !== to && a !== undefined && b !== undefined) {
            neighbours.set(from, [...(neighbours.get(from) ?? []), b]);
            neighbours.set(to, [...(neighbours.get(to) ?? []), a]);
        }
    }
    const connectFrom = gesture?.kind === "connect" ? layout.get(gesture.from) : undefined;

    return (
        <div className="relative size-full">
            <svg
                ref={svgRef}
                role="img"
                aria-label={t("model.canvas.label", {
                    states: graph.nodes.length,
                    transitions: graph.edges.length,
                })}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setGesture(null)}
                onClick={onBackgroundClick}
                onDoubleClick={onDoubleClick}
                className={`size-full touch-none select-none ${CURSOR[tool]}`}
            >
                <defs>
                    {/* The arrowhead takes the colour of its line (`context-stroke`), so a
                        selected or hovered transition is coloured up to its tip. This matters
                        where two opposite transitions share one line: the coloured tip shows
                        which of the two is meant. */}
                    <marker
                        id={markerId}
                        viewBox="0 0 10 10"
                        refX="10"
                        refY="5"
                        markerWidth="7"
                        markerHeight="7"
                        orient="auto-start-reverse"
                    >
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke" />
                    </marker>
                </defs>
                <g transform={transform.toString()}>
                    {graph.edges.map((edge) => {
                        const from = layout.get(edge.from);
                        const to = layout.get(edge.to);
                        if (from === undefined || to === undefined) {
                            return null;
                        }
                        const d =
                            edge.from === edge.to
                                ? selfLoopPath(
                                      from,
                                      loopDirection(
                                          from,
                                          neighbours.get(edge.from) ?? [],
                                          graph.initial.includes(edge.from),
                                      ),
                                  )
                                : transitionPath(from, to, pairs.has(`${edge.to}->${edge.from}`));
                        const selected = selection?.kind === "edge" && selection.id === edge.id;
                        return (
                            <g
                                key={edge.id}
                                {...{ [EDGE_ATTRIBUTE]: edge.id }}
                                onPointerDown={(event) => onEdgePointerDown(event, edge.id)}
                                className={`group ${tool === "delete" || tool === "select" ? "cursor-pointer" : ""}`}
                            >
                                {/* A wide invisible stroke makes the thin arrow easy to hit. */}
                                <path d={d} className="fill-none stroke-transparent stroke-[12]" />
                                <path
                                    d={d}
                                    markerEnd={`url(#${markerId})`}
                                    className={`fill-none ${
                                        selected
                                            ? "stroke-accent stroke-[2.5]"
                                            : "stroke-muted stroke-[1.5]"
                                    } ${tool === "delete" ? "group-hover:stroke-error" : ""}`}
                                />
                            </g>
                        );
                    })}
                    {graph.initial.map((id) => {
                        const at = layout.get(id);
                        return at === undefined ? null : (
                            <path
                                key={`initial-${id}`}
                                d={initialArrowPath(at)}
                                markerEnd={`url(#${markerId})`}
                                className="pointer-events-none fill-none stroke-muted stroke-[1.5]"
                            />
                        );
                    })}
                    {connectFrom !== undefined && gesture?.kind === "connect" && (
                        <path
                            d={pendingTransitionPath(connectFrom, gesture.pointer)}
                            markerEnd={`url(#${markerId})`}
                            className="pointer-events-none fill-none stroke-accent stroke-[1.5] [stroke-dasharray:5_4]"
                        />
                    )}
                    {graph.nodes.map((node) => {
                        const at = layout.get(node.id);
                        if (at === undefined) {
                            return null;
                        }
                        const holds = satisfying?.has(node.id);
                        const isPinned = pinned?.has(node.id) ?? false;
                        const selected = selection?.kind === "node" && selection.id === node.id;
                        const trueVariables = node.propositions
                            .filter((p) => p.value)
                            .map((p) => p.name)
                            .join(", ");
                        const title = [
                            node.label,
                            graph.initial.includes(node.id) ? t("model.canvas.initial") : null,
                            hasOutgoing.has(node.id) ? null : t("model.canvas.noOutgoing"),
                            isPinned ? t("model.canvas.pinned") : null,
                            holds === undefined
                                ? null
                                : holds
                                  ? t("result.stateHolds")
                                  : t("result.stateFails"),
                        ]
                            .filter((part) => part !== null)
                            .join(", ");
                        const fill =
                            holds === undefined
                                ? "fill-surface"
                                : holds
                                  ? "fill-ok/15"
                                  : "fill-error/15";
                        const stroke = selected
                            ? "stroke-accent stroke-[3]"
                            : holds === undefined
                              ? "stroke-fg/70 stroke-2"
                              : holds
                                ? "stroke-ok stroke-2"
                                : "stroke-error stroke-2";
                        return (
                            <g
                                key={node.id}
                                {...{ [NODE_ATTRIBUTE]: node.id }}
                                transform={`translate(${at.x} ${at.y})`}
                                onPointerDown={(event) => onNodePointerDown(event, node.id)}
                                className={`group ${tool === "select" ? "cursor-move" : tool === "delete" ? "cursor-pointer" : ""}`}
                            >
                                <title>{title}</title>
                                {!hasOutgoing.has(node.id) && (
                                    // A state without a successor makes the model invalid; the
                                    // problem list under the canvas says so in words.
                                    <circle
                                        r={NODE_RADIUS + 5}
                                        className="pointer-events-none fill-none stroke-error stroke-[1.5] [stroke-dasharray:4_3]"
                                    />
                                )}
                                <circle
                                    r={NODE_RADIUS}
                                    className={`${fill} ${stroke} ${tool === "delete" ? "group-hover:stroke-error" : ""}`}
                                />
                                <text
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    className="pointer-events-none fill-fg text-xs font-medium"
                                >
                                    {node.label}
                                </text>
                                {isPinned && (
                                    // Inside the circle, above the name: on the edge it would
                                    // collide with loops and arrowheads.
                                    <Pin
                                        x={-PIN_SIZE / 2}
                                        y={-NODE_RADIUS + 4}
                                        width={PIN_SIZE}
                                        height={PIN_SIZE}
                                        aria-hidden="true"
                                        className="pointer-events-none text-muted"
                                    />
                                )}
                                {trueVariables.length > 0 && (
                                    <text
                                        y={NODE_RADIUS + 14}
                                        textAnchor="middle"
                                        // An outline in the canvas colour keeps the text readable
                                        // where a transition passes under it.
                                        className="pointer-events-none fill-muted stroke-surface stroke-[3px] text-[11px] [paint-order:stroke]"
                                    >
                                        {trueVariables}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                </g>
            </svg>
            <button
                type="button"
                onClick={fit}
                title={t("model.canvas.fit")}
                aria-label={t("model.canvas.fit")}
                className="absolute top-2 right-2 rounded-md border border-border bg-surface p-1.5 text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
            >
                <Maximize aria-hidden="true" className="size-4" />
            </button>
        </div>
    );
}

/**
 * Takes the focus away from the field being edited (e.g. a state's name in the side panel),
 * so it saves its draft for the state it belongs to. Called when a press on a state or
 * transition begins, before the selection changes: changing it first would replace the panel's
 * field before it loses the focus, and the draft would be lost.
 */
function finishEditing(): void {
    const active = document.activeElement;
    if (active instanceof HTMLElement) {
        active.blur();
    }
}
