import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import type { Diagnostic } from "@codemirror/lint";
import { EditorView, keymap, lineNumbers } from "@codemirror/view";
import { useMemo } from "react";
import { modelTextSyntax } from "../../editor/modelTextLanguage.ts";
import { editorTheme, modelEditorTheme } from "../../editor/theme.ts";
import { useCodeMirror } from "../../hooks/useCodeMirror.ts";

/** A line to underline, with its message already translated. */
export interface LineProblem {
    /** 1-based line number. */
    line: number;
    message: string;
}

interface ModelTextEditorProps {
    value: string;
    onChange: (value: string) => void;
    problems: readonly LineProblem[];
    ariaLabel: string;
}

/** Underlines the text of each problem's line, ignoring lines the document no longer has. */
function toDiagnostics(doc: string, problems: readonly LineProblem[]): Diagnostic[] {
    const lines = doc.split("\n");
    let offset = 0;
    const starts = lines.map((line) => {
        const start = offset;
        offset += line.length + 1;
        return start;
    });
    return problems.flatMap(({ line, message }) => {
        const text = lines[line - 1];
        if (text === undefined) {
            return [];
        }
        const indent = text.length - text.trimStart().length;
        const from = starts[line - 1]! + indent;
        return [{ from, to: from + text.trim().length, severity: "error", message }];
    });
}

/**
 * A multi-line CodeMirror 6 editor for the model's text form (the format of
 * src/graph/text.ts), with line numbers, since model errors refer to lines.
 */
export function ModelTextEditor({ value, onChange, problems, ariaLabel }: ModelTextEditorProps) {
    // Problems come from parsing `value`, so both describe the same text.
    const diagnostics = useMemo(() => toDiagnostics(value, problems), [value, problems]);

    const { hostRef } = useCodeMirror({
        value,
        onChange,
        diagnostics,
        extensions: () => [
            lineNumbers(),
            history(),
            keymap.of([...historyKeymap, ...defaultKeymap]),
            modelTextSyntax(),
            editorTheme,
            modelEditorTheme,
            EditorView.contentAttributes.of({
                "aria-label": ariaLabel,
                spellcheck: "false",
                autocapitalize: "off",
            }),
        ],
    });

    return <div ref={hostRef} className="h-full min-h-0 font-mono" />;
}
