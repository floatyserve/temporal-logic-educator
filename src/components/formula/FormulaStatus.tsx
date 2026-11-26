import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";
import type { FormulaAnalysis } from "../../app/formula/analysis.ts";
import { LOGICS, type LogicId } from "../../logics.ts";

interface FormulaStatusProps {
    logic: LogicId;
    analysis: FormulaAnalysis;
    /** Why a valid formula still cannot be checked, if it cannot. */
    checkBlocker: string | null;
    /** The translated syntax error, or `null` while it should not be shown yet. */
    errorMessage: string | null;
}

/** Sized to the 20px line of text-sm and aligned with its first line when the text wraps. */
const STATUS_ICON = "mt-0.5 size-4 shrink-0";

/** Elements the translations may use as tags, e.g. "<code>\neg</code>". */
const INLINE_ELEMENTS = {
    code: <code className="font-mono" />,
    kbd: <kbd className="font-mono" />,
};

/**
 * One line under the input: a hint, the syntax error, or confirmation that the formula is
 * valid. The line is a single persistent polite live region, so screen readers announce its
 * new text once the user pauses instead of interrupting on every keystroke.
 */
export function FormulaStatus(props: FormulaStatusProps) {
    const { t } = useTranslation();

    return (
        <div aria-live="polite" className="min-h-5 text-sm">
            {statusContent(props, t)}
        </div>
    );
}

function statusContent(
    { logic, analysis, checkBlocker, errorMessage }: FormulaStatusProps,
    t: ReturnType<typeof useTranslation>["t"],
): ReactNode {
    switch (analysis.status) {
        case "empty":
            return (
                <p className="text-muted">
                    <Trans i18nKey="formula.status.emptyHint" components={INLINE_ELEMENTS} />
                </p>
            );
        case "typingCommand":
            return (
                <p className="text-muted">
                    <Trans
                        i18nKey="formula.status.typingCommand"
                        values={{ command: analysis.command }}
                        components={INLINE_ELEMENTS}
                    />
                </p>
            );
        case "invalid":
            return errorMessage !== null ? (
                <p className="flex items-start gap-1.5 text-error">
                    <X aria-hidden="true" className={STATUS_ICON} />
                    <span>{errorMessage}</span>
                </p>
            ) : null;
        case "valid":
            return (
                <p className="flex items-start gap-1.5">
                    <Check aria-hidden="true" className={`${STATUS_ICON} text-ok`} />
                    <span>
                        <span className="text-ok">
                            {t("formula.status.valid", { logic: LOGICS[logic].label })}
                        </span>
                        {checkBlocker !== null && (
                            <span className="text-muted"> · {checkBlocker}</span>
                        )}
                    </span>
                </p>
            );
    }
}
