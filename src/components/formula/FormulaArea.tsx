import { useMemo, useState } from "react";
import { analyzeFormula } from "../../app/formula/analysis.ts";
import { useSettledValue } from "../../hooks/useSettledValue.ts";
import { LOGICS, type LogicId } from "../../logics.ts";
import type { Formula } from "../../types";
import { FormulaBar } from "./FormulaBar.tsx";
import { FormulaStatus } from "./FormulaStatus.tsx";

/** How long the text must stay unchanged before a syntax error message is shown. */
const ERROR_MESSAGE_DELAY_MS = 500;

interface FormulaAreaProps {
    /** Runs the check; `null` while there is no model to check against. */
    onCheck: ((logic: LogicId, formula: Formula) => void) | null;
}

/**
 * The formula side of the screen. Holds the logic and the text, and parses on every change
 * (strict mode: only the selected logic's grammar rule is used).
 */
export function FormulaArea({ onCheck }: FormulaAreaProps) {
    const [logic, setLogic] = useState<LogicId>("ltl");
    const [text, setText] = useState("");

    const analysis = useMemo(() => analyzeFormula(logic, text), [logic, text]);
    const problem = analysis.status === "invalid" ? analysis.problem : null;

    const checkBlocker =
        LOGICS[logic].check === null
            ? `checking ${LOGICS[logic].label} is not available yet`
            : onCheck === null
              ? "build a model to check it against"
              : null;
    const canCheck = analysis.status === "valid" && checkBlocker === null;

    // The underline is live, but the error message waits until the user pauses typing, so
    // an unfinished formula like "p ∧" doesn't flash red on every keystroke. Pressing Enter
    // shows it immediately.
    const textSettled = useSettledValue(text, ERROR_MESSAGE_DELAY_MS) === text;
    const [submittedText, setSubmittedText] = useState<string | null>(null);
    const showErrorMessage = textSettled || submittedText === text;

    const check = () => {
        setSubmittedText(text);
        if (canCheck && analysis.status === "valid") {
            onCheck?.(logic, analysis.formula);
        }
    };

    return (
        <section aria-labelledby="formula-heading" className="flex flex-col gap-2">
            <h2
                id="formula-heading"
                className="text-sm font-semibold tracking-wide text-muted uppercase"
            >
                Formula
            </h2>
            <FormulaBar
                logic={logic}
                onLogicChange={setLogic}
                text={text}
                onTextChange={setText}
                problem={problem}
                canCheck={canCheck}
                onCheck={check}
            />
            <FormulaStatus
                logic={logic}
                analysis={analysis}
                checkBlocker={checkBlocker}
                showErrorMessage={showErrorMessage}
            />
        </section>
    );
}
