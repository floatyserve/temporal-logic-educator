import { describe, expect, it } from "vitest";
import { parseLtl } from "../formula";
import { COMMAND_TO_SYMBOL, SYMBOL_COMMANDS } from "./symbols.ts";

describe("symbol commands", () => {
    it("never maps one command to two symbols", () => {
        const commands = SYMBOL_COMMANDS.flatMap((entry) => entry.commands);
        expect(new Set(commands).size).toBe(commands.length);
    });

    it("pairs each Greek name with its own letter", () => {
        expect(COMMAND_TO_SYMBOL.get("\\alpha")).toBe("α");
        expect(COMMAND_TO_SYMBOL.get("\\sigma")).toBe("σ");
        expect(COMMAND_TO_SYMBOL.get("\\omega")).toBe("ω");
        expect(SYMBOL_COMMANDS.filter((entry) => entry.group === "greek")).toHaveLength(24);
    });

    it("produces only symbols the grammar accepts", () => {
        for (const { symbol, group } of SYMBOL_COMMANDS) {
            const formula =
                group === "connective" ? (symbol === "¬" ? `¬p` : `p ${symbol} q`) : symbol;
            expect(parseLtl(formula).success, `symbol ${symbol}`).toBe(true);
        }
    });
});
