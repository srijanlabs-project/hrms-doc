/**
 * Chapter VI-A deduction capping (80C/80D/80G) — extracted from
 * form16.service.ts's original inline logic so annual-tax-worksheet.ts (F&F
 * statement) can reuse the exact same capping rule instead of duplicating it.
 */
export const SECTION_80C_CAP = 150_000;
export const SECTION_80D_CAP = 100_000;

export interface Chapter6ADeclarationInput {
  section80C: number;
  section80D: number;
  section80G: number;
}

export function computeChapter6ADeductions(declaration: Chapter6ADeclarationInput | null | undefined): number {
  if (!declaration) return 0;
  return (
    Math.min(declaration.section80C, SECTION_80C_CAP) +
    Math.min(declaration.section80D, SECTION_80D_CAP) +
    declaration.section80G
  );
}
