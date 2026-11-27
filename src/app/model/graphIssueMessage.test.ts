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
        { kind: "syntax", code: "value-count", line: 2, params: { expected: "3", found: "2" } },
        { kind: "syntax", code: "not-boolean", line: 2, params: { found: "yes" } },
        { kind: "syntax", code: "bad-link", line: 3, params: { found: "0 1" } },
        { kind: "syntax", code: "not-integer", line: 3, params: { found: "a" } },
        { kind: "syntax", code: "invalid-json" },
        { kind: "syntax", code: "not-graph-shape" },
        { kind: "no-nodes" },
        { kind: "duplicate-node-id", id: 1 },
        { kind: "duplicate-edge-id", id: 1 },
        { kind: "unknown-edge-endpoint", edgeId: 0, referencedId: 7 },
        { kind: "unknown-initial-state", referencedId: 7 },
        { kind: "no-initial-states" },
        { kind: "duplicate-proposition-name", nodeId: 0, name: "p" },
        { kind: "inconsistent-propositions", nodeId: 1, expected: ["p", "q"], actual: ["p"] },
        { kind: "not-total", nodeId: 2 },
    ];

    it.each(issues.map((issue) => [issue.kind === "syntax" ? issue.code : issue.kind, issue]))(
        "has an English text for %s",
        (_, issue) => {
            expect(message(issue)).not.toBe("");
        },
    );

    it("names states the way the text format does", () => {
        expect(message({ kind: "not-total", nodeId: 2 })).toMatch(/^State s2 has no outgoing/);
    });

    it("quotes the offending text of a syntax error", () => {
        expect(
            message({ kind: "syntax", code: "not-boolean", line: 4, params: { found: "yes" } }),
        ).toBe("Values must be true or false, found 'yes'.");
    });
});
