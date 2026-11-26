import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { type Theme, ThemeContext, THEME_STORAGE_KEY } from "./themeContext.ts";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemTheme(): Theme {
    return matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function storedTheme(): Theme | null {
    try {
        const value = localStorage.getItem(THEME_STORAGE_KEY);
        return value === "light" || value === "dark" ? value : null;
    } catch {
        return null;
    }
}

/**
 * Follows the operating system's theme until the user picks one with the toggle; that
 * choice is remembered. The theme is applied as the `dark` class on <html>, which switches
 * the CSS variables in src/theme/tokens.css.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
    const [chosen, setChosen] = useState<Theme | null>(storedTheme);
    const [system, setSystem] = useState<Theme>(systemTheme);
    const theme = chosen ?? system;

    useEffect(() => {
        const query = matchMedia(DARK_QUERY);
        const update = () => setSystem(query.matches ? "dark" : "light");
        query.addEventListener("change", update);
        return () => query.removeEventListener("change", update);
    }, []);

    // Layout effect: the class must change before the browser paints the next frame.
    // Transitions are suspended for that frame, or elements with hover/focus transitions
    // would fade into the new colors while the rest of the page switches at once.
    useLayoutEffect(() => {
        const root = document.documentElement;
        root.classList.add("theme-switching");
        root.classList.toggle("dark", theme === "dark");
        void document.body.offsetHeight; // apply the new colors while transitions are off
        const frame = requestAnimationFrame(() => root.classList.remove("theme-switching"));
        return () => {
            cancelAnimationFrame(frame);
            root.classList.remove("theme-switching");
        };
    }, [theme]);

    const toggleTheme = useCallback(() => {
        const next: Theme = theme === "dark" ? "light" : "dark";
        setChosen(next);
        try {
            localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
            // Not remembered across reloads, but the switch itself still works.
        }
    }, [theme]);

    const value = useMemo(() => ({ theme, toggleTheme }), [theme, toggleTheme]);

    return <ThemeContext value={value}>{children}</ThemeContext>;
}
