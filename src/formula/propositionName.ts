/** The `PROP` token of grammar/Formula.g4; the two must stay the same. */
const PROPOSITION_NAME = /^[a-zα-ω][a-z0-9_α-ω]*$/;

/**
 * Whether a name can be written as an atomic proposition in a formula. Model variables must
 * pass this, so every variable of a model can be used in a formula.
 *
 * @param name - A candidate variable name.
 * @returns `true` if the formula grammar reads `name` as a single proposition.
 */
export function isPropositionName(name: string): boolean {
    return PROPOSITION_NAME.test(name);
}
