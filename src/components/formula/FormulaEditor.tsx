import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { type Diagnostic, setDiagnostics } from "@codemirror/lint";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder as placeholderText } from "@codemirror/view";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { backslashCommands, type CompletionLabels } from "../../editor/backslashCommands.ts";
import { formulaSyntax } from "../../editor/formulaLanguage.ts";
import { singleLine } from "../../editor/singleLine.ts";
import { editorTheme } from "../../editor/theme.ts";

/** A range to underline, with its message already translated. */
export interface EditorProblem {
    from: number;
    to: number;
    message: string;
}

interface FormulaEditorProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    /** The problem to underline, or `null` when the formula is fine. */
    problem: EditorProblem | null;
    placeholder: string;
    ariaLabel: string;
}

function labelExtensions(placeholder: string, ariaLabel: string): Extension {
    return [
        placeholderText(placeholder),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
    ];
}

/**
 * A single-line CodeMirror 6 editor for formulas. React owns the text; the editor reports
 * every change through `onChange` and picks up outside changes (e.g. from history) via `value`.
 */
export function FormulaEditor({
    value,
    onChange,
    onSubmit,
    problem,
    placeholder,
    ariaLabel,
}: FormulaEditorProps) {
    const { t } = useTranslation();
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    // Holds the extensions that depend on translatable props, so they can be swapped later.
    const [labelsCompartment] = useState(() => new Compartment());

    const sections = t("editor.section", { returnObjects: true });
    const symbolNames = t("editor.symbol", { returnObjects: true });
    const completionLabels: CompletionLabels = {
        section: (group) => sections[group],
        symbolName: (entry) =>
            entry.group === "greek" ? null : symbolNames[entry.name as keyof typeof symbolNames],
    };

    // The editor is created once; these refs let its extensions always use the latest props.
    const latest = useRef({ value, onChange, onSubmit, placeholder, ariaLabel, completionLabels });
    useLayoutEffect(() => {
        latest.current = { value, onChange, onSubmit, placeholder, ariaLabel, completionLabels };
    });

    useEffect(() => {
        const initial = latest.current;
        const view = new EditorView({
            parent: hostRef.current!,
            state: EditorState.create({
                doc: initial.value,
                extensions: [
                    singleLine(() => latest.current.onSubmit()),
                    history(),
                    keymap.of([...historyKeymap, ...defaultKeymap]),
                    formulaSyntax(),
                    backslashCommands(() => latest.current.completionLabels),
                    editorTheme,
                    labelsCompartment.of(labelExtensions(initial.placeholder, initial.ariaLabel)),
                    EditorView.contentAttributes.of({ spellcheck: "false", autocapitalize: "off" }),
                    EditorView.updateListener.of((update) => {
                        if (update.docChanged) {
                            latest.current.onChange(update.state.doc.toString());
                        }
                    }),
                ],
            }),
        });
        viewRef.current = view;

        return () => {
            view.destroy();
            viewRef.current = null;
        };
    }, [labelsCompartment]);

    useEffect(() => {
        viewRef.current?.dispatch({
            effects: labelsCompartment.reconfigure(labelExtensions(placeholder, ariaLabel)),
        });
    }, [labelsCompartment, placeholder, ariaLabel]);

    useEffect(() => {
        const view = viewRef.current;
        if (view !== null && view.state.doc.toString() !== value) {
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
        }
    }, [value]);

    useEffect(() => {
        const view = viewRef.current;
        if (view === null) {
            return;
        }
        const diagnostics: Diagnostic[] =
            problem === null ? [] : [{ ...problem, severity: "error" }];
        view.dispatch(setDiagnostics(view.state, diagnostics));
    }, [problem]);

    return <div ref={hostRef} className="min-w-0 flex-1 font-mono" />;
}
