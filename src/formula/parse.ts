import {
    type ATNSimulator,
    BaseErrorListener,
    CharStream,
    CommonTokenStream,
    type Recognizer,
    Token,
} from "antlr4ng";
import { FormulaLexer } from "../generated/FormulaLexer.js";
import { FormulaParser } from "../generated/FormulaParser.js";
import type { Formula } from "../types";
import { FormulaConverter } from "./convert.js";

export interface FormulaSyntaxError {
    /** "lexer": a character that is not part of the language; "parser": a misplaced token */
    source: "lexer" | "parser";
    line: number;
    /** Column as ANTLR reports it, counted in code points */
    column: number;
    /** Position in the input string (UTF-16 index) */
    offset: number;
    /** Text of the offending character or token, or `null` when the input ended too early */
    found: string | null;
    /** ANTLR's raw message, meant for debugging */
    message: string;
}

export type FormulaParseResult =
    { success: true; formula: Formula } | { success: false; errors: FormulaSyntaxError[] };

class CollectingErrorListener extends BaseErrorListener {
    public readonly errors: FormulaSyntaxError[] = [];
    private readonly input: string;

    public constructor(input: string) {
        super();
        this.input = input;
    }

    public override syntaxError<S extends Token, T extends ATNSimulator>(
        _recognizer: Recognizer<T>,
        offendingSymbol: S | null,
        line: number,
        column: number,
        message: string,
    ): void {
        const offset = offsetOf(this.input, line, column);

        if (offendingSymbol === null) {
            const codePoint = this.input.codePointAt(offset);
            const found = codePoint === undefined ? null : String.fromCodePoint(codePoint);
            this.errors.push({ source: "lexer", line, column, offset, found, message });
            return;
        }

        const found = offendingSymbol.type === Token.EOF ? null : offendingSymbol.text;
        this.errors.push({ source: "parser", line, column, offset, found: found ?? null, message });
    }
}

/**
 * Converts ANTLR's 1-based line and code-point column into a UTF-16 index of `input`.
 */
function offsetOf(input: string, line: number, column: number): number {
    let offset = 0;
    for (let current = 1; current < line; current++) {
        offset = input.indexOf("\n", offset) + 1;
    }
    for (let current = 0; current < column && offset < input.length; current++) {
        offset += input.codePointAt(offset)! > 0xffff ? 2 : 1;
    }
    return offset;
}

function parse(
    input: string,
    entry: (parser: FormulaParser) => { accept: (v: FormulaConverter) => Formula | null },
): FormulaParseResult {
    const listener = new CollectingErrorListener(input);

    const lexer = new FormulaLexer(CharStream.fromString(input));
    lexer.removeErrorListeners();
    lexer.addErrorListener(listener);

    const parser = new FormulaParser(new CommonTokenStream(lexer));
    parser.removeErrorListeners();
    parser.addErrorListener(listener);

    const tree = entry(parser);
    if (listener.errors.length > 0) {
        // Lexer and parser errors interleave as tokens are fetched; report them in input order.
        return { success: false, errors: listener.errors.toSorted((a, b) => a.offset - b.offset) };
    }

    return { success: true, formula: tree.accept(new FormulaConverter())! };
}

export function parseLtl(input: string): FormulaParseResult {
    return parse(input, (p) => p.ltlFormula());
}

export function parseCtl(input: string): FormulaParseResult {
    return parse(input, (p) => p.ctlFormula());
}

export function parseCtlStar(input: string): FormulaParseResult {
    return parse(input, (p) => p.ctlStarFormula());
}
