import { WebhookDispatchService } from "./webhook.service";

const sub = { id: "s1", tenantId: "t1", url: "https://hooks.example.com/x", secret: "topsecret", eventTypes: ["*"], isActive: true, createdAt: new Date() };

function build(overrides: Record<string, unknown> = {}) {
  const repository = {
    listForTenant: jest.fn().mockResolvedValue([sub]),
    setActive: jest.fn().mockResolvedValue({ ...sub, isActive: false }),
    findById: jest.fn().mockResolvedValue(sub),
    findDeliveryById: jest.fn().mockResolvedValue({ id: "d1", subscriptionId: "s1", eventType: "leave.request.approved", payload: { a: 1 } }),
    delete: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  const context = { store: { tenantId: "t1", userId: "u1" }, correlationId: "c" };
  return { service: new WebhookDispatchService(repository as never, context as never), repository };
}

describe("WebhookDispatchService secret handling", () => {
  it("never returns the signing secret from list or disable", async () => {
    const { service } = build();
    const listed = await service.list();
    expect(JSON.stringify(listed)).not.toContain("topsecret");
    const disabled = await service.disable("s1");
    expect(JSON.stringify(disabled)).not.toContain("topsecret");
  });
});

describe("WebhookDispatchService.remove / redeliver", () => {
  it("deletes an existing subscription and 404s an unknown one", async () => {
    const { service, repository } = build();
    await expect(service.remove("s1")).resolves.toEqual({ removed: true });
    expect(repository.delete).toHaveBeenCalledWith("t1", "s1");
    const missing = build({ findById: jest.fn().mockResolvedValue(null) });
    await expect(missing.service.remove("nope")).rejects.toMatchObject({ httpStatus: 404 });
    expect(missing.repository.delete).not.toHaveBeenCalled();
  });

  it("refuses to redeliver to a disabled subscription", async () => {
    const { service } = build({ findById: jest.fn().mockResolvedValue({ ...sub, isActive: false }) });
    await expect(service.redeliver("d1")).rejects.toMatchObject({ httpStatus: 409 });
  });

  it("404s an unknown delivery", async () => {
    const { service } = build({ findDeliveryById: jest.fn().mockResolvedValue(null) });
    await expect(service.redeliver("nope")).rejects.toMatchObject({ httpStatus: 404 });
  });
});
