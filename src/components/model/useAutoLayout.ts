import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ModelAction, ModelState, Position } from "../../app/model/editor.ts";
import {
    createLayoutSimulation,
    simulationPositions,
    syncSimulation,
} from "../../app/model/layout.ts";
import type { Node } from "../../types";

/** How much the layout is heated up (d3's alpha, 0–1) by each kind of change. */
const HEAT = {
    /** Auto layout switched on: the user's arrangement is rearranged from scratch. */
    switchedOn: 1,
    /** The graph view opens: the model is already laid out, so it only settles. */
    shown: 0.3,
    /** States or transitions added or removed. */
    edit: 0.5,
    /** A pinned state is dragged, or a state is pinned or released. */
    pin: 0.3,
};

interface AutoLayout {
    /** Where to draw each state now: animated positions while the layout runs. */
    layout: ReadonlyMap<Node["id"], Position>;
    /** Writes the current animated positions into the model, e.g. before switching it off. */
    commit: () => void;
}

/**
 * The Auto layout of the graph view: a live force simulation that arranges the states while
 * `enabled`. While it moves, only the canvas re-renders with the animated positions; when it
 * comes to rest (and when it is switched off or the view closes) it writes them into the model
 * once, with `setPositions`, so they survive switching views and the rest of the app is not
 * re-rendered on every frame.
 *
 * It cools down within about 1.5 s and is heated up again only by changes that move states:
 * adding or removing states and transitions, dragging a pinned state, pinning or releasing one.
 * Renaming, setting values or the initial state leave it at rest.
 *
 * @param model - The model.
 * @param enabled - Whether Auto layout is on.
 * @param onEdit - Applies a model action.
 */
export function useAutoLayout(
    model: ModelState,
    enabled: boolean,
    onEdit: (action: ModelAction) => void,
): AutoLayout {
    const [simulation] = useState(createLayoutSimulation);
    const [positions, setPositions] = useState<ReadonlyMap<Node["id"], Position> | null>(null);
    const onEditRef = useRef(onEdit);
    useEffect(() => {
        onEditRef.current = onEdit;
    });
    // Whether Auto layout has been off while the view was open; switching it on then rearranges
    // the user's layout fully, while opening the view with it on only lets the layout settle.
    const wasOff = useRef(false);

    const commit = useCallback(() => {
        if (simulation.nodes().length > 0) {
            onEditRef.current({ kind: "setPositions", positions: simulationPositions(simulation) });
        }
    }, [simulation]);

    useEffect(() => {
        if (!enabled) {
            wasOff.current = true;
            return;
        }
        simulation.on("tick", () => setPositions(simulationPositions(simulation)));
        simulation.on("end", commit);
        return () => {
            simulation.stop().on("tick", null).on("end", null);
            commit();
            // Forget the states, so switching on again starts from the model's positions,
            // including the moves made while Auto layout was off.
            simulation.nodes([]);
            setPositions(null);
        };
    }, [enabled, simulation, commit]);

    const { graph, layout, pinned } = model;
    useEffect(() => {
        if (!enabled) {
            return;
        }
        const fresh = simulation.nodes().length === 0;
        const change = syncSimulation(simulation, graph, layout, pinned);
        const heat = fresh
            ? wasOff.current
                ? HEAT.switchedOn
                : HEAT.shown
            : change.structure
              ? HEAT.edit
              : change.pins
                ? HEAT.pin
                : 0;
        if (heat > 0) {
            simulation.alpha(Math.max(simulation.alpha(), heat)).restart();
        }
    }, [enabled, simulation, graph, layout, pinned]);

    const shown = useMemo(() => {
        if (!enabled || positions === null) {
            return layout;
        }
        // A pinned state is drawn where the model has it, so it follows the pointer without
        // waiting for the next frame of the simulation.
        const merged = new Map<Node["id"], Position>();
        for (const node of graph.nodes) {
            const position = pinned.has(node.id)
                ? layout.get(node.id)
                : (positions.get(node.id) ?? layout.get(node.id));
            if (position !== undefined) {
                merged.set(node.id, position);
            }
        }
        return merged;
    }, [enabled, positions, graph, layout, pinned]);

    return { layout: shown, commit };
}
