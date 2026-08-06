import { resolveCtcStructureTemplate, type TemplateComponentRule } from "./ctc-structure-resolver";

const BASIC = "basic-id";
const HRA = "hra-id";
const LTA = "lta-id";
const CONVEYANCE = "conveyance-id";
const SPECIAL_ALLOWANCE = "special-allowance-id";

describe("resolveCtcStructureTemplate", () => {
  it("resolves BASIC (PercentOfCTC) -> HRA (PercentOfBasic) -> LTA (FlatAmount) -> Special Allowance (Balancing), summing exactly to the target CTC", () => {
    const components: TemplateComponentRule[] = [
      { componentDefinitionId: BASIC, code: "BASIC", basis: "PercentOfCTC", value: 0.4 },
      { componentDefinitionId: HRA, code: "HRA", basis: "PercentOfBasic", value: 0.5 },
      { componentDefinitionId: LTA, code: "LTA", basis: "FlatAmount", value: 2_000 },
      { componentDefinitionId: SPECIAL_ALLOWANCE, code: "SPECIAL_ALLOWANCE", basis: "Balancing", value: 0 },
    ];

    const resolved = resolveCtcStructureTemplate(components, 50_000);
    const byId = new Map(resolved.map((r) => [r.componentDefinitionId, r.amount]));

    expect(byId.get(BASIC)).toBe(20_000); // 40% of 50,000
    expect(byId.get(HRA)).toBe(10_000); // 50% of Basic
    expect(byId.get(LTA)).toBe(2_000);
    expect(byId.get(SPECIAL_ALLOWANCE)).toBe(18_000); // balances the remaining 50,000 - 32,000

    const sum = [...byId.values()].reduce((s, v) => s + v, 0);
    expect(sum).toBe(50_000);
  });

  it("resolves a flat BASIC amount (not PercentOfCTC) unchanged", () => {
    const components: TemplateComponentRule[] = [
      { componentDefinitionId: BASIC, code: "BASIC", basis: "FlatAmount", value: 25_000 },
      { componentDefinitionId: HRA, code: "HRA", basis: "PercentOfBasic", value: 0.4 },
    ];
    const resolved = resolveCtcStructureTemplate(components, 60_000);
    const byId = new Map(resolved.map((r) => [r.componentDefinitionId, r.amount]));
    expect(byId.get(BASIC)).toBe(25_000);
    expect(byId.get(HRA)).toBe(10_000); // 40% of the flat 25,000, not of the target CTC
  });

  it("resolves non-Basic PercentOfCTC components off the target, independent of Basic", () => {
    const components: TemplateComponentRule[] = [
      { componentDefinitionId: BASIC, code: "BASIC", basis: "PercentOfCTC", value: 0.4 },
      { componentDefinitionId: CONVEYANCE, code: "CONVEYANCE", basis: "PercentOfCTC", value: 0.05 },
    ];
    const resolved = resolveCtcStructureTemplate(components, 100_000);
    const byId = new Map(resolved.map((r) => [r.componentDefinitionId, r.amount]));
    expect(byId.get(BASIC)).toBe(40_000);
    expect(byId.get(CONVEYANCE)).toBe(5_000); // 5% of 100,000, not 5% of Basic
  });

  it("throws when there is no BASIC component", () => {
    const components: TemplateComponentRule[] = [{ componentDefinitionId: HRA, code: "HRA", basis: "FlatAmount", value: 5_000 }];
    expect(() => resolveCtcStructureTemplate(components, 50_000)).toThrow("Template has no BASIC component.");
  });

  it("throws when there is more than one Balancing component", () => {
    const components: TemplateComponentRule[] = [
      { componentDefinitionId: BASIC, code: "BASIC", basis: "PercentOfCTC", value: 0.4 },
      { componentDefinitionId: LTA, code: "LTA", basis: "Balancing", value: 0 },
      { componentDefinitionId: SPECIAL_ALLOWANCE, code: "SPECIAL_ALLOWANCE", basis: "Balancing", value: 0 },
    ];
    expect(() => resolveCtcStructureTemplate(components, 50_000)).toThrow("A template may have at most one Balancing component.");
  });

  it("resolves correctly regardless of input array order", () => {
    const inOrder: TemplateComponentRule[] = [
      { componentDefinitionId: BASIC, code: "BASIC", basis: "PercentOfCTC", value: 0.4 },
      { componentDefinitionId: HRA, code: "HRA", basis: "PercentOfBasic", value: 0.5 },
      { componentDefinitionId: SPECIAL_ALLOWANCE, code: "SPECIAL_ALLOWANCE", basis: "Balancing", value: 0 },
    ];
    const reversed = [...inOrder].reverse();
    expect(resolveCtcStructureTemplate(inOrder, 50_000)).toEqual(
      expect.arrayContaining(resolveCtcStructureTemplate(reversed, 50_000)),
    );
  });
});
