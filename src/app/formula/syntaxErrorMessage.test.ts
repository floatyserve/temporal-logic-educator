import i18next, { type TOptions } from "i18next";
import { describe, expect, it } from "vitest";
import en from "../../locales/en.json";
import { LOGICS, type LogicId } from "../../logics.ts";
import { describeSyntaxError } from "./syntaxErrorMessage.ts";

// Renders through the real English locale, so these tests also cover en.json's texts.
const english = i18next.createInstance();
void english.init({
    lng: "en",
    resources: { en: { translation: en } },
    initAsync: false,
    interpolation: { escapeValue: false },
});

function message(logic: LogicId, input: string): string {
    const result = LOGICS[logic].parse(input);
    if (result.success) {
        throw new Error(`"${input}" unexpectedly parsed as ${logic}`);
    }
    const { key, params } = describeSyntaxError(result.errors[0]!, logic, input);
    const text = english.t(`formula.error.${key}`, (params ?? {}) as TOptions);
    expect(text, "every placeholder is filled").not.toMatch(/\{\{/);
    return text;
}

describe("describeSyntaxError", () => {
    it("explains an incomplete formula", () => {
        expect(message("ltl", "p ∧")).toMatch(/incomplete/);
    });

    it("explains a missing closing parenthesis", () => {
        expect(message("ltl", "(p ∧ q")).toMatch(/closing parenthesis/);
    });

    it("suggests the symbol for an ASCII look-alike", () => {
        expect(message("ltl", "p & q")).toBe(
            "'&' is not part of the formula language. Did you mean ∧? Type \\land.",
        );
    });

    it("tells the user to finish a known backslash command", () => {
        expect(message("ltl", "\\neg")).toBe("Type a space after \\neg to turn it into ¬.");
    });

    it("rejects an unknown backslash command", () => {
        expect(message("ltl", "\\nope p")).toMatch(/Unknown command \\nope/);
    });

    it("explains that LTL has no path quantifiers", () => {
        expect(message("ltl", "AG p")).toMatch(/LTL formulas cannot contain the path quantifiers/);
    });

    it("explains that CTL needs a quantifier before a temporal operator", () => {
        expect(message("ctl", "G p")).toMatch(/In CTL, G must come directly after A or E/);
    });

    it("explains what may follow a quantifier in CTL", () => {
        expect(message("ctl", "A p")).toMatch(/In CTL, A must be followed by X, F, G/);
    });

    it("explains CTL's until syntax", () => {
        expect(message("ctl", "AG p U q")).toMatch(/A\(φ U ψ\)/);
        expect(message("ctl", "A(p ∧ q)")).toMatch(/must contain until/);
    });

    it("explains that CTL* temporal operators need a path quantifier", () => {
        expect(message("ctlStar", "G p")).toBe(
            "In CTL*, temporal operators must be inside a path quantifier, for example AG p.",
        );
        expect(message("ctlStar", "p U q")).toMatch(/for example A\(φ U ψ\)\.$/);
    });

    it("spots a missing operator between two formulas", () => {
        expect(message("ltl", "p q")).toMatch(/operator is missing before 'q'/);
    });

    it("explains empty parentheses", () => {
        expect(message("ltl", "()")).toMatch(/parentheses are empty/);
    });

    it("explains an uppercase proposition", () => {
        expect(message("ltl", "P")).toMatch(/Propositions start with a lowercase letter/);
    });
});
