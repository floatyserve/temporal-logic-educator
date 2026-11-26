import { describe, expect, it } from "vitest";
import { DEFAULT_LANGUAGE, LANGUAGES, resources } from "./resources.ts";

/** All keys of a nested translation object, as dotted paths. */
function keyPaths(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) {
        return [prefix];
    }
    return Object.entries(value).flatMap(([key, child]) =>
        keyPaths(child, prefix === "" ? key : `${prefix}.${key}`),
    );
}

describe("locale files", () => {
    it("include the default language", () => {
        expect(resources[DEFAULT_LANGUAGE]).toBeDefined();
    });

    it("all have exactly the keys of en.json", () => {
        const reference = keyPaths(resources[DEFAULT_LANGUAGE]!.translation).sort();
        for (const [code, { translation }] of Object.entries(resources)) {
            expect(keyPaths(translation).sort(), `locale ${code}`).toEqual(reference);
        }
    });

    it("each name their language", () => {
        for (const { code, name } of LANGUAGES) {
            expect(name.trim(), `locale ${code}`).not.toBe("");
        }
    });
});
