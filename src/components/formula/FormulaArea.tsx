import type { TOptions } from "i18next";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { runCheck, type ShownResult } from "../../app/check.ts";
import { analyzeFormula } from "../../app/formula/analysis.ts";
import { ERROR_MESSAGE_DELAY_MS } from "../../app/timing.ts";
import { useSettledValue } from "../../hooks/useSettledValue.ts";
import { LOGICS, type LogicId } from "../../logics.ts";
import type { Graph } from "../../types";
import { FormulaBar } from "./FormulaBar.tsx";
import { FormulaStatus } from "./FormulaStatus.tsx";
import { ResultPanel } from "./ResultPanel.tsx";

interface FormulaAreaProps {
    /** The model to check against, or `null` while it has problems. */
    graph: Graph | null;
    /**
     * The last result, held by the app so the graph can show it too; `null` when there is none
     * or the model changed since. This component clears it when the logic or the formula changes.
     */
    result: ShownResult | null;
    onResult: (result: ShownResult | null) => void;
}

/**
 * The formula side of the screen. Holds the logic and the text, parses on every change
 * (strict mode: only the selected logic's grammar rule is used), and shows the result of Check.
 */
export function FormulaArea({ graph, result, onResult }: FormulaAreaProps) {
    const { t } = useTranslation();
    const { t: tError } = useTranslation(undefined, { keyPrefix: "formula.error" });
    const [logic, setLogic] = useState<LogicId>("ltl");
    const [text, setText] = useState("");

    const analysis = useMemo(() => analyzeFormula(logic, text), [logic, text]);
    const problem = useMemo(() => {
        if (analysis.status !== "invalid") {
            return null;
        }
        const { from, to, message } = analysis.problem;
        return { from, to, message: tError(message.key, (message.params ?? {}) as TOptions) };
    }, [analysis, tError]);

    const checkBlocker =
        LOGICS[logic].check === null
            ? t("formula.status.checkerMissing", { logic: LOGICS[logic].label })
            : graph === null
              ? t("formula.status.modelInvalid")
              : null;
    const canCheck = analysis.status === "valid" && checkBlocker === null;

    // The underline is live, but the error message waits until the user pauses typing, so
    // an unfinished formula like "p ∧" doesn't flash red on every keystroke. Pressing Enter
    // shows it immediately.
    const textSettled = useSettledValue(text, ERROR_MESSAGE_DELAY_MS) === text;
    const [submittedText, setSubmittedText] = useState<string | null>(null);
    const showErrorMessage = textSettled || submittedText === text;

    // A result belongs to the logic and formula it was computed from, so changing either clears
    // it; the app hides it when the model changes.
    const changeLogic = (next: LogicId) => {
        setLogic(next);
        onResult(null);
    };
    const changeText = (next: string) => {
        setText(next);
        onResult(null);
    };

    const check = () => {
        setSubmittedText(text);
        if (!canCheck || analysis.status !== "valid" || graph === null) {
            return;
        }
        const outcome = runCheck(logic, graph, analysis.formula);
        if (outcome !== null) {
            onResult({ graph, logic, text, outcome });
        }
    };

    return (
        <div className="flex min-w-0 flex-col gap-6">
            <section aria-labelledby="formula-heading" className="flex flex-col gap-2">
                <h2
                    id="formula-heading"
                    className="text-sm font-semibold tracking-wide text-muted uppercase"
                >
                    {t("formula.heading")}
                </h2>
                <FormulaBar
                    logic={logic}
                    onLogicChange={changeLogic}
                    text={text}
                    onTextChange={changeText}
                    problem={problem}
                    canCheck={canCheck}
                    onCheck={check}
                />
                <FormulaStatus
                    logic={logic}
                    analysis={analysis}
                    checkBlocker={checkBlocker}
                    errorMessage={showErrorMessage ? (problem?.message ?? null) : null}
                />
            </section>
            <ResultPanel result={result} />
        </div>
    );
}
