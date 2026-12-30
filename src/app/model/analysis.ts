import { type GraphIssue, parseGraphText, validateGraph } from "../../graph";
import type { Graph } from "../../types";
import { describeGraphIssue, type GraphIssueMessage } from "./graphIssueMessage.ts";

/** A problem in the model, independent of any editor library or language. */
export interface ModelProblem {
    /** 1-based line of the model text the problem is on; absent when it has no line. */
    line?: number;
    message: GraphIssueMessage;
}

export type ModelAnalysis =
    { status: "valid"; graph: Graph } | { status: "invalid"; problems: ModelProblem[] };

/**
 * Parses and validates the model text.
 *
 * @param text - The model in the text format.
 * @returns The graph, or every problem found, syntax errors with their line.
 */
export function analyzeModel(text: string): ModelAnalysis {
    const result = parseGraphText(text);
    return result.success ? { status: "valid", graph: result.graph } : invalid(result.errors);
}

/**
 * Validates a graph edited in the graph view; messages are worded for that view.
 *
 * @param graph - The graph.
 * @returns `graph` itself when it is a valid model, otherwise its problems.
 */
export function analyzeGraph(graph: Graph): ModelAnalysis {
    const errors = validateGraph(graph);
    return errors.length === 0 ? { status: "valid", graph } : invalid(errors, "graph");
}

function invalid(issues: GraphIssue[], view: "text" | "graph" = "text"): ModelAnalysis {
    return {
        status: "invalid",
        problems: issues.map((issue) => ({
            line: issue.kind === "syntax" ? issue.line : undefined,
            message: describeGraphIssue(issue, view),
        })),
    };
}
