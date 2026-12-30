import type { TOptions } from "i18next";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModelAction } from "../../app/model/editor.ts";
import { type ModelPath, repairPath } from "../../app/model/path.ts";
import { graphViewGraph, type ModelSession, type SessionAction } from "../../app/model/session.ts";
import { ERROR_MESSAGE_DELAY_MS } from "../../app/timing.ts";
import { useSettledValue } from "../../hooks/useSettledValue.ts";
import type { Node } from "../../types";
import { GraphView } from "./GraphView.tsx";
import { MODEL_BOX } from "./modelBox.ts";
import { ModelStatus } from "./ModelStatus.tsx";
import { ModelTextEditor } from "./ModelTextEditor.tsx";
import { ModeToggle } from "./ModeToggle.tsx";
import { PathView } from "./PathView.tsx";

interface ModelAreaProps {
    session: ModelSession;
    dispatch: (action: SessionAction) => void;
    /** The states where the checked formula holds, or `null` while there is no current result. */
    satisfying: ReadonlySet<Node["id"]> | null;
}

/** The model side of the screen: the model as a graph or as text, with live validation. */
export function ModelArea({ session, dispatch, satisfying }: ModelAreaProps) {
    const { view, text, analysis, model } = session;
    const edit = useCallback(
        (action: ModelAction) => dispatch({ kind: "edit", action }),
        [dispatch],
    );
    // Off at first: states stay where they are placed until the user switches Auto layout on.
    // Here rather than in the graph view, so it survives switching to the text view and back.
    const [autoLayout, setAutoLayout] = useState(false);
    // The path the user follows in the path view, kept here so it survives switching views. It
    // is fitted to the model on every render, so an edit in the graph view cuts it where needed.
    const [chosenPath, setChosenPath] = useState<ModelPath | null>(null);
    const path = useMemo(() => repairPath(model.graph, chosenPath), [model.graph, chosenPath]);
    const { t } = useTranslation();
    const { t: tIssue } = useTranslation(undefined, { keyPrefix: "model.issue" });

    const problems = useMemo(
        () =>
            analysis.status === "valid"
                ? []
                : analysis.problems.map(({ line, message }) => ({
                      line,
                      // Params are plain strings; i18next's key-specific option types can't
                      // be inferred from a key chosen at runtime.
                      message: tIssue(message.key, (message.params ?? {}) as TOptions),
                  })),
        [analysis, tIssue],
    );
    const lineProblems = useMemo(
        () =>
            problems.flatMap(({ line, message }) =>
                line === undefined ? [] : [{ line, message }],
            ),
        [problems],
    );

    // Underlines are live; the list waits until the user pauses typing. Graph edits are not
    // typing, so in the graph view problems are listed at once.
    const textSettled = useSettledValue(text, ERROR_MESSAGE_DELAY_MS) === text;
    const showProblems = view !== "text" || textSettled;

    // Parses the text again only while it is invalid, to see whether the graph view could show it.
    const graphAvailable = useMemo(
        () => session.view !== "text" || graphViewGraph(session) !== null,
        [session],
    );

    return (
        <section aria-labelledby="model-heading" className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
                <h2
                    id="model-heading"
                    className="text-sm font-semibold tracking-wide text-muted uppercase"
                >
                    {t("model.heading")}
                </h2>
                <ModeToggle
                    view={view}
                    graphAvailable={graphAvailable}
                    onShow={(next) =>
                        dispatch({
                            kind:
                                next === "graph"
                                    ? "showGraph"
                                    : next === "path"
                                      ? "showPath"
                                      : "showText",
                        })
                    }
                />
            </div>
            {view === "graph" ? (
                <GraphView
                    model={model}
                    satisfying={satisfying}
                    onEdit={edit}
                    autoLayout={autoLayout}
                    onAutoLayoutChange={setAutoLayout}
                />
            ) : view === "path" ? (
                <PathView
                    graph={model.graph}
                    path={path}
                    satisfying={satisfying}
                    onPathChange={setChosenPath}
                />
            ) : (
                <div className={MODEL_BOX}>
                    <ModelTextEditor
                        value={text}
                        onChange={(next) => dispatch({ kind: "setText", text: next })}
                        problems={lineProblems}
                        ariaLabel={t("model.editorLabel")}
                    />
                </div>
            )}
            <ModelStatus
                graph={analysis.status === "valid" ? analysis.graph : null}
                problems={showProblems ? problems : null}
            />
        </section>
    );
}
