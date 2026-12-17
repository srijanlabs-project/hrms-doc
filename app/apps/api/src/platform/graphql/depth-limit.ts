import { GraphQLError, type ASTVisitor, type ValidationContext } from "graphql";
import type { SelectionSetNode } from "graphql";

/** Rejects GraphQL documents nested deeper than `maxDepth` (fragments are followed). */
export function depthLimitRule(maxDepth: number) {
  return (context: ValidationContext): ASTVisitor => {
    const fragments = new Map<string, SelectionSetNode>();
    for (const def of context.getDocument().definitions) {
      if (def.kind === "FragmentDefinition") fragments.set(def.name.value, def.selectionSet);
    }

    function depthOf(selectionSet: SelectionSetNode, depth: number, seen: Set<string>): number {
      let max = depth;
      for (const selection of selectionSet.selections) {
        if (selection.kind === "Field") {
          // Introspection fields are disabled in production; skip them so tooling still works in dev.
          if (selection.name.value.startsWith("__")) continue;
          max = Math.max(max, selection.selectionSet ? depthOf(selection.selectionSet, depth + 1, seen) : depth + 1);
        } else if (selection.kind === "InlineFragment") {
          // An inline fragment is a level of nesting too: `... on X { ... on X { ... } }` must not be free.
          max = Math.max(max, depthOf(selection.selectionSet, depth + 1, seen));
        } else if (selection.kind === "FragmentSpread") {
          const name = selection.name.value;
          const body = fragments.get(name);
          if (body && !seen.has(name)) max = Math.max(max, depthOf(body, depth + 1, new Set(seen).add(name)));
        }
      }
      return max;
    }

    return {
      OperationDefinition(node) {
        const depth = depthOf(node.selectionSet, 0, new Set());
        if (depth > maxDepth) {
          context.reportError(new GraphQLError(`Query is too deep (${depth} levels, maximum ${maxDepth}).`, { nodes: [node] }));
        }
      },
    };
  };
}
