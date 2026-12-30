import { type KeyboardEvent, useId, useState } from "react";

interface NameFieldProps {
    value: string;
    /** The field's accessible name, e.g. "Rename variable red". */
    label: string;
    /** Why a draft cannot be used, as a message, or `null` if it can. Not called for `value`. */
    validate: (draft: string) => string | null;
    onCommit: (name: string) => void;
    className?: string;
}

/**
 * A text field for a name (a variable or a state label). The draft is checked while the user
 * types and the problem is shown under the field, but the name changes only on Enter or when
 * the field loses focus, and only if the draft is valid; otherwise it goes back to `value`.
 * `Escape` goes back too. Committing only whole names keeps half-typed names out of the model.
 *
 * Give it `key={value}`, so a name changed elsewhere (or committed) resets the draft.
 */
export function NameField({ value, label, validate, onCommit, className = "" }: NameFieldProps) {
    const [draft, setDraft] = useState(value);
    const errorId = useId();
    const error = draft === value ? null : validate(draft);

    const commit = () => {
        if (draft !== value && error === null) {
            onCommit(draft);
        } else {
            setDraft(value);
        }
    };

    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
            event.currentTarget.blur();
        } else if (event.key === "Escape") {
            setDraft(value);
            event.currentTarget.blur();
        }
    };

    return (
        <div className={`flex min-w-0 flex-col gap-0.5 ${className}`}>
            <input
                type="text"
                value={draft}
                aria-label={label}
                aria-invalid={error !== null}
                aria-describedby={error === null ? undefined : errorId}
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setDraft(event.target.value)}
                onBlur={commit}
                onKeyDown={onKeyDown}
                className="w-full min-w-0 rounded border border-border bg-bg px-1.5 py-0.5 font-mono text-sm focus:border-accent focus:outline-none aria-invalid:border-error"
            />
            {error !== null && (
                <p id={errorId} className="text-xs text-error">
                    {error}
                </p>
            )}
        </div>
    );
}
