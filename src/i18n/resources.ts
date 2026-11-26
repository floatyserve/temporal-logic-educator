import type en from "../locales/en.json";

/** The shape every locale file must have; en.json is the reference. */
export type Translation = typeof en;

export const DEFAULT_LANGUAGE = "en";

const modules = import.meta.glob<{ default: Translation }>("../locales/*.json", { eager: true });

function languageCode(path: string): string {
    return path.slice(path.lastIndexOf("/") + 1, -".json".length);
}

export const resources: Record<string, { translation: Translation }> = Object.fromEntries(
    Object.entries(modules).map(([path, module]) => [
        languageCode(path),
        { translation: module.default },
    ]),
);

export interface Language {
    code: string;
    /** The language's own name for itself, from its `meta.languageName` key. */
    name: string;
}

export const LANGUAGES: readonly Language[] = Object.entries(resources)
    .map(([code, { translation }]) => ({ code, name: translation.meta.languageName }))
    .sort((a, b) => a.name.localeCompare(b.name));
