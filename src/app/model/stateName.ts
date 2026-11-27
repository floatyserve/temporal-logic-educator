import type { Node } from "../../types";

/**
 * How a state is named in messages whose error knows only its id. The text format has no
 * labels yet, so the parser names every node "s" + id; this keeps messages consistent with it.
 */
export function stateName(id: Node["id"]): string {
    return `s${id}`;
}
