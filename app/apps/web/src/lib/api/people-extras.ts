import { apiRequest } from "./http";
import type {
  BackgroundBundle,
  BankAccountChangeRequest,
  CareerBundle,
  CreateBankAccountChangeRequestInput,
  CreateBankAccountInput,
  CreateCertificationInput,
  CreateContractRenewalInput,
  CreateEducationInput,
  CreateEmergencyContactInput,
  CreateEmployeeDocumentInput,
  CreateIdentityDocumentInput,
  CreateMovementInput,
  CreatePriorExperienceInput,
  CreateProbationInput,
  CreateSalaryRevisionInput,
  CreateSkillInput,
  DecideProbationInput,
  IdentityFinanceBundle,
  InvestmentDeclaration,
  MedicalField,
  PersonalDetailBundle,
  SalaryRevision,
  TimelineEvent,
  UpsertInvestmentDeclarationInput,
  UpsertPersonalDetailInput,
  UpsertTaxProfileInput,
} from "./types";

const base = (employeeId: string) => `/people/employees/${employeeId}`;

export function getPersonalDetail(employeeId: string): Promise<PersonalDetailBundle> {
  return apiRequest<PersonalDetailBundle>(`${base(employeeId)}/personal-detail`);
}
export function upsertPersonalDetail(employeeId: string, input: UpsertPersonalDetailInput) {
  return apiRequest(`${base(employeeId)}/personal-detail`, { method: "PUT", body: JSON.stringify(input) });
}
export function addEmergencyContact(employeeId: string, input: CreateEmergencyContactInput) {
  return apiRequest(`${base(employeeId)}/personal-detail/emergency-contacts`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
export function removeEmergencyContact(employeeId: string, id: string) {
  return apiRequest(`${base(employeeId)}/personal-detail/emergency-contacts/${id}`, { method: "DELETE" });
}
export function revealMedicalField(employeeId: string, field: MedicalField): Promise<{ field: MedicalField; value: string | null }> {
  return apiRequest(`${base(employeeId)}/personal-detail/medical-info/reveal`, {
    method: "POST",
    body: JSON.stringify({ field }),
  });
}

export function getIdentityFinance(employeeId: string): Promise<IdentityFinanceBundle> {
  return apiRequest<IdentityFinanceBundle>(`${base(employeeId)}/identity-finance`);
}
export function addIdentityDocument(employeeId: string, input: CreateIdentityDocumentInput) {
  return apiRequest(`${base(employeeId)}/identity-documents`, { method: "POST", body: JSON.stringify(input) });
}
export function addBankAccount(employeeId: string, input: CreateBankAccountInput) {
  return apiRequest(`${base(employeeId)}/bank-accounts`, { method: "POST", body: JSON.stringify(input) });
}
export function upsertTaxProfile(employeeId: string, input: UpsertTaxProfileInput) {
  return apiRequest(`${base(employeeId)}/tax-profile`, { method: "PUT", body: JSON.stringify(input) });
}
export function listInvestmentDeclarations(employeeId: string): Promise<InvestmentDeclaration[]> {
  return apiRequest<InvestmentDeclaration[]>(`${base(employeeId)}/investment-declarations`);
}
export function upsertInvestmentDeclaration(employeeId: string, input: UpsertInvestmentDeclarationInput) {
  return apiRequest(`${base(employeeId)}/investment-declarations`, { method: "PUT", body: JSON.stringify(input) });
}
export function requestBankAccountChange(employeeId: string, input: CreateBankAccountChangeRequestInput) {
  return apiRequest(`${base(employeeId)}/bank-account-change-requests`, { method: "POST", body: JSON.stringify(input) });
}
export function listPendingBankAccountChangeRequests(): Promise<BankAccountChangeRequest[]> {
  return apiRequest<BankAccountChangeRequest[]>("/people/bank-account-change-requests/pending");
}
export function approveBankAccountChangeRequest(id: string, note?: string) {
  return apiRequest(`/people/bank-account-change-requests/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) });
}
export function rejectBankAccountChangeRequest(id: string, note?: string) {
  return apiRequest(`/people/bank-account-change-requests/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) });
}
export function revealSensitiveField(
  employeeId: string,
  recordType: "IdentityDocument" | "BankAccount",
  recordId: string,
): Promise<{ field: string; value: string }> {
  return apiRequest(`${base(employeeId)}/identity-finance/reveal`, {
    method: "POST",
    body: JSON.stringify({ recordType, recordId }),
  });
}

