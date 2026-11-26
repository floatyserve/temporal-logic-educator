import { useTranslation } from "react-i18next";
import type { LogicId } from "../../logics.ts";
import { type EditorProblem, FormulaEditor } from "./FormulaEditor.tsx";
import { LogicChip } from "./LogicChip.tsx";

interface FormulaBarProps {
    logic: LogicId;
    onLogicChange: (logic: LogicId) => void;
    text: string;
    onTextChange: (text: string) => void;
    problem: EditorProblem | null;
    /** Enables the Check button. */
    canCheck: boolean;
    /** Called by the button and by Enter; Enter calls it even when `canCheck` is false. */
    onCheck: () => void;
}

/** The logic chip, the formula editor and the Check button, laid out as one input bar. */
export function FormulaBar({
    logic,
    onLogicChange,
    text,
    onTextChange,
    problem,
    canCheck,
    onCheck,
}: FormulaBarProps) {
    const { t } = useTranslation();

    return (
        <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center rounded-lg border border-border bg-surface pl-1.5 transition focus-within:ring-3 focus-within:ring-accent/20">
                <LogicChip value={logic} onChange={onLogicChange} />
                <FormulaEditor
                    value={text}
                    onChange={onTextChange}
                    onSubmit={onCheck}
                    problem={problem}
                    placeholder={t("formula.placeholder")}
                    ariaLabel={t("formula.editorLabel")}
                />
            </div>
            <button
                type="button"
                onClick={onCheck}
                disabled={!canCheck}
                className="shrink-0 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-fg transition hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
                {t("formula.check")}
            </button>
        </div>
    );
}
