import { describe, expect, it } from "vitest";
import type { GraphIssue } from "../../graph";
import { createEnglishTranslator } from "../../i18n/englishForTests.ts";
import { describeGraphIssue } from "./graphIssueMessage.ts";

const english = createEnglishTranslator();

function message(issue: GraphIssue): string {
    const { key, params } = describeGraphIssue(issue);
    return english(`model.issue.${key}`, params);
}

describe("describeGraphIssue", () => {
    // One of every kind and code, so a new one without a text fails here.
    const issues: GraphIssue[] = [
        { kind: "syntax", code: "missing-section", line: 1, params: { found: "0 -> 1" } },
        { kind: "syntax", code: "bad-node-line", line: 2, params: { found: "0 true" } },
        { kind: "syntax", code: "bad-label", line: 2, params: { found: "my state" } },
        { kind: "syntax", code: "bad-variable-name", line: 2, params: { found: "Red" } },
        { kind: "syntax", code: "duplicate-variable", line: 2, params: { name: "p" } },
        { kind: "syntax", code: "value-count", line: 2, params: { expected: "3", found: "2" } },
        { kind: "syntax", code: "not-boolean", line: 2, params: { found: "yes" } },
        { kind: "syntax", code: "bad-link", line: 3, params: { found: "0 1" } },
        { kind: "syntax", code: "not-integer", line: 3, params: { found: "a" } },
        { kind: "syntax", code: "invalid-json" },
        { kind: "syntax", code: "not-graph-shape" },
        { kind: "no-nodes" },
        { kind: "duplicate-node-id", id: 1 },
        { kind: "invalid-label", nodeId: 1, label: "" },
        { kind: "duplicate-label", label: "start" },
        { kind: "invalid-variable-name", name: "#0" },
        { kind: "duplicate-edge-id", id: 1 },
        { kind: "duplicate-edge", from: 0, to: 1 },
        { kind: "syntax", code: "duplicate-link", line: 4, params: { found: "0 -> 1" } },
        { kind: "unknown-edge-endpoint", edgeId: 0, referencedId: 7 },
        { kind: "unknown-initial-state", referencedId: 7 },
        { kind: "no-initial-states" },
        { kind: "duplicate-proposition-name", nodeId: 0, label: "s0", name: "p" },
        {
            kind: "inconsistent-propositions",
            nodeId: 1,
            label: "s1",
            expected: ["p", "q"],
            actual: ["p"],
        },
        { kind: "not-total", nodeId: 2, label: "s2" },
    ];

    it.each(issues.map((issue) => [issue.kind === "syntax" ? issue.code : issue.kind, issue]))(
        "has an English text for %s",
        (_, issue) => {
            expect(message(issue)).not.toBe("");
        },
    );

    it("names an existing state by its label", () => {
        expect(message({ kind: "not-total", nodeId: 2, label: "waiting" })).toMatch(
            /^State waiting has no outgoing/,
        );
    });

    it("names a state that is only referenced by its number, as the text format does", () => {
        expect(message({ kind: "unknown-initial-state", referencedId: 7 })).toBe(
            "Initial state number 7 is not defined under nodes:.",
        );
    });

    it("tells how to fix a missing initial state in the view it is shown in", () => {
        expect(message({ kind: "no-initial-states" })).toMatch(/under initial:/);
        const { key } = describeGraphIssue({ kind: "no-initial-states" }, "graph");
        expect(english(`model.issue.${key}`)).toMatch(/tick Initial state/);
    });

    it("quotes the offending text of a syntax error", () => {
        expect(
            message({ kind: "syntax", code: "not-boolean", line: 4, params: { found: "yes" } }),
        ).toBe("Values must be true or false, found 'yes'.");
    });
});
