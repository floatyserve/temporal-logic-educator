import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";

// The section headers of src/graph/text.ts.
const SECTION = /^(variables|nodes|links|initial):/;
type Section = "variables" | "nodes" | "links" | "initial";
const BOOLEAN = /^(true|false)\b/;
const NUMBER = /^-?\d+/;
const NAME = /^[^\s,|:>-]+/;

interface TokenizerState {
    section: Section | null;
    /** Whether the current line has passed its `|`; before it, a name on a node line is a label. */
    afterBar: boolean;
}

/**
 * Highlighting-only tokenizer for the model text format. Validity is decided by
 * parseGraphText, so anything unexpected is simply left unstyled.
 */
const modelTextLanguage = StreamLanguage.define<TokenizerState>({
    name: "model-text",
    startState: () => ({ section: null, afterBar: false }),
    copyState: (state) => ({ ...state }),
    token(stream, state) {
        if (stream.sol()) {
            state.afterBar = false;
        }
        if (stream.eatSpace()) {
            return null;
        }
        if (stream.sol()) {
            const header = stream.match(SECTION);
            if (header) {
                state.section = (header as RegExpMatchArray)[1] as Section;
                return "section";
            }
        }
        if (stream.match("->")) {
            return "operator";
        }
        if (stream.match("|")) {
            state.afterBar = true;
            return "operator";
        }
        if (stream.match(BOOLEAN)) {
            return "boolean";
        }
        if (stream.match(NUMBER)) {
            return "number";
        }
        if (stream.match(NAME)) {
            return state.section === "nodes" && !state.afterBar ? "label" : "name";
        }
        stream.next();
        return "punctuation";
    },
    tokenTable: {
        section: tags.heading,
        operator: tags.operator,
        boolean: tags.bool,
        number: tags.number,
        name: tags.variableName,
        label: tags.labelName,
        punctuation: tags.punctuation,
    },
});

const modelTextHighlightStyle = HighlightStyle.define([
    { tag: tags.heading, color: "var(--syntax-section)", fontWeight: "600" },
    { tag: tags.operator, color: "var(--syntax-connective)" },
    { tag: tags.bool, color: "var(--syntax-constant)" },
    { tag: tags.number, color: "var(--syntax-number)" },
    { tag: tags.variableName, color: "var(--syntax-prop)" },
    { tag: tags.labelName, color: "var(--syntax-prop)", fontStyle: "italic" },
    { tag: tags.punctuation, color: "var(--syntax-paren)" },
]);

export function modelTextSyntax(): Extension {
    return [modelTextLanguage, syntaxHighlighting(modelTextHighlightStyle)];
}
