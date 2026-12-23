import { describe, expect, it } from "vitest";
import { LOGICS, type LogicId } from "../logics.ts";
import { runCheck } from "./check.ts";
import { analyzeModel } from "./model/analysis.ts";
import { TRAFFIC_LIGHT_TEXT } from "./model/examples";

const model = analyzeModel(TRAFFIC_LIGHT_TEXT);
if (model.status !== "valid") {
    throw new Error("the example model must be valid");
}
const trafficLight = model.graph;

function check(text: string, logic: LogicId = "ltl") {
    const parsed = LOGICS[logic].parse(text);
    if (!parsed.success) {
        throw new Error(`"${text}" does not parse as ${logic}`);
    }
    return runCheck(logic, trafficLight, parsed.formula);
}

describe("runCheck on the traffic light example", () => {
    it.each([
        ["G F green", true],
        ["G ¬(red ∧ green)", true],
        ["G (green ⇒ X yellow)", true],
        ["G (yellow ⇒ X red)", false],
        ["F G red", false],
    ])("%s holds: %s", (formula, holds) => {
        expect(check(formula)?.holds).toBe(holds);
    });

    it("lists the states that satisfy the formula", () => {
        expect(check("red")?.satisfying).toEqual(new Set([0, 1]));
    });

    it("judges the model only by its initial states", () => {
        // green holds in s2, but not in the initial state s0.
        expect(check("green")).toEqual({ satisfying: new Set([2]), holds: false });
    });

    it.each([
        ["AG AF green", true],
        ["AG (red ∧ ¬yellow ⇒ AX (red ∧ yellow))", true],
        ["AG (red ⇒ AX (red ∧ yellow))", false],
        ["EF (red ∧ green)", false],
    ])("CTL %s holds: %s", (formula, holds) => {
        expect(check(formula, "ctl")?.holds).toBe(holds);
    });

    it.each([
        ["A G F green", true],
        ["A G (red ∧ ¬yellow ⇒ X (red ∧ yellow))", true],
        ["E F G red", false],
        ["A G (red ⇒ green ∨ E X (red ∧ yellow))", false],
    ])("CTL* %s holds: %s", (formula, holds) => {
        expect(check(formula, "ctlStar")?.holds).toBe(holds);
    });
});
