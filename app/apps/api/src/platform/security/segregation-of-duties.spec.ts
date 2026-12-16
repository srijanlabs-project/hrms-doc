import { ForbiddenAppError } from "../errors/errors";
import { assertNotOwnRecord, violatesSegregationOfDuties } from "./segregation-of-duties";

const repoFor = (employeeId: string | null) => ({ findUserById: async () => ({ employeeId }) });
const noUser = { findUserById: async () => null };

describe("segregation of duties", () => {
  it("flags the requester acting on their own request", () => {
    expect(violatesSegregationOfDuties("emp-1", "emp-1")).toBe(true);
  });

  it("allows someone else, and users with no employee profile", () => {
    expect(violatesSegregationOfDuties("emp-1", "emp-2")).toBe(false);
    expect(violatesSegregationOfDuties("emp-1", null)).toBe(false);
    expect(violatesSegregationOfDuties("emp-1", undefined)).toBe(false);
  });

  describe("assertNotOwnRecord", () => {
    it("throws Forbidden when the acting user IS the subject employee", async () => {
      await expect(assertNotOwnRecord(repoFor("emp-1"), "corr", "t1", "u1", "emp-1")).rejects.toBeInstanceOf(ForbiddenAppError);
    });

    it("passes when the acting user is a different employee", async () => {
      await expect(assertNotOwnRecord(repoFor("emp-2"), "corr", "t1", "u1", "emp-1")).resolves.toBeUndefined();
    });

    it("passes for a user with no linked employee (e.g. a pure service admin)", async () => {
      await expect(assertNotOwnRecord(repoFor(null), "corr", "t1", "u1", "emp-1")).resolves.toBeUndefined();
      await expect(assertNotOwnRecord(noUser, "corr", "t1", "u1", "emp-1")).resolves.toBeUndefined();
    });
  });
});
