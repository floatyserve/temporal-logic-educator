const STATE_LABEL = /^\p{L}[\p{L}\p{N}_]*$/u;

/**
 * Whether a string can be a state's label: a letter, then letters, digits or `_`. A label is
 * one word, so the text format can write it between the state's id and `|`.
 *
 * @param label - A candidate label.
 * @returns `true` if `label` is a valid state label.
 */
export function isStateLabel(label: string): boolean {
    return STATE_LABEL.test(label);
}

/**
 * The label a state gets when none is given.
 *
 * @param id - The state's id.
 * @returns `"s" + id`.
 */
export function defaultLabel(id: number): string {
    return `s${id}`;
}
