import { BadRequestException } from "@nestjs/common";
import { round2 } from "../calc/payroll-calculator";

export interface TemplateComponentRule {
  componentDefinitionId: string;
  code: string;
  /** PercentOfCTC | PercentOfBasic | FlatAmount | Balancing */
  basis: string;
  value: number;
}

export interface ResolvedComponent {
  componentDefinitionId: string;
  amount: number;
}

/**
 * Pure resolution function — no DB access, easy to unit-test in isolation
 * (same philosophy as payroll-calculator.ts). Resolves a template's rules
 * into rupee amounts in a fixed dependency order regardless of the input
 * array's order: BASIC first (it's the basis every PercentOfBasic/Balancing
 * calc needs), then other PercentOfBasic/FlatAmount components, then other
 * PercentOfCTC components, then the single Balancing component absorbs
 * whatever's left of the target. No attempt to reverse-solve employer PF/
 * ESIC into the balance — same simplification CTC structuring itself made.
 */
export function resolveCtcStructureTemplate(components: TemplateComponentRule[], targetMonthlyCtc: number): ResolvedComponent[] {
  const results = new Map<string, number>();

  const basicComponent = components.find((c) => c.code === "BASIC");
  if (!basicComponent) {
    throw new BadRequestException("Template has no BASIC component.");
  }
  const basicAmount =
    basicComponent.basis === "PercentOfCTC" ? round2(targetMonthlyCtc * basicComponent.value) : basicComponent.value;
  results.set(basicComponent.componentDefinitionId, basicAmount);

  for (const c of components) {
    if (c.componentDefinitionId === basicComponent.componentDefinitionId) continue;
    if (c.basis === "PercentOfBasic") {
      results.set(c.componentDefinitionId, round2(basicAmount * c.value));
    } else if (c.basis === "FlatAmount") {
      results.set(c.componentDefinitionId, c.value);
    }
  }

  for (const c of components) {
    if (c.basis === "PercentOfCTC" && c.componentDefinitionId !== basicComponent.componentDefinitionId) {
      results.set(c.componentDefinitionId, round2(targetMonthlyCtc * c.value));
    }
  }

  const balancing = components.filter((c) => c.basis === "Balancing");
  if (balancing.length > 1) {
    throw new BadRequestException("A template may have at most one Balancing component.");
  }
  if (balancing.length === 1) {
    const sumSoFar = [...results.values()].reduce((sum, v) => sum + v, 0);
    results.set(balancing[0].componentDefinitionId, round2(targetMonthlyCtc - sumSoFar));
  }

  return [...results.entries()].map(([componentDefinitionId, amount]) => ({ componentDefinitionId, amount }));
}