export function getBackground(employeeId: string): Promise<BackgroundBundle> {
  return apiRequest<BackgroundBundle>(`${base(employeeId)}/background`);
}
export function addCertification(employeeId: string, input: CreateCertificationInput) {
  return apiRequest(`${base(employeeId)}/certifications`, { method: "POST", body: JSON.stringify(input) });
}
export function addSkill(employeeId: string, input: CreateSkillInput) {
  return apiRequest(`${base(employeeId)}/skills`, { method: "POST", body: JSON.stringify(input) });
}
export function addEducation(employeeId: string, input: CreateEducationInput) {
  return apiRequest(`${base(employeeId)}/education`, { method: "POST", body: JSON.stringify(input) });
}
export function addPriorExperience(employeeId: string, input: CreatePriorExperienceInput) {
  return apiRequest(`${base(employeeId)}/experience`, { method: "POST", body: JSON.stringify(input) });
}

export function getCareer(employeeId: string): Promise<CareerBundle> {
  return apiRequest<CareerBundle>(`${base(employeeId)}/career`);
}
export function createMovement(employeeId: string, input: CreateMovementInput) {
  return apiRequest(`${base(employeeId)}/movements`, { method: "POST", body: JSON.stringify(input) });
}
export function createProbation(employeeId: string, input: CreateProbationInput) {
  return apiRequest(`${base(employeeId)}/probation`, { method: "POST", body: JSON.stringify(input) });
}
export function decideProbation(employeeId: string, id: string, input: DecideProbationInput) {
  return apiRequest(`${base(employeeId)}/probation/${id}/decide`, { method: "POST", body: JSON.stringify(input) });
}
export function createContractRenewal(employeeId: string, input: CreateContractRenewalInput) {
  return apiRequest(`${base(employeeId)}/contract-renewals`, { method: "POST", body: JSON.stringify(input) });
}
export function addEmployeeDocument(employeeId: string, input: CreateEmployeeDocumentInput) {
  return apiRequest(`${base(employeeId)}/documents`, { method: "POST", body: JSON.stringify(input) });
}

/** "Legal hold + granular per-document access tiering" catalog gap closure. */
export function setDocumentAccessTier(employeeId: string, documentId: string, accessTier: string) {
  return apiRequest(`${base(employeeId)}/documents/${documentId}/access-tier`, {
    method: "POST",
    body: JSON.stringify({ accessTier }),
  });
}

export function placeLegalHold(employeeId: string, documentId: string, reason: string) {
  return apiRequest(`${base(employeeId)}/documents/${documentId}/legal-hold`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export function releaseLegalHold(employeeId: string, documentId: string) {
  return apiRequest(`${base(employeeId)}/documents/${documentId}/legal-hold/release`, { method: "POST" });
}

export function listSalaryRevisions(employeeId: string): Promise<SalaryRevision[]> {
  return apiRequest<SalaryRevision[]>(`${base(employeeId)}/salary-revisions`);
}
export function proposeSalaryRevision(employeeId: string, input: CreateSalaryRevisionInput) {
  return apiRequest(`${base(employeeId)}/salary-revisions`, { method: "POST", body: JSON.stringify(input) });
}
export function approveSalaryRevision(id: string, note?: string) {
  return apiRequest(`/people/salary-revisions/${id}/approve`, { method: "POST", body: JSON.stringify({ note }) });
}
export function rejectSalaryRevision(id: string, note?: string) {
  return apiRequest(`/people/salary-revisions/${id}/reject`, { method: "POST", body: JSON.stringify({ note }) });
}
export function applySalaryRevision(id: string) {
  return apiRequest(`/people/salary-revisions/${id}/apply`, { method: "POST" });
}

export function getTimeline(employeeId: string): Promise<TimelineEvent[]> {
  return apiRequest<TimelineEvent[]>(`${base(employeeId)}/timeline`);
}
