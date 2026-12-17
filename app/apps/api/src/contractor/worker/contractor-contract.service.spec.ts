import { ContractorContractService } from "./contractor-contract.service";

const today = new Date();
const iso = (offsetDays: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + offsetDays));

function row(over: Record<string, unknown> = {}) {
  return {
    id: "k1",
    externalWorkerId: "w1",
    startDate: iso(-100),
    endDate: iso(20),
    renewalNumber: 0,
    createdAt: new Date(),
    renewedBy: null,
    externalWorker: { id: "w1", fullName: "Worker One", status: "Active", category: "Contractor", vendor: { id: "v", name: "Vendor" } },
    ...over,
  };
}

function build(found: ReturnType<typeof row> | null) {
  const repository = {
    findByIdWithRefs: jest.fn().mockResolvedValue(found),
    findAll: jest.fn().mockResolvedValue(found ? [found] : []),
    update: jest.fn().mockResolvedValue(undefined),
    findLatestForWorker: jest.fn().mockResolvedValue(null),
    create: jest.fn(),
  };
  const workers = { findById: jest.fn().mockResolvedValue({ id: "w1" }), transition: jest.fn().mockResolvedValue(1) };
  const context = { store: { tenantId: "t1", userId: "u1" }, correlationId: "c" };
  return { service: new ContractorContractService(repository as never, workers as never, context as never), repository, workers };
}

describe("ContractorContractService", () => {
  it("lists contracts with derived status and days to end", async () => {
    const [view] = await build(row()).service.listAll();
    expect(view).toMatchObject({ status: "Active", isCurrent: true, daysToEnd: 20 });
    const [old] = await build(row({ renewedBy: { id: "k2" } })).service.listAll();
    expect(old).toMatchObject({ status: "Superseded", isCurrent: false, daysToEnd: null });
  });

  it("rejects a create whose end date precedes its start date", async () => {
    const { service, repository } = build(null);
    await expect(service.create({ externalWorkerId: "w1", startDate: "2026-12-20", endDate: "2026-12-01" })).rejects.toMatchObject({ httpStatus: 422 });
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("edits the current contract and syncs the worker's dates", async () => {
    const { service, repository, workers } = build(row());
    await service.update("k1", { endDate: iso(60).toISOString().slice(0, 10) });
    expect(repository.update).toHaveBeenCalledWith("t1", "k1", expect.objectContaining({ endDate: iso(60) }));
    expect(workers.transition).toHaveBeenCalled();
  });

  it("refuses to edit a superseded contract, an empty patch, or an inverted range", async () => {
    await expect(build(row({ renewedBy: { id: "k2" } })).service.update("k1", { endDate: "2030-01-01" })).rejects.toMatchObject({ httpStatus: 409 });
    await expect(build(row()).service.update("k1", {})).rejects.toMatchObject({ httpStatus: 422 });
    await expect(build(row()).service.update("k1", { endDate: iso(-200).toISOString().slice(0, 10) })).rejects.toMatchObject({ httpStatus: 422 });
  });

  it("terminates an active contract by ending it yesterday", async () => {
    const { service, repository } = build(row());
    await service.terminate("k1");
    expect(repository.update).toHaveBeenCalledWith("t1", "k1", { endDate: iso(-1) });
  });

  it("refuses to terminate an expired, brand-new or superseded contract", async () => {
    await expect(build(row({ endDate: iso(-5) })).service.terminate("k1")).rejects.toMatchObject({ httpStatus: 409 });
    await expect(build(row({ startDate: iso(0) })).service.terminate("k1")).rejects.toMatchObject({ httpStatus: 409 });
    await expect(build(row({ startDate: iso(10), endDate: iso(90) })).service.terminate("k1")).rejects.toMatchObject({ httpStatus: 409 });
    await expect(build(row({ renewedBy: { id: "k2" } })).service.terminate("k1")).rejects.toMatchObject({ httpStatus: 409 });
  });

  it("404s an unknown contract", async () => {
    await expect(build(null).service.terminate("nope")).rejects.toMatchObject({ httpStatus: 404 });
  });
});
