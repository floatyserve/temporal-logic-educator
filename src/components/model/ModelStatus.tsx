import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Graph } from "../../types";

/** A model problem with its message already translated. */
export interface ShownProblem {
    line?: number;
    message: string;
}

interface ModelStatusProps {
    /** The parsed model, or `null` while it has problems. */
    graph: Graph | null;
    /** The problems to list, or `null` while they should not be shown yet. */
    problems: readonly ShownProblem[] | null;
}

const ICON = "mt-0.5 size-4 shrink-0";

/**
 * The lines under the model editor: a short summary of a valid model, or its problems. Like
 * the formula status, it is one persistent polite live region.
 */
export function ModelStatus({ graph, problems }: ModelStatusProps) {
    const { t } = useTranslation();

    return (
        <div aria-live="polite" className="min-h-5 text-sm">
            {graph !== null ? (
                <p className="flex items-start gap-1.5 text-ok">
                    <Check aria-hidden="true" className={ICON} />
                    {t("model.status.valid", {
                        states: graph.nodes.length,
                        transitions: graph.edges.length,
                    })}
                </p>
            ) : (
                problems !== null && (
                    <ul className="flex flex-col gap-1 text-error">
                        {problems.map(({ line, message }, index) => (
                            <li key={index} className="flex items-start gap-1.5">
                                <X aria-hidden="true" className={ICON} />
                                <span>
                                    {line !== undefined && (
                                        <span className="font-medium">
                                            {t("model.line", { line })}:{" "}
                                        </span>
                                    )}
                                    {message}
                                </span>
                            </li>
                        ))}
                    </ul>
                )
            )}
        </div>
    );
}
