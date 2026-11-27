import { useMemo, useState } from "react";
import { analyzeModel } from "./app/model/analysis.ts";
import { TRAFFIC_LIGHT_TEXT } from "./app/model/examples";
import { FormulaArea } from "./components/formula/FormulaArea.tsx";
import { Header } from "./components/header/Header.tsx";
import { ModelArea } from "./components/model/ModelArea.tsx";
import { ThemeProvider } from "./theme/ThemeProvider.tsx";

export default function App() {
    const [modelText, setModelText] = useState(TRAFFIC_LIGHT_TEXT);
    // Memoized on the text, so the graph object changes only when the model does; a check
    // result remembers the graph it was computed on and hides itself once that changes.
    const model = useMemo(() => analyzeModel(modelText), [modelText]);

    return (
        <ThemeProvider>
            <div className="min-h-screen bg-bg text-fg">
                <Header />
                <main className="mx-auto grid max-w-7xl gap-8 p-6 lg:grid-cols-[3fr_2fr]">
                    <ModelArea text={modelText} onTextChange={setModelText} analysis={model} />
                    <FormulaArea graph={model.status === "valid" ? model.graph : null} />
                </main>
            </div>
        </ThemeProvider>
    );
}
