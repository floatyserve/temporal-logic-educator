import type { TOptions } from "i18next";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { ModelAnalysis } from "../../app/model/analysis.ts";
import { ERROR_MESSAGE_DELAY_MS } from "../../app/timing.ts";
import { useSettledValue } from "../../hooks/useSettledValue.ts";
import { ModelStatus } from "./ModelStatus.tsx";
import { ModelTextEditor } from "./ModelTextEditor.tsx";
import { ModeToggle } from "./ModeToggle.tsx";

interface ModelAreaProps {
    text: string;
    onTextChange: (text: string) => void;
    analysis: ModelAnalysis;
}

/** The model side of the screen: for now only its text form, with live validation. */
export function ModelArea({ text, onTextChange, analysis }: ModelAreaProps) {
    const { t } = useTranslation();
    const { t: tIssue } = useTranslation(undefined, { keyPrefix: "model.issue" });

    const problems = useMemo(
        () =>
            analysis.status === "valid"
                ? []
                : analysis.problems.map(({ line, message }) => ({
                      line,
                      // Params are plain strings; i18next's key-specific option types can't
                      // be inferred from a key chosen at runtime.
                      message: tIssue(message.key, (message.params ?? {}) as TOptions),
                  })),
        [analysis, tIssue],
    );
    const lineProblems = useMemo(
        () =>
            problems.flatMap(({ line, message }) =>
                line === undefined ? [] : [{ line, message }],
            ),
        [problems],
    );

    // Underlines are live; the list waits until the user pauses typing.
    const textSettled = useSettledValue(text, ERROR_MESSAGE_DELAY_MS) === text;

    return (
        <section aria-labelledby="model-heading" className="flex min-w-0 flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
                <h2
                    id="model-heading"
                    className="text-sm font-semibold tracking-wide text-muted uppercase"
                >
                    {t("model.heading")}
                </h2>
                <ModeToggle />
            </div>
            <div className="h-[28rem] overflow-hidden rounded-lg border border-border bg-surface transition focus-within:ring-3 focus-within:ring-accent/20">
                <ModelTextEditor
                    value={text}
                    onChange={onTextChange}
                    problems={lineProblems}
                    ariaLabel={t("model.editorLabel")}
                />
            </div>
            <ModelStatus
                graph={analysis.status === "valid" ? analysis.graph : null}
                problems={textSettled ? problems : null}
            />
        </section>
    );
}
