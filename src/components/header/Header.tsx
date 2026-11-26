import { useTranslation } from "react-i18next";
import { LanguageSelect } from "./LanguageSelect.tsx";
import { ThemeToggle } from "./ThemeToggle.tsx";

/**
 * Info and configuration only. Three columns where both side columns always share the same
 * width, so the app name stays exactly centered whatever the sides contain.
 */
export function Header() {
    const { t } = useTranslation();

    return (
        <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-border bg-surface px-4 py-3">
            {/* Left slot, reserved for links such as a feedback form. */}
            <div className="flex items-center gap-2" />
            <h1 className="text-center text-lg font-semibold tracking-tight">{t("app.title")}</h1>
            <div className="flex items-center justify-end gap-2">
                <ThemeToggle />
                <LanguageSelect />
            </div>
        </header>
    );
}
