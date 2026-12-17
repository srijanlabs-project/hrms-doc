import { canSeePersonalData, redactPersonalData } from "./employee-privacy";

const emp = { id: "e1", managerId: "m1", legalName: "Pat", personalEmail: "p@x.com", mobileNumber: "999", dateOfBirth: new Date("1990-01-01"), alumniContactEmail: "a@x.com", exitReason: "Resigned", lastWorkingDay: new Date("2026-01-01"), contractEndDate: new Date("2027-01-01"), alumniOptIn: true, gradeId: "g1" };

describe("employee personal-data privacy", () => {
  it("lets HR see everything", () => {
    expect(redactPersonalData({ roles: ["hr_ops"], employeeId: null }, emp)).toBe(emp);
    expect(canSeePersonalData({ roles: ["org_admin"], employeeId: "zzz" }, emp)).toBe(true);
  });

  it("lets the employee and their direct manager see it", () => {
    expect(canSeePersonalData({ roles: [], employeeId: "e1" }, emp)).toBe(true);
    expect(canSeePersonalData({ roles: [], employeeId: "m1" }, emp)).toBe(true);
  });

  it("blanks personal fields for any other colleague but keeps work fields", () => {
    const out = redactPersonalData({ roles: ["employee"], employeeId: "other" }, emp);
    expect(out).toMatchObject({ id: "e1", legalName: "Pat", personalEmail: null, mobileNumber: null, dateOfBirth: null, alumniContactEmail: null });
    expect(out).toMatchObject({ exitReason: null, lastWorkingDay: null, contractEndDate: null, alumniOptIn: null, gradeId: null });
    expect(emp.personalEmail).toBe("p@x.com"); // original untouched
  });

  it("treats a login with no linked employee as a stranger", () => {
    expect(canSeePersonalData({ roles: [], employeeId: null }, emp)).toBe(false);
  });
});
