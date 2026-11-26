import { FormulaArea } from "./components/formula/FormulaArea.tsx";
import { Header } from "./components/header/Header.tsx";
import { ThemeProvider } from "./theme/ThemeProvider.tsx";

export default function App() {
    return (
        <ThemeProvider>
            <div className="min-h-screen bg-bg text-fg">
                <Header />
                <main className="mx-auto max-w-3xl p-6">
                    <FormulaArea onCheck={null} />
                </main>
            </div>
        </ThemeProvider>
    );
}
