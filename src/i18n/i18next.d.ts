import "i18next";
import type { Translation } from "./resources.ts";

// Makes `t("some.key")` type-checked against en.json: a misspelled key is a compile error.
declare module "i18next" {
    interface CustomTypeOptions {
        defaultNS: "translation";
        resources: { translation: Translation };
    }
}
