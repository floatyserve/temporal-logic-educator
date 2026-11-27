import i18next, { type TOptions } from "i18next";
import en from "../locales/en.json";

/**
 * Renders keys through the real English locale, so tests of message builders also check that
 * en.json has the key and that every `{{placeholder}}` gets a value.
 */
export function createEnglishTranslator(): (
    key: string,
    params?: Record<string, string>,
) => string {
    const instance = i18next.createInstance();
    void instance.init({
        lng: "en",
        resources: { en: { translation: en } },
        initAsync: false,
        interpolation: { escapeValue: false },
    });
    // Keys arrive as plain strings built at runtime, so the compile-time key typing can't apply.
    const translate = instance.t.bind(instance) as unknown as (
        key: string,
        options: TOptions,
    ) => string;
    return (key, params) => {
        if (!instance.exists(key)) {
            throw new Error(`en.json has no key "${key}"`);
        }
        const text = translate(key, params ?? {});
        if (text.includes("{{")) {
            throw new Error(`"${key}" has an unfilled placeholder: ${text}`);
        }
        return text;
    };
}
