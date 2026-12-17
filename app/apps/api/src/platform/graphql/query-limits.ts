import { GraphQLError, Kind, type ASTVisitor, type FieldNode, type SelectionSetNode, type ValidationContext } from "graphql";

export const DEFAULT_PAGE_LIMIT = 50;
export const MAX_PAGE_LIMIT = 200;

/** Normalises client-supplied paging arguments: default 50, clamped to 1..200, offset >= 0. */
export function clampPage(limit?: number | null, offset?: number | null): { limit: number; offset: number } {
  const l = Number.isFinite(limit) ? Math.trunc(limit as number) : DEFAULT_PAGE_LIMIT;
  const o = Number.isFinite(offset) ? Math.trunc(offset as number) : 0;
  return { limit: Math.min(Math.max(l, 1), MAX_PAGE_LIMIT), offset: Math.max(o, 0) };
}

/**
 * Alias/field-count rule: bounds how much work one operation can ask for.
 *  - `maxFieldsPerSelection`: fields (aliases included) in any single selection set, fragments expanded.
 *    This is what stops `{ a1: employees a2: employees ... }` alias-amplification batching.
 *  - `maxTotalFields`: every field in the operation, with fragment spreads expanded per use.
 *  - `maxAliases`: total aliased fields in the operation.
 * Introspection fields are not counted.
 */
export function complexityLimitRule(limits: { maxFieldsPerSelection: number; maxTotalFields: number; maxAliases?: number }) {
  return (context: ValidationContext): ASTVisitor => {
    const fragments = new Map<string, SelectionSetNode>();
    for (const def of context.getDocument().definitions) {
      if (def.kind === Kind.FRAGMENT_DEFINITION) fragments.set(def.name.value, def.selectionSet);
    }
    const maxAliases = limits.maxAliases ?? limits.maxFieldsPerSelection;

    return {
      OperationDefinition(node) {
        let total = 0;
        let aliases = 0;
        let worstSelection = 0;
        // Bound the walk itself so a fragment bomb cannot hang validation.
        const budget = limits.maxTotalFields * 4 + 1000;
        let steps = 0;

        function walk(selectionSet: SelectionSetNode, seen: Set<string>): number {
          let direct = 0;
          for (const selection of selectionSet.selections) {
            if (++steps > budget) return direct;
            if (selection.kind === Kind.FIELD) {
              const field = selection as FieldNode;
              if (field.name.value.startsWith("__")) continue;
              direct++;
              total++;
              if (field.alias && field.alias.value !== field.name.value) aliases++;
              if (field.selectionSet) worstSelection = Math.max(worstSelection, walk(field.selectionSet, seen));
            } else if (selection.kind === Kind.INLINE_FRAGMENT) {
              direct += walk(selection.selectionSet, seen);
            } else if (selection.kind === Kind.FRAGMENT_SPREAD) {
              const name = selection.name.value;
              const body = fragments.get(name);
              if (body && !seen.has(name)) direct += walk(body, new Set(seen).add(name));
            }
          }
          return direct;
        }

        worstSelection = Math.max(worstSelection, walk(node.selectionSet, new Set()));
        if (steps > budget || total > limits.maxTotalFields) {
          context.reportError(new GraphQLError(`Query requests too many fields (maximum ${limits.maxTotalFields}).`, { nodes: [node] }));
        } else if (worstSelection > limits.maxFieldsPerSelection) {
          context.reportError(new GraphQLError(`Too many fields in one selection (maximum ${limits.maxFieldsPerSelection}).`, { nodes: [node] }));
        } else if (aliases > maxAliases) {
          context.reportError(new GraphQLError(`Too many aliases (maximum ${maxAliases}).`, { nodes: [node] }));
        }
      },
    };
  };
}
