import { Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../theme/themeContext.ts";

/** A single button that flips between light and dark; its icon shows the theme it switches to. */
export function ThemeToggle() {
    const { t } = useTranslation();
    const { theme, toggleTheme } = useTheme();
    const label = theme === "dark" ? t("header.theme.toLight") : t("header.theme.toDark");
    const Icon = theme === "dark" ? Sun : Moon;

    return (
        <button
            type="button"
            onClick={toggleTheme}
            aria-label={label}
            title={label}
            className="rounded-md p-2 text-muted transition-colors hover:bg-fg/8 hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
        >
            <Icon className="size-5" aria-hidden="true" />
        </button>
    );
}
