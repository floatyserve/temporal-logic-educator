import { type KeyboardEvent, useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
    cutPath,
    followPath,
    type ModelPath,
    startPath,
    successors,
} from "../../app/model/path.ts";
import type { Graph, Node } from "../../types";
import { MODEL_BOX } from "./modelBox.ts";

interface PathViewProps {
    graph: Graph;
    /** The path to show (already fitted to the model), or `null` without an initial state. */
    path: ModelPath | null;
    /** The states where the checked formula holds, or `null` while there is no current result. */
    satisfying: ReadonlySet<Node["id"]> | null;
    onPathChange: (path: ModelPath) => void;
}

/* The row of boxes, in SVG units (= px). */
const BOX_WIDTH = 72;
const BOX_HEIGHT = 40;
const GAP = 48;
/** Room on the left for the arrow into the initial state. */
const LEFT = 48;
/** Room above the boxes for the arc that closes the lasso. */
const TOP = 84;
const INITIAL_ARROW = 32;
/** The open end: a dashed arrow towards the choice of the next state. */
const STUB = 32;

const boxX = (index: number) => LEFT + index * (BOX_WIDTH + GAP);

/**
 * The path view: one run through the model, drawn as a row of states linked left to right,
 * the way a path π = s₀ → s₁ → … is written. The user starts in an initial state, chooses the
 * next state wherever the model branches (steps without a choice are taken automatically), and
 * the path closes into a lasso when it comes back to a state already on it. Clicking a state on
 * the path goes back there to take a different way. Read-only: the model is edited in the graph.
 */
