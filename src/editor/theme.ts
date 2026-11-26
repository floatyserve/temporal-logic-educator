import { EditorView } from "@codemirror/view";

/**
 * Editor chrome built only from CSS variables (src/theme/tokens.css): switching the app theme
 * recolors every editor without reconfiguring CodeMirror.
 */
export const editorTheme = EditorView.theme({
    "&": {
        color: "var(--fg)",
        backgroundColor: "transparent",
        fontSize: "1.125rem",
    },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "inherit", lineHeight: "1.75rem" },
    ".cm-content": { padding: "0.375rem 0", caretColor: "var(--fg)" },
    ".cm-line": { padding: "0 0.5rem" },
    ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--fg)" },
    ".cm-placeholder": { color: "var(--muted)", fontStyle: "italic" },

    ".cm-tooltip": {
        backgroundColor: "var(--surface)",
        color: "var(--fg)",
        border: "1px solid var(--border)",
        borderRadius: "0.5rem",
        boxShadow: "0 8px 24px rgb(0 0 0 / 0.15)",
        overflow: "hidden",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul": {
        fontFamily: "inherit",
        maxHeight: "16rem",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "0.125rem 0.75rem" },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
        backgroundColor: "var(--accent)",
        color: "var(--accent-fg)",
    },
    ".cm-tooltip.cm-tooltip-autocomplete > ul > completion-section": {
        color: "var(--muted)",
        fontSize: "0.75rem",
        padding: "0.25rem 0.75rem",
        borderBottom: "1px solid var(--border)",
    },
    ".cm-completionDetail": { fontStyle: "normal", marginLeft: "1rem", opacity: "0.8" },
    ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "700" },

    ".cm-diagnostic": { padding: "0.25rem 0.75rem" },
    ".cm-diagnostic-error": { borderLeft: "3px solid var(--error)" },
});
