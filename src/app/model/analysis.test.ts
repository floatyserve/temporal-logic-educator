import { describe, expect, it } from "vitest";
import { analyzeGraph, analyzeModel } from "./analysis.ts";
import { TRAFFIC_LIGHT_TEXT } from "./examples";

describe("analyzeModel", () => {
    it("accepts the example model", () => {
        const analysis = analyzeModel(TRAFFIC_LIGHT_TEXT);
        expect(analysis.status).toBe("valid");
        if (analysis.status === "valid") {
            expect(analysis.graph.nodes.map((node) => node.label)).toEqual([
                "s0",
                "s1",
                "s2",
                "s3",
            ]);
            expect(analysis.graph.edges).toHaveLength(4);
            expect(analysis.graph.initial).toEqual([0]);
        }
    });

    it("keeps the line of a syntax error", () => {
        const analysis = analyzeModel(
            TRAFFIC_LIGHT_TEXT.replace("0 | true, false, false", "0 | on"),
        );
        expect(analysis).toEqual({
            status: "invalid",
            problems: [
                {
                    line: 5,
                    message: { key: "valueCount", params: { expected: "3", found: "1" } },
                },
            ],
        });
    });

    it("reports validation errors without a line", () => {
        const analysis = analyzeModel(TRAFFIC_LIGHT_TEXT.replace("3 -> 0", ""));
        expect(analysis).toEqual({
            status: "invalid",
            problems: [{ line: undefined, message: { key: "notTotal", params: { state: "s3" } } }],
        });
    });
});

describe("analyzeGraph", () => {
    it("returns the graph itself when it is a valid model", () => {
        const text = analyzeModel(TRAFFIC_LIGHT_TEXT);
        if (text.status !== "valid") {
            throw new Error("example is invalid");
        }
        expect(analyzeGraph(text.graph)).toEqual({ status: "valid", graph: text.graph });
        expect((analyzeGraph(text.graph) as { graph: unknown }).graph).toBe(text.graph);
    });

    it("lists validation problems without a line, worded for the graph view", () => {
        expect(analyzeGraph({ nodes: [], edges: [], initial: [] })).toEqual({
            status: "invalid",
            problems: [
                { line: undefined, message: { key: "noNodesGraph" } },
                { line: undefined, message: { key: "noInitialStatesGraph" } },
            ],
        });
    });
});