export function PathView({ graph, path, satisfying, onPathChange }: PathViewProps) {
    const { t } = useTranslation();
    const markerId = `path-arrow-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const scrollRef = useRef<HTMLDivElement>(null);

    // Keep the end of the path, where the next choice is, in view.
    useEffect(() => {
        const element = scrollRef.current;
        if (element !== null) {
            element.scrollLeft = element.scrollWidth;
        }
    }, [path]);

    if (graph.nodes.length === 0 || path === null) {
        return (
            <div className={`${MODEL_BOX} flex items-center justify-center p-8`}>
                <p className="max-w-sm text-center text-sm text-muted">
                    {t(graph.nodes.length === 0 ? "model.path.noStates" : "model.path.noInitial")}
                </p>
            </div>
        );
    }

    const label = (id: Node["id"]) => graph.nodes.find((n) => n.id === id)?.label ?? String(id);
    const { states, loop } = path;
    const lastIndex = states.length - 1;
    const last = states[lastIndex];
    const next = loop === null ? successors(graph, last) : [];
    const open = loop === null && next.length > 0;

    const width = boxX(states.length) - GAP + (open ? STUB + 24 : 24);
    const height = TOP + BOX_HEIGHT + 36;
    const middle = TOP + BOX_HEIGHT / 2;

    const choose = (index: number) => {
        const shorter = cutPath(path, index);
        if (shorter !== path) {
            onPathChange(shorter);
        }
    };
    const onBoxKey = (event: KeyboardEvent, index: number) => {
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            choose(index);
        }
    };

    return (
        <div className={`${MODEL_BOX} flex flex-col gap-3 p-4`}>
            {graph.initial.length > 1 && (
                <div
                    role="group"
                    aria-labelledby={`${markerId}-start`}
                    className="flex flex-wrap items-center gap-2 text-sm"
                >
                    <span id={`${markerId}-start`} className="text-muted">
                        {t("model.path.startIn")}
                    </span>
                    {graph.initial.map((id) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={states[0] === id}
                            onClick={() => onPathChange(startPath(graph, id))}
                            className={`${CHOICE} ${states[0] === id ? "border-accent bg-accent/12 text-accent" : ""}`}
                        >
                            {label(id)}
                        </button>
                    ))}
                </div>
            )}
            <p className="font-mono text-sm">
                π = <PathNotation states={states.map(label)} loop={loop} />
            </p>
            <div ref={scrollRef} className="overflow-x-auto">
                <svg
                    role="group"
                    aria-label={t("model.path.label")}
                    width={width}
                    height={height}
                    className="block"
                >
                    <defs>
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
                    <g className="fill-none stroke-muted stroke-[1.5]">
                        <path
                            d={`M ${LEFT - INITIAL_ARROW} ${middle} L ${LEFT} ${middle}`}
                            markerEnd={`url(#${markerId})`}
                        />
                        {states.slice(1).map((_, i) => (
                            <path
                                key={`step-${i}`}
                                d={`M ${boxX(i) + BOX_WIDTH} ${middle} L ${boxX(i + 1)} ${middle}`}
                                markerEnd={`url(#${markerId})`}
                            />
                        ))}
                        {loop !== null && (
                            <path
                                d={lassoPath(lastIndex, loop)}
                                markerEnd={`url(#${markerId})`}
                                className="stroke-accent"
                            />
                        )}
                        {open && (
                            <path
                                d={`M ${boxX(lastIndex) + BOX_WIDTH} ${middle} l ${STUB} 0`}
                                markerEnd={`url(#${markerId})`}
                                className="[stroke-dasharray:4_3]"
                            />
                        )}
                    </g>
                    {states.map((id, index) => {
                        const node = graph.nodes.find((n) => n.id === id)!;
                        const holds = satisfying?.has(id);
                        const clickable = index < lastIndex || loop !== null;
                        const trueVariables = node.propositions
                            .filter((p) => p.value)
                            .map((p) => p.name)
                            .join(", ");
                        const fill =
                            holds === undefined
                                ? "fill-surface"
                                : holds
                                  ? "fill-ok/15"
                                  : "fill-error/15";
                        const stroke =
                            holds === undefined
                                ? "stroke-fg/70"
                                : holds
                                  ? "stroke-ok"
                                  : "stroke-error";
                        const title = [
                            node.label,
                            holds === undefined
                                ? null
                                : holds
                                  ? t("result.stateHolds")
                                  : t("result.stateFails"),
                        ]
                            .filter((part) => part !== null)
                            .join(", ");
                        return (
                            <g
                                key={id}
                                transform={`translate(${boxX(index)} ${TOP})`}
                                {...(clickable
                                    ? {
                                          role: "button",
                                          tabIndex: 0,
                                          "aria-label": t("model.path.goBack", {
                                              state: node.label,
                                          }),
                                          onClick: () => choose(index),
                                          onKeyDown: (event: KeyboardEvent) =>
                                              onBoxKey(event, index),
                                      }
                                    : {})}
                                className={`group outline-none ${clickable ? "cursor-pointer" : ""}`}
                            >
                                <title>
                                    {clickable ? `${title}. ${t("model.path.goBackHint")}` : title}
                                </title>
                                <rect
                                    width={BOX_WIDTH}
                                    height={BOX_HEIGHT}
                                    rx={8}
                                    className={`${fill} ${stroke} stroke-2 ${clickable ? "group-hover:stroke-accent group-focus-visible:stroke-accent" : ""}`}
                                />
                                <text
                                    x={BOX_WIDTH / 2}
                                    y={BOX_HEIGHT / 2}
                                    textAnchor="middle"
                                    dominantBaseline="central"
                                    className="pointer-events-none fill-fg text-xs font-medium"
                                >
                                    {node.label}
                                </text>
                                {trueVariables.length > 0 && (
                                    <text
                                        x={BOX_WIDTH / 2}
                                        y={BOX_HEIGHT + 16}
                                        textAnchor="middle"
                                        className="pointer-events-none fill-muted text-[11px]"
                                    >
                                        {trueVariables}
                                    </text>
                                )}
                            </g>
                        );
                    })}
                </svg>
            </div>
            <div aria-live="polite" className="text-sm">
                {open ? (
                    <div
                        role="group"
                        aria-labelledby={`${markerId}-next`}
                        className="flex flex-wrap items-center gap-2"
                    >
                        <span id={`${markerId}-next`}>
                            {t("model.path.next", { state: label(last) })}
                        </span>
                        {next.map((id) => {
                            const back = states.includes(id);
                            return (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => onPathChange(followPath(graph, path, id))}
                                    title={back ? t("model.path.closesLoop") : undefined}
                                    className={CHOICE}
                                >
                                    {label(id)}
                                    {back && <span className="text-muted"> ↺</span>}
                                </button>
                            );
                        })}
                    </div>
                ) : loop === null ? (
                    <p className="text-error">{t("model.path.deadEnd", { state: label(last) })}</p>
                ) : (
                    <div className="flex flex-col gap-1">
                        <p>
                            {loop === lastIndex
                                ? t("model.path.stays", { state: label(last) })
                                : t("model.path.lasso", {
                                      last: label(last),
                                      target: label(states[loop]),
                                  })}
                        </p>
                        <p className="text-muted">{t("model.path.goBackHint")}</p>
                    </div>
                )}
            </div>
        </div>
    );
}

const CHOICE =
    "rounded border border-border bg-surface px-2 py-0.5 font-mono text-sm hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-accent";

/** The arc from the last box back to the box where the lasso closes (a small loop on itself). */
function lassoPath(from: number, to: number): string {
    const top = TOP;
    if (from === to) {
        // Ends going straight down, so the arrowhead points into the box.
        const centre = boxX(from) + BOX_WIDTH / 2;
        return `M ${centre - 12} ${top} C ${centre - 34} ${top - 40} ${centre + 12} ${top - 46} ${centre + 12} ${top}`;
    }
    const start = boxX(from) + BOX_WIDTH / 2 + 8;
    const end = boxX(to) + BOX_WIDTH / 2 + 8;
    const height = Math.min(TOP - 8, 36 + 12 * (from - to));
    return `M ${start} ${top} C ${start} ${top - height} ${end} ${top - height} ${end} ${top}`;
}

/**
 * The path written out. A lasso shows its repeating part once more and then "…", e.g.
 * `s0 → s1 → s2 → s1 → s2 → …` (a self-loop: `s0 → s1 → s1 → …`), which reads without knowing
 * the ω notation; the arc in the drawing and the sentence below say which part repeats. An open
 * path ends with "?", the next state not chosen yet, so "…" always means "goes on the same way".
 */
function PathNotation({ states, loop }: { states: string[]; loop: number | null }) {
    const written = loop === null ? [...states, "?"] : [...states, ...states.slice(loop), "…"];
    return <>{written.join(" → ")}</>;
}
