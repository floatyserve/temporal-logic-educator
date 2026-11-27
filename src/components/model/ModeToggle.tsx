import { FileText, Network } from "lucide-react";
import { useTranslation } from "react-i18next";

const SEGMENT =
    "flex items-center gap-1.5 rounded px-2.5 py-1 focus-visible:outline-2 focus-visible:outline-accent";

/**
 * Switches between the graph builder and the text form of the model. Only the text form
 * exists so far: Graph is shown but unavailable, with a tooltip saying so.
 */
export function ModeToggle() {
    const { t } = useTranslation();

    return (
        <div
            role="group"
            aria-label={t("model.mode.label")}
            className="inline-flex rounded-md border border-border bg-surface p-0.5 text-sm"
        >
            {/* aria-disabled instead of disabled: the button stays focusable and shows its tooltip. */}
            <button
                type="button"
                aria-disabled="true"
                title={t("model.mode.graphComingSoon")}
                className={`${SEGMENT} text-muted opacity-60`}
            >
                <Network aria-hidden="true" className="size-4" />
                {t("model.mode.graph")}
            </button>
            <button
                type="button"
                aria-pressed="true"
                className={`${SEGMENT} bg-accent/12 font-medium text-accent`}
            >
                <FileText aria-hidden="true" className="size-4" />
                {t("model.mode.text")}
            </button>
        </div>
    );
}
