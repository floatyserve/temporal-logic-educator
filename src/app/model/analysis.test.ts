import { describe, expect, it } from "vitest";
import { analyzeModel } from "./analysis.ts";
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
