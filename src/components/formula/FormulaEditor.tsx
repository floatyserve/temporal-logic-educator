import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import type { Diagnostic } from "@codemirror/lint";
import { Compartment, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder as placeholderText } from "@codemirror/view";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { backslashCommands, type CompletionLabels } from "../../editor/backslashCommands.ts";
import { formulaSyntax } from "../../editor/formulaLanguage.ts";
import { singleLine } from "../../editor/singleLine.ts";
import { editorTheme, formulaEditorTheme } from "../../editor/theme.ts";
import { useCodeMirror } from "../../hooks/useCodeMirror.ts";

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
    // Holds the extensions that depend on translatable props, so they can be swapped later.
    const [labelsCompartment] = useState(() => new Compartment());

    const sections = t("editor.section", { returnObjects: true });
    const symbolNames = t("editor.symbol", { returnObjects: true });
    const completionLabels: CompletionLabels = {
        section: (group) => sections[group],
        symbolName: (entry) =>
            entry.group === "greek" ? null : symbolNames[entry.name as keyof typeof symbolNames],
    };

    // The editor's extensions are created once; this ref lets them use the latest props.
    const latest = useRef({ onSubmit, placeholder, ariaLabel, completionLabels });
    useLayoutEffect(() => {
        latest.current = { onSubmit, placeholder, ariaLabel, completionLabels };
    });

    const diagnostics = useMemo<Diagnostic[]>(
        () => (problem === null ? [] : [{ ...problem, severity: "error" }]),
        [problem],
    );

    const { hostRef, viewRef } = useCodeMirror({
        value,
        onChange,
        diagnostics,
        extensions: () => [
            singleLine(() => latest.current.onSubmit()),
            history(),
            keymap.of([...historyKeymap, ...defaultKeymap]),
            formulaSyntax(),
            backslashCommands(() => latest.current.completionLabels),
            editorTheme,
            formulaEditorTheme,
            labelsCompartment.of(
                labelExtensions(latest.current.placeholder, latest.current.ariaLabel),
            ),
            EditorView.contentAttributes.of({ spellcheck: "false", autocapitalize: "off" }),
        ],
    });

    useEffect(() => {
        viewRef.current?.dispatch({
            effects: labelsCompartment.reconfigure(labelExtensions(placeholder, ariaLabel)),
        });
    }, [viewRef, labelsCompartment, placeholder, ariaLabel]);

    return <div ref={hostRef} className="min-w-0 flex-1 font-mono" />;
}
