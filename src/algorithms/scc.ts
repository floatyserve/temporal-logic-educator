/**
 * Tarjan's algorithm: splits a graph into its strongly connected components (the
 * maximal groups of nodes that can all reach each other). Generic and formula-agnostic
 * -- the LTL checker uses this on the product graph to find candidate accepting cycles,
 * but nothing here knows that's what it's for.
 *
 * @param nodes - Every node of the graph.
 * @param successors - Returns the nodes reachable from a node in one step.
 * @returns The components, each a list of nodes; every node is in exactly one.
 *          Tarjan emits them in reverse topological order.
 */
export function stronglyConnectedComponents<T>(nodes: T[], successors: (node: T) => T[]): T[][] {
    let index = 0;
    const indices = new Map<T, number>();
    const lowlink = new Map<T, number>();
    const onStack = new Set<T>();
    const stack: T[] = [];
    const result: T[][] = [];

    /**
     * Visits `v` and everything reachable from it, emitting each component once its root is done.
     *
     * @param v - A node that has not been visited yet.
     */
    function strongConnect(v: T): void {
        indices.set(v, index);
        lowlink.set(v, index);
        index++;
        stack.push(v);
        onStack.add(v);

        for (const w of successors(v)) {
            if (!indices.has(w)) {
                strongConnect(w);
                lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
            } else if (onStack.has(w)) {
                lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
            }
        }

        if (lowlink.get(v) === indices.get(v)) {
            const component: T[] = [];
            let w: T;
            do {
                w = stack.pop()!;
                onStack.delete(w);
                component.push(w);
            } while (w !== v);
            result.push(component);
        }
    }

    for (const v of nodes) {
        if (!indices.has(v)) {
            strongConnect(v);
        }
    }

    return result;
}
