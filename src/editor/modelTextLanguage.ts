import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";

// The section headers of src/graph/text.ts.
const SECTION = /^(variables|nodes|links|initial):/;
const BOOLEAN = /^(true|false)\b/;
const NUMBER = /^-?\d+/;
const NAME = /^[^\s,|:>-]+/;

/**
 * Highlighting-only tokenizer for the model text format. Validity is decided by
 * parseGraphText, so anything unexpected is simply left unstyled.
 */
const modelTextLanguage = StreamLanguage.define<null>({
    name: "model-text",
    startState: () => null,
    token(stream) {
        if (stream.eatSpace()) {
            return null;
        }
        if (stream.sol() && stream.match(SECTION)) {
            return "section";
        }
        if (stream.match("->") || stream.match("|")) {
            return "operator";
        }
        if (stream.match(BOOLEAN)) {
            return "boolean";
        }
        if (stream.match(NUMBER)) {
            return "number";
        }
        if (stream.match(NAME)) {
            return "name";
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
        punctuation: tags.punctuation,
    },
});

const modelTextHighlightStyle = HighlightStyle.define([
    { tag: tags.heading, color: "var(--syntax-section)", fontWeight: "600" },
    { tag: tags.operator, color: "var(--syntax-connective)" },
    { tag: tags.bool, color: "var(--syntax-constant)" },
    { tag: tags.number, color: "var(--syntax-number)" },
    { tag: tags.variableName, color: "var(--syntax-prop)" },
    { tag: tags.punctuation, color: "var(--syntax-paren)" },
]);

export function modelTextSyntax(): Extension {
    return [modelTextLanguage, syntaxHighlighting(modelTextHighlightStyle)];
}
