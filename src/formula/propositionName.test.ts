import { describe, expect, it } from "vitest";
import { parseLtl } from "./parse.ts";
import { isPropositionName } from "./propositionName.ts";

describe("isPropositionName", () => {
    const names = [
        "p",
        "green",
        "x_1",
        "a2b",
        "α",
        "αβ1",
        "P",
        "1p",
        "_p",
        "#0",
        "p-q",
        "a b",
        "ä",
        "",
    ];

    it.each(names)("agrees with the formula grammar on %o", (name) => {
        const parsed = parseLtl(name);
        const parsesAsAtom =
            parsed.success && parsed.formula.kind === "atom" && parsed.formula.prop === name;
        expect(isPropositionName(name)).toBe(parsesAsAtom);
    });
});
