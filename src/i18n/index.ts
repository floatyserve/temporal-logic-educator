import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { DEFAULT_LANGUAGE, LANGUAGES, resources } from "./resources.ts";

export const LANGUAGE_STORAGE_KEY = "tle.language";

function isAvailable(code: string): boolean {
    return LANGUAGES.some((language) => language.code === code);
}

/** The stored choice, else the first browser language we have, else English. */
function initialLanguage(): string {
    try {
        const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (stored !== null && isAvailable(stored)) {
            return stored;
        }
    } catch {
        // Storage can be blocked (privacy settings); fall through to the browser language.
    }

    for (const tag of navigator.languages) {
        const code = tag.split("-")[0]!.toLowerCase();
        if (isAvailable(code)) {
            return code;
        }
    }
    return DEFAULT_LANGUAGE;
}

// Registered before init, so it also runs for the initial language.
i18n.on("languageChanged", (code) => {
    document.documentElement.lang = code;
    document.title = i18n.t("app.title");
});

void i18n.use(initReactI18next).init({
    resources,
    lng: initialLanguage(),
    fallbackLng: DEFAULT_LANGUAGE,
    initAsync: false,
    // React escapes rendered text already.
    interpolation: { escapeValue: false },
});

export function changeLanguage(code: string): void {
    void i18n.changeLanguage(code);
    try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    } catch {
        // Not remembered across reloads, but the switch itself still works.
    }
}
