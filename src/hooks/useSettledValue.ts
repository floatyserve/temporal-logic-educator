import { useEffect, useState } from "react";

/**
 * Returns `value` once it has stayed unchanged for `delayMs`; until then, the previous
 * settled value. Comparing the result with `value` tells whether the user has paused.
 */
export function useSettledValue<T>(value: T, delayMs: number): T {
    const [settled, setSettled] = useState(value);

    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delayMs);
        return () => clearTimeout(timer);
    }, [value, delayMs]);

    return settled;
}
