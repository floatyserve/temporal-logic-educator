import { describe, expect, it } from "vitest";
import { analyzeFormula } from "./analysis.ts";

describe("analyzeFormula", () => {
    it("treats blank input as empty, not as an error", () => {
        expect(analyzeFormula("ltl", "   ")).toEqual({ status: "empty" });
    });

    it("does not report a command that is still being typed", () => {
        expect(analyzeFormula("ltl", "p \\la")).toEqual({
            status: "typingCommand",
            command: "\\la",
        });
        expect(analyzeFormula("ltl", "\\")).toEqual({ status: "typingCommand", command: "\\" });
    });

    it("reports a trailing command that cannot become a known one", () => {
        expect(analyzeFormula("ltl", "p \\xyz")).toMatchObject({ status: "invalid" });
    });

    it("underlines the offending token", () => {
        expect(analyzeFormula("ltl", "p & q")).toMatchObject({
            status: "invalid",
            problem: { from: 2, to: 3 },
        });
    });

    it("parses with the selected logic only", () => {
        expect(analyzeFormula("ltl", "AG p").status).toBe("invalid");
        expect(analyzeFormula("ctl", "AG p").status).toBe("valid");
        expect(analyzeFormula("ctlStar", "AG p").status).toBe("valid");
    });
});
