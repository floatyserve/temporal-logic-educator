import { Check, CircleCheck, CircleX, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { CheckResult } from "../../app/check.ts";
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
 * The outcome of the last Check: the verdict M ⊨ φ and, per state, whether φ holds there.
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
    const { t } = useTranslation();
    const initial = new Set(graph.initial);
    const VerdictIcon = outcome.holds ? CircleCheck : CircleX;

    return (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4">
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
                    {outcome.holds ? t("result.holdsExplained") : t("result.failsExplained")}
                </p>
            </div>
            <div>
                <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                    {t("result.states")}
                </h3>
                <ul className="divide-y divide-border text-sm">
                    {graph.nodes.map((node) => {
                        const satisfies = outcome.satisfying.has(node.id);
                        const Icon = satisfies ? Check : X;
                        return (
                            <li key={node.id} className="flex items-center justify-between py-1.5">
                                <span className="flex items-center gap-2">
                                    <span className="font-mono">{node.label}</span>
                                    {initial.has(node.id) && (
                                        <span className="rounded bg-accent/12 px-1.5 text-xs text-accent">
                                            {t("result.initial")}
                                        </span>
                                    )}
                                </span>
                                <span
                                    className={`flex items-center gap-1 ${satisfies ? "text-ok" : "text-error"}`}
                                >
                                    <Icon aria-hidden="true" className="size-4" />
                                    {satisfies ? t("result.stateHolds") : t("result.stateFails")}
                                </span>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}
