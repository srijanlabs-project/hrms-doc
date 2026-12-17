import { TalentPoolService } from "./talent-pool.service";

function build(opts: { candidateTags?: string[]; existing?: { tag: string }[] } = {}) {
  const candidate = { id: "c1", tags: opts.candidateTags ?? [] };
  const repository = {
    findForCandidate: jest.fn().mockResolvedValue(opts.existing ?? []),
    create: jest.fn().mockImplementation((_t: string, data: unknown) => Promise.resolve({ id: "new", ...(data as object) })),
    findPoolWithTags: jest.fn().mockResolvedValue([
      { id: "a", tags: ["Java"], poolTags: [{ tag: "Senior" }] },
      { id: "b", tags: [], poolTags: [{ tag: "java" }] },
      { id: "c", tags: [], poolTags: [] },
    ]),
  };
  const candidates = { findById: jest.fn().mockResolvedValue(candidate) };
  const context = { store: { tenantId: "t1", userId: "u1" }, correlationId: "c" };
  return { service: new TalentPoolService(repository as never, candidates as never, context as never), repository };
}

describe("TalentPoolService.addTag", () => {
  it("trims and collapses whitespace before saving", async () => {
    const { service, repository } = build();
    await service.addTag("c1", { tag: "  Open   to   relocate " });
    expect(repository.create).toHaveBeenCalledWith("t1", { candidateId: "c1", tag: "Open to relocate", addedByUserId: "u1" });
  });

  it("rejects a blank tag", async () => {
    await expect(build().service.addTag("c1", { tag: "   " })).rejects.toMatchObject({ httpStatus: 422 });
  });

  it("rejects a case-insensitive duplicate of an existing pool tag or an intake tag", async () => {
    await expect(build({ existing: [{ tag: "Senior" }] }).service.addTag("c1", { tag: "senior" })).rejects.toMatchObject({ httpStatus: 422 });
    await expect(build({ candidateTags: ["Java"] }).service.addTag("c1", { tag: "JAVA" })).rejects.toMatchObject({ httpStatus: 422 });
  });

  it("rejects the 21st tag", async () => {
    const existing = Array.from({ length: 20 }, (_, i) => ({ tag: `t${i}` }));
    await expect(build({ existing }).service.addTag("c1", { tag: "one-more" })).rejects.toMatchObject({ httpStatus: 422 });
  });
});

describe("TalentPoolService pool listing", () => {
  it("filters the pool by tag across both tag sources, case-insensitively", async () => {
    const { service } = build();
    expect((await service.listPool("JAVA")).map((c) => c.id)).toEqual(["a", "b"]);
    expect((await service.listPool()).length).toBe(3);
  });

  it("builds the tag chip counts from the whole pool", async () => {
    const { service } = build();
    expect(await service.listPoolTags()).toEqual([
      { tag: "Java", count: 2 },
      { tag: "Senior", count: 1 },
    ]);
  });
});
