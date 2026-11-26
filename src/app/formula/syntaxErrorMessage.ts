import { COMMAND_TO_SYMBOL, SYMBOL_TO_COMMAND } from "../../editor/symbols.ts";
import type { FormulaSyntaxError } from "../../formula";
import type { Translation } from "../../i18n/resources.ts";
import type { LogicId } from "../../logics.ts";

/** A key under `formula.error` in the locale files. */
export type SyntaxErrorKey = keyof Translation["formula"]["error"];

/** A message to translate: its key plus the values interpolated into it. */
export interface SyntaxErrorMessage {
    key: SyntaxErrorKey;
    params?: Record<string, string>;
}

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
): SyntaxErrorMessage {
    const { found } = error;
    const missingParen = error.message.startsWith("missing ')'");

    if (found === null) {
        return { key: missingParen ? "missingParenAtEnd" : "incomplete" };
    }
    if (error.source === "lexer") {
        return describeUnknownCharacter(found, input.slice(error.offset));
    }

    const previous = input.slice(0, error.offset).trimEnd().at(-1);

    if (logic === "ltl" && (found === "A" || found === "E")) {
        return { key: "ltlQuantifier" };
    }
    if (logic === "ctl") {
        if (previous === "A" || previous === "E") {
            return { key: "ctlAfterQuantifier", params: { quantifier: previous } };
        }
        if (found === "U") {
            return { key: "ctlUntil" };
        }
        if (found === "X" || found === "F" || found === "G") {
            return { key: "ctlBareTemporal", params: { operator: found } };
        }
        if (found === ")" && error.message.includes("'U'")) {
            return { key: "ctlParenthesesNeedUntil" };
        }
    }
    if (logic === "ctlStar" && ["X", "F", "G", "U"].includes(found)) {
        const example = found === "U" ? "A(p U q)" : `A ${found} p`;
        return { key: "ctlStarBareTemporal", params: { example } };
    }

    if (missingParen) {
        return { key: "missingParenBefore", params: { found } };
    }
    if (found === ")") {
        return { key: previous === "(" ? "emptyParentheses" : "unexpectedClosingParen" };
    }
    if (previous !== undefined && ENDS_OPERAND.test(previous) && STARTS_OPERAND.test(found)) {
        return { key: "missingOperator", params: { found } };
    }
    if (["∧", "∨", "⇒", "U"].includes(found)) {
        return { key: "binaryNeedsOperands", params: { found } };
    }
    return { key: "unexpected", params: { found } };
}

function describeUnknownCharacter(found: string, rest: string): SyntaxErrorMessage {
    if (found === "\\") {
        const command = /^\\[A-Za-z]*/.exec(rest)![0];
        const symbol = COMMAND_TO_SYMBOL.get(command);
        if (symbol !== undefined) {
            return { key: "finishCommand", params: { command, symbol } };
        }
        return command === "\\"
            ? { key: "emptyCommand" }
            : { key: "unknownCommand", params: { command } };
    }

    const lookalike = ASCII_LOOKALIKES[found];
    if (lookalike !== undefined) {
        return {
            key: "asciiLookalike",
            params: { found, symbol: lookalike, command: SYMBOL_TO_COMMAND.get(lookalike)! },
        };
    }
    if (/[A-Z]/.test(found)) {
        return { key: "uppercase", params: { found } };
    }
    if (/[0-9_]/.test(found)) {
        return { key: "badPropositionStart" };
    }
    return { key: "unknownCharacter", params: { found } };
}
