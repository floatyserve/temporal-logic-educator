import { CirclePlus, type LucideIcon, MousePointer2, Spline, Trash } from "lucide-react";

/** What a click or drag on the canvas does. */
export type Tool = "select" | "state" | "transition" | "delete";

/** Each tool with its icon and keyboard shortcut, in toolbar order. */
export const TOOLS: readonly { tool: Tool; icon: LucideIcon; key: string }[] = [
    { tool: "select", icon: MousePointer2, key: "v" },
    { tool: "state", icon: CirclePlus, key: "s" },
    { tool: "transition", icon: Spline, key: "t" },
    { tool: "delete", icon: Trash, key: "d" },
];
