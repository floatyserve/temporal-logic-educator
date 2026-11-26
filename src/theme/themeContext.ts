import { createContext, useContext } from "react";

export type Theme = "light" | "dark";

/** The inline script in index.html reads the same key before the app loads; keep both in sync. */
export const THEME_STORAGE_KEY = "tle.theme";

export interface ThemeContextValue {
    theme: Theme;
    toggleTheme: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
    const value = useContext(ThemeContext);
    if (value === null) {
        throw new Error("useTheme must be used inside <ThemeProvider>");
    }
    return value;
}
