import { useReducer, useState } from "react";
import type { ShownResult } from "./app/check.ts";
import { TRAFFIC_LIGHT_TEXT } from "./app/model/examples";
import { createSession, updateSession } from "./app/model/session.ts";
import { FormulaArea } from "./components/formula/FormulaArea.tsx";
import { Header } from "./components/header/Header.tsx";
import { ModelArea } from "./components/model/ModelArea.tsx";
import { ThemeProvider } from "./theme/ThemeProvider.tsx";

export default function App() {
    // The session keeps the validated model; its graph object changes only when the model does.
    // The app opens in the graph view with the example, so a model can be drawn first.
    const [session, dispatch] = useReducer(updateSession, TRAFFIC_LIGHT_TEXT, (text) =>
        createSession(text, "graph"),
    );
    const { analysis } = session;
    const graph = analysis.status === "valid" ? analysis.graph : null;

    // The last check result, shared by the result panel and the graph. It is shown only while the
    // model is the one it was computed on; the formula area clears it when the formula changes.
    const [result, setResult] = useState<ShownResult | null>(null);
    const shownResult = result !== null && result.graph === graph ? result : null;

    return (
        <ThemeProvider>
            <div className="min-h-screen bg-bg text-fg">
                <Header />
                <main className="mx-auto grid max-w-7xl gap-8 p-6 lg:grid-cols-[2fr_1fr]">
                    <ModelArea
                        session={session}
                        dispatch={dispatch}
                        satisfying={shownResult?.outcome.satisfying ?? null}
                    />
                    <FormulaArea graph={graph} result={shownResult} onResult={setResult} />
                </main>
            </div>
        </ThemeProvider>
    );
}
