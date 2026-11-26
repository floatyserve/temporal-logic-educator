import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { changeLanguage } from "../../i18n";
import { LANGUAGES } from "../../i18n/resources.ts";

/** Lists every locale file in src/locales; shown even while English is the only one. */
export function LanguageSelect() {
    const { t, i18n } = useTranslation();

    return (
        <div className="relative">
            <select
                aria-label={t("header.language")}
                title={t("header.language")}
                value={i18n.resolvedLanguage}
                onChange={(event) => changeLanguage(event.target.value)}
                className="cursor-pointer appearance-none rounded-md border border-border bg-surface py-1.5 pr-7 pl-2.5 text-sm text-fg transition-colors hover:border-muted focus-visible:outline-2 focus-visible:outline-accent"
            >
                {LANGUAGES.map(({ code, name }) => (
                    <option key={code} value={code}>
                        {name}
                    </option>
                ))}
            </select>
            <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted"
            />
        </div>
    );
}
