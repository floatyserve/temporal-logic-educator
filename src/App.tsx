import { FormulaArea } from "./components/formula/FormulaArea.tsx";

export default function App() {
    return (
        <div className="min-h-screen bg-bg text-fg">
            <main className="mx-auto max-w-3xl p-6">
                <FormulaArea onCheck={null} />
            </main>
        </div>
    );
}
