import { type GraphIssue, graphToText, parseGraphText } from "../../graph";
import type { Graph } from "../../types";
import { analyzeGraph, analyzeModel, type ModelAnalysis } from "./analysis.ts";
import { createModelState, editModel, type ModelAction, type ModelState } from "./editor.ts";
import { placeNodes } from "./layout.ts";

/** The views of the model: the editable graph, one path through it (read-only), and the text. */
export type ModelView = "graph" | "path" | "text";

/**
 * Everything the model area holds. Each view has its own source of truth: in the text view it is
 * `text`, in the graph and path views it is `model`. Switching between text and the others
 * converts one into the other.
 */
export interface ModelSession {
    readonly view: ModelView;
    /** The edited model. In the text view it is the model as it was when the user left the graph. */
    readonly model: ModelState;
    /** The text view's content. In the graph view it is the text as it was when the user left it. */
    readonly text: string;
    /**
     * The model the current view shows, validated. Kept in the session, so its graph object
     * changes only when the model does; a check result remembers that object and hides itself
     * once it changes.
     */
    readonly analysis: ModelAnalysis;
}

export type SessionAction =
    | { kind: "setText"; text: string }
    | { kind: "edit"; action: ModelAction }
    | { kind: "showText" }
    | { kind: "showGraph" }
    | { kind: "showPath" };

/**
 * A new session.
 *
 * @param text - The initial model text, e.g. an example.
 * @param view - The view to open; the graph view shows `text`'s model, if it can.
 * @returns The session.
 */
export function createSession(text: string, view: ModelView = "text"): ModelSession {
    const session: ModelSession = {
        view: "text",
        model: createModelState(),
        text,
        analysis: analyzeModel(text),
    };
    if (view === "text") {
        return session;
    }
    return updateSession(session, { kind: view === "graph" ? "showGraph" : "showPath" });
}

/**
 * Applies one action. Returns `session` itself when nothing changes, so React skips the re-render.
 *
 * - `setText` edits the text view; it is parsed and validated at once.
 * - `edit` edits the graph view's model; it is ignored in the text view, whose text is the truth,
 *   and in the path view, which only shows the model.
 * - `showText` writes the model as text (`graphToText`), or keeps the previous text if it still
 *   describes the same model.
 * - `showGraph` and `showPath` coming from the text view replace the model with the text's graph,
 *   keeping positions for ids that still exist and placing the new states (`placeNodes`). They are
 *   refused while the graph view could not show the text (see `graphViewGraph`). Between the graph
 *   and the path view only the view changes: both show the same model.
 *
 * @param session - The current session.
 * @param action - What the user did.
 * @returns The new session.
 */
export function updateSession(session: ModelSession, action: SessionAction): ModelSession {
    switch (action.kind) {
        case "setText":
            if (session.view !== "text" || action.text === session.text) {
                return session;
            }
            return { ...session, text: action.text, analysis: analyzeModel(action.text) };
        case "edit": {
            if (session.view !== "graph") {
                return session;
            }
            const model = editModel(session.model, action.action);
            if (model === session.model) {
                return session;
            }
            // Moving a state changes only the layout; keep the analysis, and with it the result.
            const analysis =
                model.graph === session.model.graph ? session.analysis : analyzeGraph(model.graph);
            return { ...session, model, analysis };
        }
        case "showText": {
            if (session.view === "text") {
                return session;
            }
            const text = textOf(session);
            // A valid analysis stays: the text describes the same graph, so a result stays valid.
            // Problems are described again, in the text view's words.
            const analysis =
                session.analysis.status === "valid" ? session.analysis : analyzeModel(text);
            return { ...session, view: "text", text, analysis };
        }
        case "showGraph":
        case "showPath": {
            const view = action.kind === "showGraph" ? "graph" : "path";
            if (session.view === view) {
                return session;
            }
            if (session.view !== "text") {
                return { ...session, view };
            }
            const graph = graphViewGraph(session);
            if (graph === null) {
                return session;
            }
            const replaced = editModel(session.model, { kind: "replaceGraph", graph });
            // States new to the graph (e.g. typed in the text view) get a position at once.
            const model = { ...replaced, layout: placeNodes(replaced.graph, replaced.layout) };
            // A valid parsed graph is kept as it is, so the analysis (and a result) stays.
            const analysis =
                session.analysis.status === "valid" && model.graph === session.analysis.graph
                    ? session.analysis
                    : analyzeGraph(model.graph);
            return { ...session, view, model, analysis };
        }
    }
}

/**
 * Problems of an unfinished model. The graph view shows them as warnings and the user fixes them
 * there, so they do not block switching to it.
 */
const UNFINISHED: ReadonlySet<GraphIssue["kind"]> = new Set([
    "no-nodes",
    "no-initial-states",
    "not-total",
]);

/**
 * The graph the graph view would show for the current text, if it can show it: a valid model, or
 * an unfinished one (no states, no initial state, a state without an outgoing transition), so a
 * half-drawn model can go to the text view and back. Syntax errors and problems the editor cannot
 * represent (e.g. two states with the same name, a transition to a missing state) block the switch.
 *
 * @param session - A session in the text view.
 * @returns The graph to show, or `null` while the text must be fixed first.
 */
export function graphViewGraph(session: ModelSession): Graph | null {
    if (session.analysis.status === "valid") {
        return session.analysis.graph;
    }
    const result = parseGraphText(session.text);
    if (result.success) {
        return result.graph;
    }
    const unfinished = result.errors.every((issue) => UNFINISHED.has(issue.kind));
    return unfinished && result.graph !== undefined ? result.graph : null;
}

/**
 * The text for the model when switching to the text view. If the user's previous text still
 * describes the same model (nothing was edited in the graph), it is kept as the user wrote it,
 * with its own spacing and section order; otherwise the model is written out with `graphToText`.
 *
 * @param session - A session in the graph view.
 * @returns The text view's new content.
 */
function textOf(session: ModelSession): string {
    const written = graphToText(session.model.graph);
    const previous = analyzeModel(session.text);
    return previous.status === "valid" && graphToText(previous.graph) === written
        ? session.text
        : written;
}
