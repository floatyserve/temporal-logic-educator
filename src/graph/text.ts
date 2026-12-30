import { isPropositionName } from "../formula";
import type { Edge, Graph, Node, Proposition } from "../types";
import type { GraphParseResult, GraphSyntaxError } from "./errors.ts";
import { defaultLabel, isStateLabel } from "./label.ts";
import { validateGraph } from "./validate.ts";

const SECTION_HEADERS = ["variables", "nodes", "links", "initial"] as const;
type SectionHeader = (typeof SECTION_HEADERS)[number];

interface SectionLine {
    line: number;
    text: string;
}

export function graphToText(graph: Graph): string {
    const variableNames = graph.nodes[0]?.propositions.map((p) => p.name) ?? [];

    const lines: string[] = ["variables:", variableNames.join(", "), "", "nodes:"];
    for (const node of graph.nodes) {
        const values = variableNames.map((name) => {
            const prop = node.propositions.find((p) => p.name === name);
            return String(prop?.value ?? false);
        });
        // A default label is left out, so models that never rename a state stay as short as before.
        const head =
            node.label === defaultLabel(node.id) ? `${node.id}` : `${node.id} ${node.label}`;
        lines.push(`${head} | ${values.join(", ")}`);
    }

    lines.push("", "links:");
    for (const edge of graph.edges) {
        lines.push(`${edge.from} -> ${edge.to}`);
    }

    lines.push("", "initial:", graph.initial.join(", "));

    return lines.join("\n");
}

export function parseGraphText(input: string): GraphParseResult {
    const errors: GraphSyntaxError[] = [];
    const sections = splitIntoSections(input, errors);
    if (errors.length > 0) {
        return { success: false, errors };
    }

    const variableNames = parseVariables(sections.get("variables") ?? [], errors);

    const nodes: Node[] = [];
    for (const entry of sections.get("nodes") ?? []) {
        const node = parseNodeLine(entry, variableNames, errors);
        if (node !== null) {
            nodes.push(node);
        }
    }

    const edges: Edge[] = [];
    for (const entry of sections.get("links") ?? []) {
        const edge = parseLinkLine(entry, edges.length, errors);
        if (edge === null) {
            continue;
        }
        if (edges.some((e) => e.from === edge.from && e.to === edge.to)) {
            errors.push({
                kind: "syntax",
                code: "duplicate-link",
                line: entry.line,
                params: { found: `${edge.from} -> ${edge.to}` },
            });
            continue;
        }
        edges.push(edge);
    }

    const initial: number[] = [];
    for (const entry of sections.get("initial") ?? []) {
        for (const raw of entry.text.split(/[,\s]+/).filter((v) => v.length > 0)) {
            const id = parseInteger(raw, entry.line, errors);
            if (id !== null) {
                initial.push(id);
            }
        }
    }

    if (errors.length > 0) {
        return { success: false, errors };
    }

    const graph: Graph = { nodes, edges, initial };
    const validationErrors = validateGraph(graph);
    return validationErrors.length === 0
        ? { success: true, graph }
        : { success: false, errors: validationErrors, graph };
}

function splitIntoSections(
    input: string,
    errors: GraphSyntaxError[],
): Map<SectionHeader, SectionLine[]> {
    const sections = new Map<SectionHeader, SectionLine[]>();
    let current: SectionHeader | null = null;

    const lines = input.split(/\r\n|\r|\n/);
    lines.forEach((rawLine, index) => {
        const text = rawLine.trim();
        const line = index + 1;
        if (text.length === 0) {
            return;
        }

        const header = text.endsWith(":") ? text.slice(0, -1) : null;
        if (header !== null && isSectionHeader(header)) {
            current = header;
            if (!sections.has(current)) {
                sections.set(current, []);
            }
            return;
        }

        if (current === null) {
            errors.push({ kind: "syntax", code: "missing-section", line, params: { found: text } });
            return;
        }

        sections.get(current)!.push({ line, text });
    });

    return sections;
}

function isSectionHeader(value: string): value is SectionHeader {
    return (SECTION_HEADERS as readonly string[]).includes(value);
}

function parseVariables(entries: SectionLine[], errors: GraphSyntaxError[]): string[] {
    const names: string[] = [];
    for (const entry of entries) {
        for (const raw of entry.text.split(",")) {
            const name = raw.trim();
            if (name.length === 0) {
                continue;
            }
            if (!isPropositionName(name)) {
                errors.push({
                    kind: "syntax",
                    code: "bad-variable-name",
                    line: entry.line,
                    params: { found: name },
                });
            } else if (names.includes(name)) {
                errors.push({
                    kind: "syntax",
                    code: "duplicate-variable",
                    line: entry.line,
                    params: { name },
                });
            }
            names.push(name);
        }
    }
    return names;
}

function parseNodeLine(
    entry: SectionLine,
    variableNames: string[],
    errors: GraphSyntaxError[],
): Node | null {
    const parts = entry.text.split("|");
    if (parts.length !== 2) {
        errors.push({
            kind: "syntax",
            code: "bad-node-line",
            line: entry.line,
            params: { found: entry.text },
        });
        return null;
    }

    // `<id>` or `<id> <label>`; whatever follows the id is the label.
    const [rawId, ...rest] = parts[0].trim().split(/\s+/);
    const id = parseInteger(rawId, entry.line, errors);
    const rawLabel = rest.join(" ");
    if (rawLabel.length > 0 && !isStateLabel(rawLabel)) {
        errors.push({
            kind: "syntax",
            code: "bad-label",
            line: entry.line,
            params: { found: rawLabel },
        });
        return null;
    }
    const rawValues = parts[1]
        .split(",")
        .map((v) => v.trim())
        .filter((v) => v.length > 0);

    if (rawValues.length !== variableNames.length) {
        errors.push({
            kind: "syntax",
            line: entry.line,
            code: "value-count",
            params: { expected: String(variableNames.length), found: String(rawValues.length) },
        });
        return null;
    }

    const propositions: Proposition[] = [];
    for (let i = 0; i < variableNames.length; i++) {
        const raw = rawValues[i];
        if (raw !== "true" && raw !== "false") {
            errors.push({
                kind: "syntax",
                line: entry.line,
                code: "not-boolean",
                params: { found: raw },
            });
            return null;
        }
        propositions.push({ name: variableNames[i], value: raw === "true" });
    }

    if (id === null) {
        return null;
    }
    return { id, label: rawLabel.length > 0 ? rawLabel : defaultLabel(id), propositions };
}

function parseLinkLine(
    entry: SectionLine,
    edgeId: number,
    errors: GraphSyntaxError[],
): Edge | null {
    const match = /^(.+?)->(.+)$/.exec(entry.text);
    if (!match) {
        errors.push({
            kind: "syntax",
            line: entry.line,
            code: "bad-link",
            params: { found: entry.text },
        });
        return null;
    }

    const from = parseInteger(match[1].trim(), entry.line, errors);
    const to = parseInteger(match[2].trim(), entry.line, errors);
    return from === null || to === null ? null : { id: edgeId, from, to };
}

function parseInteger(raw: string, line: number, errors: GraphSyntaxError[]): number | null {
    if (!/^-?\d+$/.test(raw)) {
        errors.push({ kind: "syntax", code: "not-integer", line, params: { found: raw } });
        return null;
    }
    return Number.parseInt(raw, 10);
}
