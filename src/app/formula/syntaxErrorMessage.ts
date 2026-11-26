import { COMMAND_TO_SYMBOL, SYMBOL_TO_COMMAND } from "../../editor/symbols.ts";
import type { FormulaSyntaxError } from "../../formula";
import type { LogicId } from "../../logics.ts";

// TODO(i18n): return translation keys with parameters once i18n is in place

/** ASCII characters users commonly type for a symbol of the language. */
const ASCII_LOOKALIKES: Readonly<Record<string, string>> = {
    "&": "∧",
    "|": "∨",
    "!": "¬",
    "~": "¬",
    "-": "⇒",
    ">": "⇒",
    "=": "⇒",
};

const ENDS_OPERAND = /[a-z0-9_α-ω)⊤⊥]/;
const STARTS_OPERAND = /^[a-zα-ω(¬⊤⊥XFGAE]/;

/**
 * Turns a raw ANTLR error into a message a user can act on. Only the first error of a
 * formula is shown as later ones are usually consequences of it.
 */
export function describeSyntaxError(
    error: FormulaSyntaxError,
    logic: LogicId,
    input: string,
): string {
    const { found } = error;
    const missingParen = error.message.startsWith("missing ')'");

    if (found === null) {
        return missingParen
            ? "A closing parenthesis ')' is missing at the end."
            : "The formula is incomplete: something is missing at the end.";
    }
    if (error.source === "lexer") {
        return describeUnknownCharacter(found, input.slice(error.offset));
    }

    const previous = input.slice(0, error.offset).trimEnd().at(-1);

    if (logic === "ltl" && (found === "A" || found === "E")) {
        return "LTL formulas cannot contain the path quantifiers A and E. Switch to CTL or CTL* to use them.";
    }
    if (logic === "ctl") {
        if (previous === "A" || previous === "E") {
            return `In CTL, ${previous} must be followed by X, F, G or (… U …).`;
        }
        if (found === "U") {
            return "In CTL, until must be written as A(φ U ψ) or E(φ U ψ).";
        }
        if (found === "X" || found === "F" || found === "G") {
            return `In CTL, ${found} must come directly after A or E, for example A${found} p.`;
        }
        if (found === ")" && error.message.includes("'U'")) {
            return "In CTL, parentheses after A or E must contain until: A(φ U ψ) or E(φ U ψ).";
        }
    }
    if (logic === "ctlStar" && ["X", "F", "G", "U"].includes(found)) {
        const example = found === "U" ? "A(p U q)" : `A ${found} p`;
        return `In CTL*, temporal operators must be inside a path quantifier, for example ${example}.`;
    }

    if (missingParen) {
        return `A closing parenthesis ')' is missing before '${found}'.`;
    }
    if (found === ")") {
        return previous === "("
            ? "The parentheses are empty: put a formula between them."
            : "This ')' does not belong here, or it has no matching '('.";
    }
    if (previous !== undefined && ENDS_OPERAND.test(previous) && STARTS_OPERAND.test(found)) {
        return `An operator is missing before '${found}', for example ∧ or ∨.`;
    }
    if (["∧", "∨", "⇒", "U"].includes(found)) {
        return `'${found}' needs a formula on both sides.`;
    }
    return `'${found}' cannot be used here.`;
}

function describeUnknownCharacter(found: string, rest: string): string {
    if (found === "\\") {
        const command = /^\\[A-Za-z]*/.exec(rest)![0];
        const symbol = COMMAND_TO_SYMBOL.get(command);
        if (symbol !== undefined) {
            return `Type a space after ${command} to turn it into ${symbol}.`;
        }
        return command === "\\"
            ? "Type a command name after '\\', for example \\neg."
            : `Unknown command ${command}. Type \\ to see the list of symbols.`;
    }

    const lookalike = ASCII_LOOKALIKES[found];
    if (lookalike !== undefined) {
        return `'${found}' is not part of the formula language. Did you mean ${lookalike}? Type ${SYMBOL_TO_COMMAND.get(lookalike)}.`;
    }
    if (/[A-Z]/.test(found)) {
        return `'${found}' is not an operator. Propositions start with a lowercase letter.`;
    }
    if (/[0-9_]/.test(found)) {
        return "A proposition must start with a lowercase letter.";
    }
    return `'${found}' is not part of the formula language.`;
}
