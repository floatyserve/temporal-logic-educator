import {
    autocompletion,
    type Completion,
    type CompletionContext,
    type CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { COMMAND_TO_SYMBOL, MAX_COMMAND_LENGTH, SYMBOL_COMMANDS } from "./symbols.ts";

const SECTIONS = {
    connective: { name: "Connectives", rank: 0 },
    constant: { name: "Constants", rank: 1 },
    greek: { name: "Greek letters", rank: 2 },
} as const;

const OPTIONS: Completion[] = SYMBOL_COMMANDS.flatMap((entry) =>
    entry.commands.map((command): Completion => ({
        label: command,
        detail: `${entry.symbol}  ${entry.name}`,
        apply: entry.symbol,
        section: SECTIONS[entry.group],
        // Prefer the canonical command when several aliases match equally well.
        boost: command === entry.commands[0] ? 1 : 0,
    })),
);

/** Characters that end a command and trigger its replacement by the symbol. */
const TERMINATORS = new Set([" ", "(", ")"]);

function completeCommand(context: CompletionContext): CompletionResult | null {
    const match = context.matchBefore(/\\[A-Za-z]*/);
    if (match === null) {
        return null;
    }
    return { from: match.from, options: OPTIONS, validFor: /^\\[A-Za-z]*$/ };
}

/**
 * Typing a complete command followed by a space or a parenthesis replaces the command with
 * its symbol and keeps the typed character, so "\neg " becomes "¬ ".
 */
const replaceOnTerminator = EditorView.inputHandler.of((view, from, to, text) => {
    if (!TERMINATORS.has(text)) {
        return false;
    }

    const before = view.state.sliceDoc(Math.max(0, from - MAX_COMMAND_LENGTH), from);
    const command = /\\[A-Za-z]+$/.exec(before)?.[0];
    const symbol = command === undefined ? undefined : COMMAND_TO_SYMBOL.get(command);
    if (command === undefined || symbol === undefined) {
        return false;
    }

    const start = from - command.length;
    view.dispatch({
        changes: { from: start, to, insert: symbol + text },
        selection: { anchor: start + symbol.length + text.length },
        userEvent: "input.type",
    });
    return true;
});

/** Backslash commands: a completion list opened by "\" and replacement on space or parenthesis. */
export function backslashCommands(): Extension {
    return [
        autocompletion({ override: [completeCommand], icons: false, activateOnTyping: true }),
        replaceOnTerminator,
    ];
}
