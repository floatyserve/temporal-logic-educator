import { Check, CircleCheck, CircleX, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CheckResult } from "../../app/check.ts";
import { type StateResult, summarizeResult } from "../../app/resultSummary.ts";
import { LOGICS, type LogicId } from "../../logics.ts";
import type { Graph } from "../../types";

/** A result together with everything it was computed from. */
export interface ShownResult {
    graph: Graph;
    logic: LogicId;
    text: string;
    outcome: CheckResult;
}

/**
 * The outcome of the last Check: the verdict M ⊨ φ, which initial states decide it, and,
 * per state, whether φ holds there. Only the initial states decide the verdict, so they
 * are listed first; the other states are greyed out, since they are shown only for learning.
 * `result` is `null` when nothing has been checked since the last change.
 */
export function ResultPanel({ result }: { result: ShownResult | null }) {
    const { t } = useTranslation();

    return (
        <section aria-labelledby="result-heading" className="flex flex-col gap-2">
            <h2
                id="result-heading"
                className="text-sm font-semibold tracking-wide text-muted uppercase"
            >
                {t("result.heading")}
            </h2>
            <div aria-live="polite">
                {result === null ? (
                    <p className="text-sm text-muted">{t("result.hint")}</p>
                ) : (
                    <ResultDetails result={result} />
                )}
            </div>
        </section>
    );
}

function ResultDetails({ result: { graph, logic, text, outcome } }: { result: ShownResult }) {
    const { t, i18n } = useTranslation();
    const { initialStates, otherStates, deciding } = summarizeResult(graph, outcome);
    const VerdictIcon = outcome.holds ? CircleCheck : CircleX;

    const states = new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(
        deciding.map((s) => s.label),
    );
    const params = { count: deciding.length, states };

    return (
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
            <div className="flex flex-col gap-1">
                <p
                    className={`flex items-center gap-2 text-lg font-semibold ${outcome.holds ? "text-ok" : "text-error"}`}
                >
                    <VerdictIcon aria-hidden="true" className="size-5 shrink-0" />
                    {outcome.holds ? t("result.holds") : t("result.fails")}
                </p>
                <p className="font-mono break-words">
                    M {outcome.holds ? "⊨" : "⊭"} {text}
                    <span className="ml-2 font-sans text-xs text-muted">{LOGICS[logic].label}</span>
                </p>
                <p className="text-sm text-muted">
                    {outcome.holds ? t("result.holdsIn", params) : t("result.failsIn", params)}
                </p>
            </div>
            <StateGroup
                heading={t("result.initialStates")}
                note={t("result.initialStatesNote")}
                states={initialStates}
            />
            {otherStates.length > 0 && (
                <StateGroup
                    heading={t("result.otherStates")}
                    note={t("result.otherStatesNote")}
                    states={otherStates}
                    muted
                />
            )}
        </div>
    );
}

interface StateGroupProps {
    heading: string;
    note: string;
    states: StateResult[];
    /** Grey instead of green/red, for states that don't affect the verdict. */
    muted?: boolean;
}

function StateGroup({ heading, note, states, muted = false }: StateGroupProps) {
    const { t } = useTranslation();

    return (
        <div>
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{heading}</h3>
            <p className="mb-1 text-xs text-muted">{note}</p>
            <ul className={`divide-y divide-border text-sm ${muted ? "text-muted" : ""}`}>
                {states.map(({ id, label, satisfies }) => {
                    const Icon = satisfies ? Check : X;
                    const color = muted ? "" : satisfies ? "text-ok" : "text-error";
                    return (
                        <li key={id} className="flex items-center justify-between py-1.5">
                            <span className="font-mono">{label}</span>
                            <span className={`flex items-center gap-1 ${color}`}>
                                <Icon aria-hidden="true" className="size-4" />
                                {satisfies ? t("result.stateHolds") : t("result.stateFails")}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
