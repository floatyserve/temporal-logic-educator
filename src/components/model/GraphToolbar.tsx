import { FilePlus, Magnet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { type Tool, TOOLS } from "./tools.ts";

const BUTTON =
    "rounded p-1.5 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-40";

interface GraphToolbarProps {
    tool: Tool;
    onToolChange: (tool: Tool) => void;
    autoLayout: boolean;
    onAutoLayoutChange: (on: boolean) => void;
    /** Starts a new, empty model; `null` while the model is already empty. */
    onNewModel: (() => void) | null;
}

/**
 * The graph editor's tools, the Auto layout switch and the New model button, floating in the
 * canvas' top-left corner.
 */
export function GraphToolbar({
    tool,
    onToolChange,
    autoLayout,
    onAutoLayoutChange,
    onNewModel,
}: GraphToolbarProps) {
    const { t } = useTranslation();

    return (
        <div
            role="toolbar"
            aria-label={t("model.tools.label")}
            className="absolute top-2 left-2 flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 text-muted shadow-sm"
        >
            {TOOLS.map(({ tool: id, icon: Icon, key }) => {
                const label = t(`model.tools.${id}`, { key: key.toUpperCase() });
                const active = id === tool;
                return (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={active}
                        title={label}
                        aria-label={label}
                        onClick={() => onToolChange(id)}
                        className={`${BUTTON} ${active ? "bg-accent/12 text-accent" : "hover:text-fg"}`}
                    >
                        <Icon aria-hidden="true" className="size-4" />
                    </button>
                );
            })}
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
            <button
                type="button"
                aria-pressed={autoLayout}
                title={t("model.tools.autoLayout")}
                aria-label={t("model.tools.autoLayout")}
                onClick={() => onAutoLayoutChange(!autoLayout)}
                className={`${BUTTON} ${autoLayout ? "bg-accent/12 text-accent" : "hover:text-fg"}`}
            >
                <Magnet aria-hidden="true" className="size-4" />
            </button>
            <button
                type="button"
                title={t("model.tools.newModel")}
                aria-label={t("model.tools.newModel")}
                disabled={onNewModel === null}
                onClick={onNewModel ?? undefined}
                className={`${BUTTON} hover:text-fg`}
            >
                <FilePlus aria-hidden="true" className="size-4" />
            </button>
        </div>
    );
}
