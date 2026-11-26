import {
    autocompletion,
    type Completion,
    type CompletionContext,
    type CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import {
    COMMAND_TO_SYMBOL,
    MAX_COMMAND_LENGTH,
    SYMBOL_COMMANDS,
    type SymbolCommand,
} from "./symbols.ts";

/** Texts shown in the completion list, supplied by the UI so they follow its language. */
export interface CompletionLabels {
    section: (group: SymbolCommand["group"]) => string;
    /** A description shown next to the symbol, or `null` to show the symbol alone. */
    symbolName: (entry: SymbolCommand) => string | null;
}

const SECTION_RANK: Record<SymbolCommand["group"], number> = {
    connective: 0,
    constant: 1,
    greek: 2,
};

function buildOptions(labels: CompletionLabels): Completion[] {
    return SYMBOL_COMMANDS.flatMap((entry) => {
        const name = labels.symbolName(entry);
        const section = { name: labels.section(entry.group), rank: SECTION_RANK[entry.group] };
        return entry.commands.map((command): Completion => ({
            label: command,
            detail: name === null ? entry.symbol : `${entry.symbol}  ${name}`,
            apply: entry.symbol,
            section,
            // Prefer the canonical command when several aliases match equally well.
            boost: command === entry.commands[0] ? 1 : 0,
        }));
    });
}

/** Characters that end a command and trigger its replacement by the symbol. */
const TERMINATORS = new Set([" ", "(", ")"]);

/**
 * The options are rebuilt for each opened list, so a language change
 * shows up the next time the list opens without reconfiguring the editor.
 */
function commandCompletion(labels: () => CompletionLabels) {
    return (context: CompletionContext): CompletionResult | null => {
        const match = context.matchBefore(/\\[A-Za-z]*/);
        if (match === null) {
            return null;
        }
        return { from: match.from, options: buildOptions(labels()), validFor: /^\\[A-Za-z]*$/ };
    };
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
export function backslashCommands(labels: () => CompletionLabels): Extension {
    return [
        autocompletion({
            override: [commandCompletion(labels)],
            icons: false,
            activateOnTyping: true,
        }),
        replaceOnTerminator,
    ];
}
