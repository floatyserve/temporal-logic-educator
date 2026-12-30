import { describe, expect, it } from "vitest";
import { TRAFFIC_LIGHT_TEXT } from "./examples";
import { createSession, type ModelSession, type SessionAction, updateSession } from "./session.ts";

function apply(session: ModelSession, ...actions: SessionAction[]): ModelSession {
    return actions.reduce(updateSession, session);
}

const graphOf = (session: ModelSession) =>
    session.analysis.status === "valid" ? session.analysis.graph : null;

describe("model session", () => {
    it("starts in the text view with the text analyzed", () => {
        const session = createSession(TRAFFIC_LIGHT_TEXT);
        expect(session.view).toBe("text");
        expect(graphOf(session)?.nodes).toHaveLength(4);
    });

    it("can start in the graph view, with every state placed", () => {
        const session = createSession(TRAFFIC_LIGHT_TEXT, "graph");
        expect(session.view).toBe("graph");
        expect(session.model.graph.nodes).toHaveLength(4);
        expect(session.model.layout.size).toBe(4);
    });

    it("re-analyzes the text on every change", () => {
        const session = apply(createSession(TRAFFIC_LIGHT_TEXT), {
            kind: "setText",
            text: TRAFFIC_LIGHT_TEXT.replace("3 -> 0", ""),
        });
        expect(session.analysis.status).toBe("invalid");
    });

    it("ignores graph edits in the text view, where the text is the truth", () => {
        const session = createSession(TRAFFIC_LIGHT_TEXT);
        const action: SessionAction = {
            kind: "edit",
            action: { kind: "addNode", position: { x: 0, y: 0 } },
        };
        expect(updateSession(session, action)).toBe(session);
    });

    it("switches to the graph with the same graph object, so a result stays valid", () => {
        const text = createSession(TRAFFIC_LIGHT_TEXT);
        const graph = apply(text, { kind: "showGraph" });
        expect(graph.view).toBe("graph");
        expect(graph.model.graph).toBe(graphOf(text));
        expect(graph.analysis).toBe(text.analysis);
    });

    it("places every state when switching to the graph", () => {
        const session = apply(createSession(TRAFFIC_LIGHT_TEXT), { kind: "showGraph" });
        expect([...session.model.layout.keys()].sort()).toEqual([0, 1, 2, 3]);
    });

    it("refuses to switch to the graph while the text is invalid", () => {
        const broken = apply(createSession(TRAFFIC_LIGHT_TEXT), {
            kind: "setText",
            text: "nodes:\n0 | yes",
        });
        expect(updateSession(broken, { kind: "showGraph" })).toBe(broken);
    });

    it("goes back to a half-drawn model after looking at its text", () => {
        const drawn = apply(
            createSession(TRAFFIC_LIGHT_TEXT),
            { kind: "showGraph" },
            { kind: "edit", action: { kind: "addNode", position: { x: 5, y: 5 } } },
            { kind: "showText" },
        );
        expect(drawn.analysis.status).toBe("invalid");

        const back = updateSession(drawn, { kind: "showGraph" });
        expect(back.view).toBe("graph");
        expect(back.model.graph.nodes.map((n) => n.label)).toContain("s4");
        expect(back.model.layout.get(4)).toEqual({ x: 5, y: 5 });
    });

    it.each([
        ["no states", "variables:\np\nnodes:\nlinks:\ninitial:\n"],
        ["no initial state", TRAFFIC_LIGHT_TEXT.replace("initial:\n0", "initial:\n")],
        ["a state without a transition", TRAFFIC_LIGHT_TEXT.replace("3 -> 0", "")],
    ])("switches to the graph for an unfinished model: %s", (_, text) => {
        const session = apply(createSession(TRAFFIC_LIGHT_TEXT), { kind: "setText", text });
        expect(session.analysis.status).toBe("invalid");
        expect(updateSession(session, { kind: "showGraph" }).view).toBe("graph");
    });

    it.each([
        ["a syntax error", TRAFFIC_LIGHT_TEXT.replace("0 | true, false, false", "0 | on")],
        ["two states with one name", TRAFFIC_LIGHT_TEXT.replace("1 |", "1 s0 |")],
        ["a transition to a missing state", TRAFFIC_LIGHT_TEXT.replace("3 -> 0", "3 -> 9")],
        [
            "an unfinished model with another problem",
            TRAFFIC_LIGHT_TEXT.replace("3 -> 0", "").replace("1 |", "1 s0 |"),
        ],
    ])("refuses to switch to the graph with %s", (_, text) => {
        const session = apply(createSession(TRAFFIC_LIGHT_TEXT), { kind: "setText", text });
        expect(updateSession(session, { kind: "showGraph" })).toBe(session);
    });

    it("shows the same model in the path view, switching to and from the graph keeps everything", () => {
        const graph = createSession(TRAFFIC_LIGHT_TEXT, "graph");
        const path = apply(graph, { kind: "showPath" });
        expect(path.view).toBe("path");
        expect(path.model).toBe(graph.model);
        expect(path.analysis).toBe(graph.analysis);
        expect(apply(path, { kind: "showGraph" })).toEqual(graph);
        expect(updateSession(path, { kind: "showPath" })).toBe(path);
    });

    it("comes to the path view from the text like to the graph view", () => {
        const text = createSession(TRAFFIC_LIGHT_TEXT);
        const path = apply(text, { kind: "showPath" });
        expect(path.view).toBe("path");
        expect(path.model.graph).toBe(graphOf(text));
        expect(path.model.layout.size).toBe(4);
        expect(createSession(TRAFFIC_LIGHT_TEXT, "path").view).toBe("path");
    });

    it("refuses edits in the path view, which only shows the model", () => {
        const path = createSession(TRAFFIC_LIGHT_TEXT, "path");
        const action: SessionAction = {
            kind: "edit",
            action: { kind: "deleteNode", id: 0 },
        };
        expect(updateSession(path, action)).toBe(path);
    });

    it("writes the model as text when leaving the path view", () => {
        const path = apply(createSession(TRAFFIC_LIGHT_TEXT, "graph"), { kind: "showPath" });
        const text = apply(path, { kind: "showText" });
        expect(text.view).toBe("text");
        expect(text.text).toBe(TRAFFIC_LIGHT_TEXT);
    });

    it("re-validates after a graph edit, but not after a move", () => {
        const graph = apply(createSession(TRAFFIC_LIGHT_TEXT), { kind: "showGraph" });
        const moved = apply(graph, {
            kind: "edit",
            action: { kind: "moveNode", id: 0, position: { x: 1, y: 1 } },
        });
        expect(moved.analysis).toBe(graph.analysis);

        const added = apply(graph, {
            kind: "edit",
            action: { kind: "addNode", position: { x: 0, y: 0 } },
        });
        expect(added.analysis).toEqual({
            status: "invalid",
            problems: [
                {
                    line: undefined,
                    message: { key: "notTotal", params: { state: "s4" } },
                },
            ],
        });
    });

    it("describes a half-drawn model's problems in the words of the view shown", () => {
        const graph = apply(
            createSession(TRAFFIC_LIGHT_TEXT),
            { kind: "showGraph" },
            { kind: "edit", action: { kind: "setInitial", id: 0, initial: false } },
        );
        const keys = (session: ModelSession) =>
            session.analysis.status === "invalid"
                ? session.analysis.problems.map((p) => p.message.key)
                : [];
        expect(keys(graph)).toEqual(["noInitialStatesGraph"]);
        expect(keys(apply(graph, { kind: "showText" }))).toEqual(["noInitialStates"]);
    });

    it("keeps the user's own text when nothing was edited in the graph", () => {
        const spaced = TRAFFIC_LIGHT_TEXT.replace("0 -> 1", "0   ->   1");
        const session = apply(
            createSession(spaced),
            { kind: "showGraph" },
            { kind: "edit", action: { kind: "moveNode", id: 0, position: { x: 1, y: 1 } } },
            { kind: "showText" },
        );
        expect(session.text).toBe(spaced);
    });

    it("writes the edited model as text, with the new label", () => {
        const session = apply(
            createSession(TRAFFIC_LIGHT_TEXT),
            { kind: "showGraph" },
            { kind: "edit", action: { kind: "setLabel", id: 2, label: "go" } },
            { kind: "showText" },
        );
        expect(session.view).toBe("text");
        expect(session.text).toContain("2 go | false, false, true");
        expect(graphOf(session)?.nodes[2].label).toBe("go");
    });

    it("keeps positions across a round trip through the text view", () => {
        const session = apply(
            createSession(TRAFFIC_LIGHT_TEXT),
            { kind: "showGraph" },
            { kind: "edit", action: { kind: "moveNode", id: 1, position: { x: 7, y: 8 } } },
            { kind: "showText" },
            { kind: "setText", text: TRAFFIC_LIGHT_TEXT.replace("initial:\n0", "initial:\n1") },
            { kind: "showGraph" },
        );
        expect(session.model.layout.get(1)).toEqual({ x: 7, y: 8 });
        expect(session.model.graph.initial).toEqual([1]);
    });
});
