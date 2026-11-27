import { type Diagnostic, setDiagnostics } from "@codemirror/lint";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";

interface CodeMirrorOptions {
    /** The text; React owns it, the editor reports every change through `onChange`. */
    value: string;
    onChange: (value: string) => void;
    /** Underlined ranges. Pass a memoized array: a new array re-applies them. */
    diagnostics: readonly Diagnostic[];
    /** Called once, when the editor is created. */
    extensions: () => Extension;
}

/**
 * Creates a CodeMirror editor in the returned host element and keeps it in sync with React:
 * outside changes to `value` replace the text, `diagnostics` are shown as underlines.
 */
export function useCodeMirror(options: CodeMirrorOptions): {
    hostRef: RefObject<HTMLDivElement | null>;
    viewRef: RefObject<EditorView | null>;
} {
    const hostRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);

    // The editor is created once; this ref lets its listener always call the latest onChange.
    const latest = useRef(options);
    useLayoutEffect(() => {
        latest.current = options;
    });

    useEffect(() => {
        const view = new EditorView({
            parent: hostRef.current!,
            state: EditorState.create({
                doc: latest.current.value,
                extensions: [
                    latest.current.extensions(),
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

    const { value, diagnostics } = options;

    useEffect(() => {
        const view = viewRef.current;
        if (view !== null && view.state.doc.toString() !== value) {
            view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
        }
    }, [value]);

    useEffect(() => {
        const view = viewRef.current;
        if (view !== null) {
            view.dispatch(setDiagnostics(view.state, diagnostics));
        }
    }, [diagnostics]);

    return { hostRef, viewRef };
}
