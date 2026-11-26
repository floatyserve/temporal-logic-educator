import { ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LOGIC_IDS, LOGICS, type LogicId } from "../../logics.ts";

interface LogicChipProps {
    value: LogicId;
    onChange: (logic: LogicId) => void;
}

/**
 * The logic the formula is written in. A native <select> styled as a chip: it keeps keyboard
 * and screen-reader behavior for free, and only the closed state needs styling.
 */
export function LogicChip({ value, onChange }: LogicChipProps) {
    const { t } = useTranslation();

    return (
        <div className="relative shrink-0">
            <select
                aria-label={t("formula.logicLabel")}
                value={value}
                onChange={(event) => onChange(event.target.value as LogicId)}
                className="cursor-pointer appearance-none rounded-md bg-accent/12 py-1 pr-7 pl-2.5 text-sm font-semibold text-accent transition hover:bg-accent/20 focus-visible:outline-2 focus-visible:outline-accent"
            >
                {LOGIC_IDS.map((id) => (
                    <option key={id} value={id}>
                        {LOGICS[id].label}
                    </option>
                ))}
            </select>
            <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-1.5 size-4 -translate-y-1/2 text-accent"
            />
        </div>
    );
}
