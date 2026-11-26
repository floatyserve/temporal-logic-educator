import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { type Diagnostic, setDiagnostics } from "@codemirror/lint";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap, placeholder as placeholderText } from "@codemirror/view";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { FormulaProblem } from "../../app/formula/analysis.ts";
import { backslashCommands } from "../../editor/backslashCommands.ts";
import { formulaSyntax } from "../../editor/formulaLanguage.ts";
import { singleLine } from "../../editor/singleLine.ts";
import { editorTheme } from "../../editor/theme.ts";

interface FormulaEditorProps {
    value: string;
    onChange: (value: string) => void;
    onSubmit: () => void;
    /** The problem to underline, or `null` when the formula is fine. */
    problem: FormulaProblem | null;
    placeholder: string;
    ariaLabel: string;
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
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);

    // The editor is created once; these refs let its extensions always call the latest props.
    const latest = useRef({ value, onChange, onSubmit, placeholder, ariaLabel });
    useLayoutEffect(() => {
        latest.current = { value, onChange, onSubmit, placeholder, ariaLabel };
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
                    backslashCommands(),
                    editorTheme,
                    placeholderText(initial.placeholder),
                    EditorView.contentAttributes.of({
                        "aria-label": initial.ariaLabel,
                        spellcheck: "false",
                        autocapitalize: "off",
                    }),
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
    }, []);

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
            problem === null
                ? []
                : [
                      {
                          from: problem.from,
                          to: problem.to,
                          severity: "error",
                          message: problem.message,
                      },
                  ];
        view.dispatch(setDiagnostics(view.state, diagnostics));
    }, [problem]);

    return <div ref={hostRef} className="min-w-0 flex-1 font-mono" />;
}
