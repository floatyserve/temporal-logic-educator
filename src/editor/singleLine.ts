import { EditorState, type Extension, Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";

/**
 * Keeps the document on one line: any newline that an edit would introduce (typing, pasting,
 * dropping text) is turned into a space. Replacing one character by one keeps the selection
 * where the edit put it.
 */
const flattenNewlines = EditorState.transactionFilter.of((tr) => {
    if (!tr.docChanged || tr.newDoc.lines === 1) {
        return tr;
    }

    const text = tr.newDoc.toString();
    const changes = [];
    for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
        changes.push({ from: i, to: i + 1, insert: " " });
    }
    return [tr, { changes, sequential: true }];
});

/**
 * A single-line editor where Enter calls `onSubmit` instead of inserting a line break.
 * The autocomplete keymap has the highest precedence, so Enter still picks a completion
 * while the list is open.
 */
export function singleLine(onSubmit: () => void): Extension {
    return [
        flattenNewlines,
        Prec.high(
            keymap.of([
                {
                    key: "Enter",
                    run: () => {
                        onSubmit();
                        return true;
                    },
                },
            ]),
        ),
    ];
}
