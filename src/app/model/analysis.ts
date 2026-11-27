import { parseGraphText } from "../../graph";
import type { Graph } from "../../types";
import { describeGraphIssue, type GraphIssueMessage } from "./graphIssueMessage.ts";

/** A problem in the model text, independent of any editor library or language. */
export interface ModelProblem {
    /** 1-based line the problem is on; absent when it concerns the model as a whole. */
    line?: number;
    message: GraphIssueMessage;
}

export type ModelAnalysis =
    { status: "valid"; graph: Graph } | { status: "invalid"; problems: ModelProblem[] };

export function analyzeModel(text: string): ModelAnalysis {
    const result = parseGraphText(text);
    if (result.success) {
        return { status: "valid", graph: result.graph };
    }
    return {
        status: "invalid",
        problems: result.errors.map((issue) => ({
            line: issue.kind === "syntax" ? issue.line : undefined,
            message: describeGraphIssue(issue),
        })),
    };
}
