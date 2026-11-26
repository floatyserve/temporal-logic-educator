import { HighlightStyle, StreamLanguage, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { tags } from "@lezer/highlight";

const TEMPORAL = new Set(["X", "F", "G", "U"]);
const QUANTIFIERS = new Set(["A", "E"]);
const CONNECTIVES = new Set(["¬", "∧", "∨", "⇒"]);
const CONSTANTS = new Set(["⊤", "⊥"]);
const PARENS = new Set(["(", ")"]);

// Mirrors the PROP token of grammar/Formula.g4.
const PROP = /^[a-zα-ω][a-z0-9_α-ω]*/;
const COMMAND = /^\\[A-Za-z]*/;

/**
 * Highlighting-only tokenizer for formulas of all three logics. Validity is decided by the
 * ANTLR parser, not here, so this stays deliberately simple.
 */
const formulaLanguage = StreamLanguage.define<null>({
    name: "temporal-formula",
    startState: () => null,
    token(stream) {
        if (stream.eatSpace()) {
            return null;
        }
        if (stream.match(COMMAND)) {
            return "command";
        }
        if (stream.match(PROP)) {
            return "prop";
        }

        const char = stream.next()!;
        if (TEMPORAL.has(char)) return "temporal";
        if (QUANTIFIERS.has(char)) return "quantifier";
        if (CONNECTIVES.has(char)) return "connective";
        if (CONSTANTS.has(char)) return "constant";
        if (PARENS.has(char)) return "paren";
        return "invalid";
    },
    tokenTable: {
        temporal: tags.keyword,
        quantifier: tags.modifier,
        connective: tags.logicOperator,
        constant: tags.bool,
        prop: tags.variableName,
        paren: tags.paren,
        command: tags.meta,
        invalid: tags.invalid,
    },
});

const formulaHighlightStyle = HighlightStyle.define([
    { tag: tags.keyword, color: "var(--syntax-temporal)", fontWeight: "600" },
    { tag: tags.modifier, color: "var(--syntax-quantifier)", fontWeight: "600" },
    { tag: tags.logicOperator, color: "var(--syntax-connective)" },
    { tag: tags.bool, color: "var(--syntax-constant)" },
    { tag: tags.variableName, color: "var(--syntax-prop)" },
    { tag: tags.paren, color: "var(--syntax-paren)" },
    { tag: tags.meta, color: "var(--syntax-command)", fontStyle: "italic" },
    { tag: tags.invalid, color: "var(--syntax-invalid)" },
]);

export function formulaSyntax(): Extension {
    return [formulaLanguage, syntaxHighlighting(formulaHighlightStyle)];
}
