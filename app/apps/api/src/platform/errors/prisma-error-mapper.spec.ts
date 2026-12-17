import { Prisma } from "@prisma/client";
import { mapPrismaError } from "./prisma-error-mapper";

const known = (code: string) => new Prisma.PrismaClientKnownRequestError("Foreign key constraint failed on `x_fkey` with value 'secret'", { code, clientVersion: "test" });

describe("mapPrismaError", () => {
  it("maps P2003 to a 422 validation error with a fixed message", () => {
    const e = mapPrismaError(known("P2003"))!;
    expect(e.httpStatus).toBe(422);
    expect(e.code).toBe("VALIDATION-001");
    expect(e.fieldErrors?.[0]?.message).toBe("A referenced item does not exist.");
    expect(JSON.stringify(e.fieldErrors)).not.toContain("secret");
  });
  it("maps P2002 to 409", () => {
    const e = mapPrismaError(known("P2002"))!;
    expect(e.httpStatus).toBe(409);
    expect(e.category).toBe("state-conflict");
  });
  it.each(["P2000", "P2006", "P2007", "P2020"])("maps %s to 422", (code) => {
    expect(mapPrismaError(known(code))!.httpStatus).toBe(422);
  });
  it.each(["P2023", "P2025", "P2018"])("maps %s to 404", (code) => {
    expect(mapPrismaError(known(code))!.httpStatus).toBe(404);
  });
  it("leaves genuine faults and other errors alone", () => {
    expect(mapPrismaError(known("P1001"))).toBeNull();
    expect(mapPrismaError(new Error("x"))).toBeNull();
    expect(mapPrismaError(undefined)).toBeNull();
  });
});
