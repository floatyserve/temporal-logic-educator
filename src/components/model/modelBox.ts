/**
 * The frame of the canvas and of the text editor: the same size in both views, so switching
 * does not make the page jump. About two thirds of the window high, at least 28 rem.
 */
export const MODEL_BOX =
    "h-[max(28rem,66vh)] overflow-hidden rounded-lg border border-border bg-surface transition focus-within:ring-3 focus-within:ring-accent/20";
