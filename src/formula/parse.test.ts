import { describe, expect, it } from "vitest";
import { parseCtl, parseCtlStar, parseLtl } from "./parse.ts";

describe("parseLtl", () => {
    it("parses an atom", () => {
        expect(parseLtl("p")).toEqual({ success: true, formula: { kind: "atom", prop: "p" } });
    });

    it("parses verum and absurdum", () => {
        expect(parseLtl("⊤")).toEqual({ success: true, formula: { kind: "true" } });
        expect(parseLtl("⊥")).toEqual({ success: true, formula: { kind: "false" } });
    });

    it("parses a greek-letter atom", () => {
        expect(parseLtl("α")).toEqual({ success: true, formula: { kind: "atom", prop: "α" } });
    });

    it("parses the propositional connectives", () => {
        expect(parseLtl("¬p")).toEqual({
            success: true,
            formula: { kind: "not", arg: { kind: "atom", prop: "p" } },
        });
        expect(parseLtl("p∧q")).toEqual({
            success: true,
            formula: {
                kind: "and",
                left: { kind: "atom", prop: "p" },
                right: { kind: "atom", prop: "q" },
            },
        });
    });

    it("parses the temporal operators", () => {
        expect(parseLtl("Xp")).toEqual({
            success: true,
            formula: { kind: "next", arg: { kind: "atom", prop: "p" } },
        });
        expect(parseLtl("pUq")).toEqual({
            success: true,
            formula: {
                kind: "until",
                left: { kind: "atom", prop: "p" },
                right: { kind: "atom", prop: "q" },
            },
        });
    });

    it("binds a prefix operator tighter than and", () => {
        expect(parseLtl("Fp∧q")).toEqual({
            success: true,
            formula: {
                kind: "and",
                left: { kind: "eventually", arg: { kind: "atom", prop: "p" } },
                right: { kind: "atom", prop: "q" },
            },
        });
    });

    it("rejects a quantifier, since LTL has none", () => {
        const result = parseLtl("AGp");
        expect(result.success).toBe(false);
    });
});

describe("parseCtl", () => {
    it("parses a fused quantifier/operator pair", () => {
        expect(parseCtl("AGp")).toEqual({
            success: true,
            formula: {
                kind: "forall",
                arg: { kind: "globally", arg: { kind: "atom", prop: "p" } },
            },
        });
    });

    it("parses the parenthesised until forms", () => {
        expect(parseCtl("E(p U q)")).toEqual({
            success: true,
            formula: {
                kind: "exists",
                arg: {
                    kind: "until",
                    left: { kind: "atom", prop: "p" },
                    right: { kind: "atom", prop: "q" },
                },
            },
        });
    });

    it("rejects a bare temporal operator with no quantifier", () => {
        const result = parseCtl("Fp");
        expect(result.success).toBe(false);
    });

    it("rejects a quantifier wrapping a boolean combination, since that needs CTL*", () => {
        const result = parseCtl("E(Xp∧Gq)");
        expect(result.success).toBe(false);
    });

    it("rejects a quantifier used alone with no attached operator", () => {
        const result = parseCtl("A(p)");
        expect(result.success).toBe(false);
    });
});

describe("parseCtlStar", () => {
    it("parses a quantifier wrapping a boolean combination of path formulas", () => {
        expect(parseCtlStar("E(Xp∧Gq)")).toEqual({
            success: true,
            formula: {
                kind: "exists",
                arg: {
                    kind: "and",
                    left: { kind: "next", arg: { kind: "atom", prop: "p" } },
                    right: { kind: "globally", arg: { kind: "atom", prop: "q" } },
                },
            },
        });
    });

    it("still parses a plain CTL formula, since CTL is a subset of CTL*", () => {
        expect(parseCtlStar("AGp")).toEqual({
            success: true,
            formula: {
                kind: "forall",
                arg: { kind: "globally", arg: { kind: "atom", prop: "p" } },
            },
        });
    });

    it("binds A and E as tightly as ¬, so A F p ∧ q is (A F p) ∧ q", () => {
        expect(parseCtlStar("A F p ∧ q")).toEqual({
            success: true,
            formula: {
                kind: "and",
                left: {
                    kind: "forall",
                    arg: { kind: "eventually", arg: { kind: "atom", prop: "p" } },
                },
                right: { kind: "atom", prop: "q" },
            },
        });
    });

    it.each(["AG p ∧ q", "EF p ∨ EG q", "AX p ⇒ q", "¬AX ¬EX p ∧ (q ⇒ AF p)", "A(p U q) ∧ EG ¬p"])(
        "reads the CTL formula %s exactly as the CTL parser does",
        (text) => {
            expect(parseCtlStar(text)).toEqual(parseCtl(text));
        },
    );

    it.each(["G p ∧ q", "F p ⇒ q", "p U q ∧ r", "X ¬p ∨ G q", "¬p U q", "G F p ∧ F q"])(
        "reads the path formula in A(%s) exactly as the LTL parser reads it",
        (text) => {
            const ctlStar = parseCtlStar(`A(${text})`);
            const ltl = parseLtl(text);
            if (!ctlStar.success || !ltl.success) {
                throw new Error(`failed to parse ${text}`);
            }
            expect(ctlStar.formula).toEqual({ kind: "forall", arg: ltl.formula });
        },
    );

    it("needs parentheses around a longer path formula, as in A(p U q)", () => {
        expect(parseCtlStar("A p U q").success).toBe(false);
    });

    it("accepts a quantifier wrapping a parenthesised state formula, unlike strict CTL", () => {
        expect(parseCtlStar("A(p)")).toEqual({
            success: true,
            formula: { kind: "forall", arg: { kind: "atom", prop: "p" } },
        });
    });
});

describe("syntax errors", () => {
    function firstError(result: ReturnType<typeof parseLtl>) {
        if (result.success) {
            throw new Error("expected a syntax error");
        }
        return result.errors[0]!;
    }

    it("reports an unknown character as a lexer error with its offset", () => {
        expect(firstError(parseLtl("p & q"))).toMatchObject({
            source: "lexer",
            offset: 2,
            found: "&",
        });
    });

    it("reports a misplaced token as a parser error", () => {
        expect(firstError(parseLtl("p q"))).toMatchObject({
            source: "parser",
            offset: 2,
            found: "q",
        });
    });

    it("reports a premature end of input with found = null", () => {
        expect(firstError(parseLtl("p ∧"))).toMatchObject({ source: "parser", found: null });
    });

    it("converts code-point columns into UTF-16 offsets", () => {
        // The emoji is one code point for ANTLR but two UTF-16 units in the string.
        expect(firstError(parseLtl("p 😀 &"))).toMatchObject({ column: 2, offset: 2, found: "😀" });
        const errors = parseLtl("p 😀 &");
        expect(!errors.success && errors.errors[1]).toMatchObject({
            column: 4,
            offset: 5,
            found: "&",
        });
    });

    it("lists errors in input order", () => {
        const result = parseLtl("p ∧ ∧ q &");
        expect(result.success).toBe(false);
        if (!result.success) {
            const offsets = result.errors.map((e) => e.offset);
            expect(offsets).toEqual(offsets.toSorted((a, b) => a - b));
        }
    });
});
