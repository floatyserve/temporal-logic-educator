import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModelAction, ModelState } from "../../app/model/editor.ts";
import type { Node } from "../../types";
import { GraphCanvas, type Selection } from "./GraphCanvas.tsx";
import { GraphToolbar } from "./GraphToolbar.tsx";
import { MODEL_BOX } from "./modelBox.ts";
import { ModelPanel } from "./ModelPanel.tsx";
import { type Tool, TOOLS } from "./tools.ts";
import { useAutoLayout } from "./useAutoLayout.ts";

interface GraphViewProps {
    model: ModelState;
    /** The states where the checked formula holds, or `null` while there is no current result. */
    satisfying: ReadonlySet<Node["id"]> | null;
    onEdit: (action: ModelAction) => void;
    autoLayout: boolean;
    onAutoLayoutChange: (on: boolean) => void;
}

/** How long the note shown after switching Auto layout on stays. */
const NOTE_MS = 6000;

/**
 * The graph editor: the toolbar, the canvas and the keyboard shortcuts. Holds what is only
 * about editing (the tool and the selection); the model itself belongs to the session.
 */
export function GraphView({
    model,
    satisfying,
    onEdit,
    autoLayout,
    onAutoLayoutChange,
}: GraphViewProps) {
    const { t } = useTranslation();
    const { layout, commit } = useAutoLayout(model, autoLayout, onEdit);
    const [note, setNote] = useState(false);
    useEffect(() => {
        if (!note) {
            return;
        }
        const timer = setTimeout(() => setNote(false), NOTE_MS);
        return () => clearTimeout(timer);
    }, [note]);

    const changeAutoLayout = (on: boolean) => {
        if (!on) {
            // Freeze the states where they are drawn now, before the canvas draws the model's
            // own positions again.
            commit();
        }
        setNote(on);
        onAutoLayoutChange(on);
    };
    const [tool, setTool] = useState<Tool>("select");
    const [selected, setSelected] = useState<Selection>(null);
    const { graph } = model;

    // A selection whose state or transition was deleted (e.g. with its source state) is gone.
    const selection =
        selected === null ||
        (selected.kind === "node"
            ? graph.nodes.some((n) => n.id === selected.id)
            : graph.edges.some((e) => e.id === selected.id))
            ? selected
            : null;

    const changeTool = (next: Tool) => {
        setTool(next);
        if (next !== "select") {
            setSelected(null);
        }
    };

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            // Shortcuts never steal keys from the formula, the model text or any other field.
            if (event.ctrlKey || event.metaKey || event.altKey || isEditable(event.target)) {
                return;
            }
            const shortcut = TOOLS.find(({ key }) => key === event.key.toLowerCase());
            if (shortcut !== undefined) {
                event.preventDefault();
                setTool(shortcut.tool);
                if (shortcut.tool !== "select") {
                    setSelected(null);
                }
            } else if (event.key === "Escape") {
                setTool("select");
                setSelected(null);
            } else if (
                (event.key === "Delete" || event.key === "Backspace") &&
                selection !== null
            ) {
                event.preventDefault();
                onEdit(
                    selection.kind === "node"
                        ? { kind: "deleteNode", id: selection.id }
                        : { kind: "deleteEdge", id: selection.id },
                );
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [selection, onEdit]);

    const newModel =
        graph.nodes.length === 0 && model.variables.length === 0
            ? null
            : () => {
                  // There is no undo yet, so throwing a model away needs a confirmation.
                  if (window.confirm(t("model.tools.confirmNewModel"))) {
                      onEdit({ kind: "clear" });
                      setSelected(null);
                  }
              };

    return (
        <div className={`flex ${MODEL_BOX}`}>
            <div className="relative min-w-0 flex-1">
                <GraphCanvas
                    model={model}
                    layout={layout}
                    pinned={autoLayout ? model.pinned : null}
                    satisfying={satisfying}
                    tool={tool}
                    selection={selection}
                    onSelect={setSelected}
                    onEdit={onEdit}
                />
                <GraphToolbar
                    tool={tool}
                    onToolChange={changeTool}
                    autoLayout={autoLayout}
                    onAutoLayoutChange={changeAutoLayout}
                    onNewModel={newModel}
                />
                <p
                    aria-live="polite"
                    className="pointer-events-none absolute inset-x-0 bottom-2 px-4 text-center text-xs text-muted"
                >
                    {note && t("model.tools.autoLayoutOn")}
                </p>
                {graph.nodes.length === 0 && (
                    <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-8 text-center text-sm text-muted">
                        {t("model.tools.emptyHint", { key: "S" })}
                    </p>
                )}
            </div>
            <ModelPanel model={model} selection={selection} onEdit={onEdit} />
        </div>
    );
}

/** Inputs that do not take typed text, so shortcuts still work while one has focus. */
const NON_TEXT_INPUTS = [
    "checkbox",
    "radio",
    "button",
    "submit",
    "reset",
    "range",
    "color",
    "file",
];

/** Whether the key goes into a field the user types in (where letters must stay letters). */
function isEditable(target: EventTarget | null): boolean {
    if (target instanceof HTMLInputElement) {
        return !NON_TEXT_INPUTS.includes(target.type);
    }
    return (
        target instanceof HTMLElement &&
        (target.isContentEditable || ["TEXTAREA", "SELECT"].includes(target.tagName))
    );
}
