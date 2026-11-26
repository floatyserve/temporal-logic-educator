import type { ReactNode } from "react";
import type { FormulaAnalysis } from "../../app/formula/analysis.ts";
import { LOGICS, type LogicId } from "../../logics.ts";

interface FormulaStatusProps {
    logic: LogicId;
    analysis: FormulaAnalysis;
    /** Why a valid formula still cannot be checked, if it cannot. */
    checkBlocker: string | null;
    /** Whether a syntax error message may be shown yet (the underline is always shown). */
    showErrorMessage: boolean;
}

/**
 * One line under the input: a hint, the syntax error, or confirmation that the formula is
 * valid. The line is a single persistent polite live region, so screen readers announce its
 * new text once the user pauses instead of interrupting on every keystroke.
 */
export function FormulaStatus(props: FormulaStatusProps) {
    return (
        <div aria-live="polite" className="min-h-5 text-sm">
            {statusContent(props)}
        </div>
    );
}

function statusContent({
    logic,
    analysis,
    checkBlocker,
    showErrorMessage,
}: FormulaStatusProps): ReactNode {
    switch (analysis.status) {
        case "empty":
            return (
                <p className="text-muted">
                    Type <kbd className="font-mono">\</kbd> for symbols, for example{" "}
                    <code className="font-mono">\neg</code> → ¬,{" "}
                    <code className="font-mono">\land</code> → ∧,{" "}
                    <code className="font-mono">\implies</code> → ⇒.
                </p>
            );
        case "typingCommand":
            return (
                <p className="text-muted">
                    Pick a symbol from the list, or finish{" "}
                    <code className="font-mono">{analysis.command}</code> and type a space.
                </p>
            );
        case "invalid":
            return showErrorMessage ? (
                <p className="text-error">✗ {analysis.problem.message}</p>
            ) : null;
        case "valid":
            return (
                <p>
                    <span className="text-ok">✓ Valid {LOGICS[logic].label} formula</span>
                    {checkBlocker !== null && <span className="text-muted"> · {checkBlocker}</span>}
                </p>
            );
    }
}
