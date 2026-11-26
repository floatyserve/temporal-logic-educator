/**
 * Symbols of the formula language that are not on a keyboard, with the backslash commands
 * that produce them. The grammar accepts only the symbols; the commands exist purely for input.
 */
export interface SymbolCommand {
    symbol: string;
    /**
     * Language-neutral name. For connectives and constants it is a key under `editor.symbol`
     * in the locale files; Greek letter names are shown as they are.
     */
    name: string;
    group: "connective" | "constant" | "greek";
    /** The first command is the canonical one, shown in hints. */
    commands: readonly string[];
}

const GREEK_NAMES = [
    "alpha",
    "beta",
    "gamma",
    "delta",
    "epsilon",
    "zeta",
    "eta",
    "theta",
    "iota",
    "kappa",
    "lambda",
    "mu",
    "nu",
    "xi",
    "omicron",
    "pi",
    "rho",
    "sigma",
    "tau",
    "upsilon",
    "phi",
    "chi",
    "psi",
    "omega",
];

const GREEK_LETTERS = [..."αβγδεζηθικλμνξοπρστυφχψω"];

export const SYMBOL_COMMANDS: readonly SymbolCommand[] = [
    { symbol: "¬", name: "negation", group: "connective", commands: ["\\neg", "\\not", "\\lnot"] },
    {
        symbol: "∧",
        name: "conjunction",
        group: "connective",
        commands: ["\\land", "\\and", "\\wedge"],
    },
    { symbol: "∨", name: "disjunction", group: "connective", commands: ["\\lor", "\\or", "\\vee"] },
    {
        symbol: "⇒",
        name: "implication",
        group: "connective",
        commands: ["\\implies", "\\Rightarrow", "\\to"],
    },
    { symbol: "⊤", name: "verum", group: "constant", commands: ["\\top", "\\true"] },
    { symbol: "⊥", name: "absurdum", group: "constant", commands: ["\\bot", "\\false"] },
    ...GREEK_NAMES.map((name, i): SymbolCommand => ({
        symbol: GREEK_LETTERS[i]!,
        name,
        group: "greek",
        commands: [`\\${name}`],
    })),
];

export const COMMAND_TO_SYMBOL: ReadonlyMap<string, string> = new Map(
    SYMBOL_COMMANDS.flatMap((entry) => entry.commands.map((command) => [command, entry.symbol])),
);

export const SYMBOL_TO_COMMAND: ReadonlyMap<string, string> = new Map(
    SYMBOL_COMMANDS.map((entry) => [entry.symbol, entry.commands[0]!]),
);

/** Longest command length, used to bound how far back the editor looks for a command. */
export const MAX_COMMAND_LENGTH = Math.max(...[...COMMAND_TO_SYMBOL.keys()].map((c) => c.length));
