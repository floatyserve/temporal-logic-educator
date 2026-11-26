import { COMMAND_TO_SYMBOL } from "../../editor/symbols.ts";
import { LOGICS, type LogicId } from "../../logics.ts";
import type { Formula } from "../../types";
import { describeSyntaxError, type SyntaxErrorMessage } from "./syntaxErrorMessage.ts";

/** Where and why a formula is invalid, independent of any editor library or language. */
export interface FormulaProblem {
    from: number;
    to: number;
    message: SyntaxErrorMessage;
}

export type FormulaAnalysis =
    | { status: "empty" }
    /** The text ends with a backslash command that is still being typed, e.g. "p \la". */
    | { status: "typingCommand"; command: string }
    | { status: "valid"; formula: Formula }
    | { status: "invalid"; problem: FormulaProblem };

export function analyzeFormula(logic: LogicId, text: string): FormulaAnalysis {
    if (text.trim() === "") {
        return { status: "empty" };
    }

    const command = commandBeingTyped(text);
    if (command !== null) {
        return { status: "typingCommand", command };
    }

    const result = LOGICS[logic].parse(text);
    if (result.success) {
        return { status: "valid", formula: result.formula };
    }

    const error = result.errors[0]!;
    return {
        status: "invalid",
        problem: {
            from: error.offset,
            to: error.offset + (error.found?.length ?? 0),
            message: describeSyntaxError(error, logic, text),
        },
    };
}

/**
 * A trailing "\..." that is still a prefix of some command. Reporting it as an error while
 * the user is typing would flash a red message on every keystroke.
 */
function commandBeingTyped(text: string): string | null {
    const command = /\\[A-Za-z]*$/.exec(text)?.[0];
    if (command === undefined) {
        return null;
    }
    for (const known of COMMAND_TO_SYMBOL.keys()) {
        if (known.startsWith(command)) {
            return command;
        }
    }
    return null;
}
