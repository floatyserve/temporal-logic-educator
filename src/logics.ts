import * as ctl from "./ctl";
import * as ctlStar from "./ctlStar";
import { type FormulaParseResult, parseCtl, parseCtlStar, parseLtl } from "./formula";
import * as ltl from "./ltl";
import type { Formula, Graph, Node } from "./types";

export type LogicId = "ltl" | "ctl" | "ctlStar";

export interface LogicDefinition {
    /** Display name; logic names are the same in every language, so they are not translated */
    label: string;
    parse: (input: string) => FormulaParseResult;
    /** States where the formula holds, or `null` while the logic has no checker yet */
    check: ((graph: Graph, formula: Formula) => Set<Node["id"]>) | null;
}

/**
 * The single place that knows which logics exist. Components only look entries up here.
 */
export const LOGICS: Readonly<Record<LogicId, LogicDefinition>> = {
    ltl: { label: "LTL", parse: parseLtl, check: ltl.satisfyingStates },
    ctl: { label: "CTL", parse: parseCtl, check: ctl.satisfyingStates },
    ctlStar: { label: "CTL*", parse: parseCtlStar, check: ctlStar.satisfyingStates },
};

export const LOGIC_IDS: readonly LogicId[] = ["ltl", "ctl", "ctlStar"];
