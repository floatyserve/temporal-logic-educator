import { describe, expect, it } from "vitest";
import type { Graph } from "../types";
import { graphToText, parseGraphText } from "./text.ts";

const semaphoreText = `
variables:
green

nodes:
0 | true
1 | false

links:
0 -> 1
1 -> 0

initial:
0
`;

describe("parseGraphText", () => {
    it("parses a well-formed model", () => {
        expect(parseGraphText(semaphoreText)).toEqual({
            success: true,
            graph: {
                nodes: [
                    { id: 0, label: "s0", propositions: [{ name: "green", value: true }] },
                    { id: 1, label: "s1", propositions: [{ name: "green", value: false }] },
                ],
                edges: [
                    { id: 0, from: 0, to: 1 },
                    { id: 1, from: 1, to: 0 },
                ],
                initial: [0],
            },
        });
    });

    it("accepts sections in any order", () => {
        const reordered = `
links:
0 -> 1
1 -> 0

initial:
0

variables:
green

nodes:
0 | true
1 | false
`;
        expect(parseGraphText(reordered)).toEqual(parseGraphText(semaphoreText));
    });

    it("reports the line of a malformed node row", () => {
        const input = `
variables:
green

nodes:
0 | true, true

links:
0 -> 0

initial:
0
`;
        const result = parseGraphText(input);
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.errors[0]).toEqual({
                kind: "syntax",
                code: "value-count",
                line: 6,
                params: { expected: "1", found: "2" },
            });
        }
    });

    it("reports content found before any section header", () => {
        const result = parseGraphText("0 -> 1\nvariables:\n");
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.errors[0]).toEqual({
                kind: "syntax",
                code: "missing-section",
                line: 1,
                params: { found: "0 -> 1" },
            });
        }
    });

    it.each([
        ["a node line without '|'", "nodes:\n0 true", "bad-node-line", { found: "0 true" }],
        [
            "a value that is not a boolean",
            "variables:\np\nnodes:\n0 | yes",
            "not-boolean",
            { found: "yes" },
        ],
        ["a link without '->'", "links:\n0 1", "bad-link", { found: "0 1" }],
        ["an id that is not an integer", "nodes:\na |", "not-integer", { found: "a" }],
    ])("reports %s with its code", (_, input, code, params) => {
        const result = parseGraphText(input);
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.errors[0]).toMatchObject({ kind: "syntax", code, params });
        }
    });

    it("still runs semantic validation, e.g. catching a non-total model", () => {
        const input = `
variables:
p

nodes:
0 | true
1 | false

links:
0 -> 1

initial:
0
`;
        expect(parseGraphText(input)).toEqual({
            success: false,
            errors: [{ kind: "not-total", nodeId: 1, label: "s1" }],
            graph: expect.objectContaining({ edges: [{ id: 0, from: 0, to: 1 }] }),
        });
    });

    it("rejects a transition listed twice, on the line of the repeat", () => {
        expect(parseGraphText(semaphoreText.replace("1 -> 0", "1 -> 0\n0 -> 1"))).toEqual({
            success: false,
            errors: [
                { kind: "syntax", code: "duplicate-link", line: 12, params: { found: "0 -> 1" } },
            ],
        });
    });

    it("reads an optional label after the state's id", () => {
        const result = parseGraphText(semaphoreText.replace("0 | true", "0 go | true"));
        expect(result.success && result.graph.nodes.map((n) => n.label)).toEqual(["go", "s1"]);
    });

    it("rejects a label that is not one word", () => {
        expect(parseGraphText(semaphoreText.replace("0 | true", "0 go now | true"))).toEqual({
            success: false,
            errors: [{ kind: "syntax", code: "bad-label", line: 6, params: { found: "go now" } }],
        });
    });

    it("rejects two states with the same label", () => {
        const input = semaphoreText
            .replace("0 | true", "0 go | true")
            .replace("1 | false", "1 go | false");
        expect(parseGraphText(input)).toEqual({
            success: false,
            errors: [{ kind: "duplicate-label", label: "go" }],
            graph: expect.objectContaining({ initial: [0] }),
        });
    });

    it.each(["Green", "1p", "#0", "on-off"])(
        "rejects the variable name %o, which no formula could refer to",
        (name) => {
            expect(parseGraphText(semaphoreText.replace("\ngreen\n", `\n${name}\n`))).toEqual({
                success: false,
                errors: [
                    { kind: "syntax", code: "bad-variable-name", line: 3, params: { found: name } },
                ],
            });
        },
    );

    it("rejects a variable declared twice", () => {
        // Every name written is a column, so each state still has one value per name.
        const input = semaphoreText
            .replace("\ngreen\n", "\ngreen, green\n")
            .replace("0 | true", "0 | true, true")
            .replace("1 | false", "1 | false, false");
        expect(parseGraphText(input)).toEqual({
            success: false,
            errors: [
                { kind: "syntax", code: "duplicate-variable", line: 3, params: { name: "green" } },
            ],
        });
    });
});

describe("graphToText", () => {
    it("writes a label only when it is not the default s<id>", () => {
        const graph: Graph = {
            nodes: [
                { id: 0, label: "s0", propositions: [{ name: "p", value: true }] },
                { id: 1, label: "idle", propositions: [{ name: "p", value: false }] },
            ],
            edges: [
                { id: 0, from: 0, to: 1 },
                { id: 1, from: 1, to: 0 },
            ],
            initial: [0],
        };
        expect(graphToText(graph)).toContain("0 | true\n1 idle | false");
    });

    it("serializes a graph into the custom format, keeping labels but not edge ids", () => {
        const graph: Graph = {
            nodes: [
                { id: 0, label: "critical", propositions: [{ name: "p", value: true }] },
                { id: 1, label: "idle", propositions: [{ name: "p", value: false }] },
            ],
            edges: [
                { id: 7, from: 0, to: 1 },
                { id: 8, from: 1, to: 0 },
            ],
            initial: [0],
        };

        const reparsed = parseGraphText(graphToText(graph));
        expect(reparsed).toEqual({
            success: true,
            graph: {
                nodes: [
                    { id: 0, label: "critical", propositions: [{ name: "p", value: true }] },
                    { id: 1, label: "idle", propositions: [{ name: "p", value: false }] },
                ],
                edges: [
                    { id: 0, from: 0, to: 1 },
                    { id: 1, from: 1, to: 0 },
                ],
                initial: [0],
            },
        });
    });
});
