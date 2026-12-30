import { FileText, type LucideIcon, Network, Route } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ModelView } from "../../app/model/session.ts";

const SEGMENT =
    "flex items-center gap-1.5 rounded px-2.5 py-1 focus-visible:outline-2 focus-visible:outline-accent";
const ACTIVE = `${SEGMENT} bg-accent/12 font-medium text-accent`;
const INACTIVE = `${SEGMENT} text-muted hover:text-fg`;
const BLOCKED = `${SEGMENT} cursor-not-allowed text-muted opacity-60`;

const VIEWS: { view: ModelView; icon: LucideIcon }[] = [
    { view: "graph", icon: Network },
    { view: "path", icon: Route },
    { view: "text", icon: FileText },
];

interface ModeToggleProps {
    view: ModelView;
    /**
     * Whether the graph and path views can show the current text; when not, their buttons
     * explain why.
     */
    graphAvailable: boolean;
    onShow: (view: ModelView) => void;
}

/** Switches between the views of the model: the graph, one path through it, and the text. */
export function ModeToggle({ view, graphAvailable, onShow }: ModeToggleProps) {
    const { t } = useTranslation();

    return (
        <div
            role="group"
            aria-label={t("model.mode.label")}
            className="inline-flex rounded-md border border-border bg-surface p-0.5 text-sm"
        >
            {VIEWS.map(({ view: id, icon: Icon }) => {
                const available = id === "text" || graphAvailable;
                return (
                    // aria-disabled instead of disabled: the button stays focusable and shows
                    // its tooltip.
                    <button
                        key={id}
                        type="button"
                        aria-pressed={view === id}
                        aria-disabled={!available}
                        title={available ? undefined : t("model.mode.graphBlocked")}
                        onClick={available ? () => onShow(id) : undefined}
                        className={view === id ? ACTIVE : available ? INACTIVE : BLOCKED}
                    >
                        <Icon aria-hidden="true" className="size-4" />
                        {t(`model.mode.${id}`)}
                    </button>
                );
            })}
        </div>
    );
}
