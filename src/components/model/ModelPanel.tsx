import { Plus, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import {
    labelProblem,
    type ModelAction,
    type ModelState,
    type NameProblem,
    variableNameProblem,
} from "../../app/model/editor.ts";
import type { Selection } from "./GraphCanvas.tsx";
import { NameField } from "./NameField.tsx";

interface ModelPanelProps {
    model: ModelState;
    selection: Selection;
    onEdit: (action: ModelAction) => void;
}

const HEADING = "text-xs font-semibold tracking-wide text-muted uppercase";
const ICON_BUTTON =
    "shrink-0 rounded p-1 text-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

/**
 * The column beside the canvas: the model's variables above the selected state or transition.
 * Beside the canvas, inside the same frame, so the canvas, this panel and the model's status line
 * under the frame are all visible without scrolling. It scrolls on its own when it is long.
 */
export function ModelPanel({ model, selection, onEdit }: ModelPanelProps) {
    const { t } = useTranslation();

    return (
        <aside
            aria-label={t("model.panel.label")}
            className="flex w-56 shrink-0 flex-col gap-5 overflow-y-auto border-l border-border p-3 text-sm"
        >
            <VariablesPanel model={model} onEdit={onEdit} />
            <SelectionInspector model={model} selection={selection} onEdit={onEdit} />
        </aside>
    );
}

/** The variables shared by every state: rename, remove and add. */
function VariablesPanel({ model, onEdit }: Omit<ModelPanelProps, "selection">) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState("");
    const problem = draft === "" ? null : variableNameProblem(model, draft);

    const variableError = (name: string, found: NameProblem | null) =>
        found === null
            ? null
            : found === "invalid"
              ? t("model.panel.nameError.invalidVariable")
              : t("model.panel.nameError.takenVariable", { name });

    const add = (event: FormEvent) => {
        event.preventDefault();
        if (draft !== "" && problem === null) {
            onEdit({ kind: "addVariable", name: draft });
            setDraft("");
        }
    };

    return (
        <section className="flex flex-col gap-2">
            <h3 className={HEADING}>{t("model.panel.variables")}</h3>
            {model.variables.length === 0 ? (
                <p className="text-muted">{t("model.panel.noVariables")}</p>
            ) : (
                <ul className="flex flex-col gap-1">
                    {model.variables.map((name) => (
                        <li key={name} className="flex items-start gap-1">
                            <NameField
                                key={name}
                                value={name}
                                label={t("model.panel.renameVariable", { name })}
                                validate={(next) =>
                                    variableError(next, variableNameProblem(model, next))
                                }
                                onCommit={(to) =>
                                    onEdit({ kind: "renameVariable", from: name, to })
                                }
                                className="flex-1"
                            />
                            <button
                                type="button"
                                title={t("model.panel.removeVariable", { name })}
                                aria-label={t("model.panel.removeVariable", { name })}
                                onClick={() => onEdit({ kind: "removeVariable", name })}
                                className={ICON_BUTTON}
                            >
                                <X aria-hidden="true" className="size-4" />
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <form onSubmit={add} className="flex flex-col gap-0.5">
                <div className="flex items-center gap-1">
                    <input
                        type="text"
                        value={draft}
                        aria-label={t("model.panel.newVariable")}
                        placeholder={t("model.panel.newVariable")}
                        aria-invalid={problem !== null}
                        spellCheck={false}
                        autoComplete="off"
                        onChange={(event) => setDraft(event.target.value)}
                        className="w-full min-w-0 flex-1 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-sm placeholder:font-sans placeholder:text-muted focus:border-accent focus:outline-none aria-invalid:border-error"
                    />
                    <button
                        type="submit"
                        title={t("model.panel.addVariable")}
                        aria-label={t("model.panel.addVariable")}
                        disabled={draft === "" || problem !== null}
                        className={ICON_BUTTON}
                    >
                        <Plus aria-hidden="true" className="size-4" />
                    </button>
                </div>
                {problem !== null && (
                    <p className="text-xs text-error">{variableError(draft, problem)}</p>
                )}
            </form>
        </section>
    );
}

/** The selected state (name, initial, its variables) or transition (and deleting it). */
function SelectionInspector({ model, selection, onEdit }: ModelPanelProps) {
    const { t } = useTranslation();
    const { graph } = model;

    if (selection === null) {
        return <p className="text-muted">{t("model.panel.nothingSelected")}</p>;
    }

    if (selection.kind === "edge") {
        const edge = graph.edges.find((e) => e.id === selection.id);
        if (edge === undefined) {
            return null;
        }
        const name = (id: number) => graph.nodes.find((n) => n.id === id)?.label ?? "";
        return (
            <section className="flex flex-col gap-2">
                <h3 className={HEADING}>{t("model.panel.transition")}</h3>
                <p className="font-mono">
                    {name(edge.from)} → {name(edge.to)}
                </p>
                <DeleteButton
                    label={t("model.panel.deleteTransition")}
                    onClick={() => onEdit({ kind: "deleteEdge", id: edge.id })}
                />
            </section>
        );
    }

    const node = graph.nodes.find((n) => n.id === selection.id);
    if (node === undefined) {
        return null;
    }
    const labelError = (label: string) => {
        const problem = labelProblem(model, node.id, label);
        return problem === null
            ? null
            : problem === "invalid"
              ? t("model.panel.nameError.invalidLabel")
              : t("model.panel.nameError.takenLabel", { name: label });
    };

    return (
        <section className="flex flex-col gap-2">
            <h3 className={HEADING}>{t("model.panel.state")}</h3>
            <label className="flex flex-col gap-0.5">
                <span className="text-xs text-muted">{t("model.panel.stateLabel")}</span>
                <NameField
                    key={`${node.id}:${node.label}`}
                    value={node.label}
                    label={t("model.panel.stateNameField")}
                    validate={labelError}
                    onCommit={(label) => onEdit({ kind: "setLabel", id: node.id, label })}
                />
            </label>
            <Checkbox
                label={t("model.panel.initial")}
                checked={graph.initial.includes(node.id)}
                onChange={(initial) => onEdit({ kind: "setInitial", id: node.id, initial })}
            />
            {node.propositions.length > 0 && (
                <fieldset className="flex flex-col gap-1">
                    <legend className="mb-1 text-xs text-muted">{t("model.panel.trueHere")}</legend>
                    {node.propositions.map(({ name, value }) => (
                        <Checkbox
                            key={name}
                            label={name}
                            mono
                            checked={value}
                            onChange={(next) =>
                                onEdit({ kind: "setValue", id: node.id, name, value: next })
                            }
                        />
                    ))}
                </fieldset>
            )}
            <DeleteButton
                label={t("model.panel.deleteState")}
                onClick={() => onEdit({ kind: "deleteNode", id: node.id })}
            />
        </section>
    );
}

function Checkbox({
    label,
    checked,
    onChange,
    mono = false,
}: {
    label: string;
    checked: boolean;
    onChange: (checked: boolean) => void;
    mono?: boolean;
}) {
    return (
        <label className="flex items-center gap-2">
            <input
                type="checkbox"
                checked={checked}
                onChange={(event) => onChange(event.target.checked)}
                className="size-4 accent-accent"
            />
            <span className={mono ? "font-mono" : ""}>{label}</span>
        </label>
    );
}

function DeleteButton({ label, onClick }: { label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="self-start rounded border border-border px-2 py-0.5 text-xs text-muted hover:border-error hover:text-error focus-visible:outline-2 focus-visible:outline-accent"
        >
            {label}
        </button>
    );
}
