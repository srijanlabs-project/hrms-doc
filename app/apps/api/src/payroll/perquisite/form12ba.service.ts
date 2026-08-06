import { Injectable } from "@nestjs/common";
import { DocumentGenerationService } from "../../platform/document-generation/document-generation.service";
import { DocumentTemplateRepository } from "../../platform/document-generation/document-template.repository";
import { RequestContextService } from "../../platform/context/request-context.service";
import { AuthenticationAppError, ValidationAppError } from "../../platform/errors/errors";
import { PerquisiteValuationRepository } from "./perquisite-valuation.repository";

const FORM12BA_TEMPLATE_NAME = "Form 12BA";

const FORM12BA_BODY = `FORM 12BA — Statement of Perquisites
Financial Year: {{financialYear}}
Employee: {{employeeName}} ({{employeeCode}})

Perquisites Provided:
{{perquisiteLines}}

Total Value of Perquisites: Rs. {{totalValuation}}

Generated: {{today}}
This is a system-generated estimate, not a statutory filing document.`;

/**
 * "Taxation: Form 12BA perquisite statement" catalog gap closure — lists
 * PerquisiteValuation rows for the financial year, reusing the Document
 * Generation engine exactly like Form16Service/PayrollDocumentService.
 */
@Injectable()
export class Form12BAService {
  constructor(
    private readonly perquisiteRepository: PerquisiteValuationRepository,
    private readonly documentTemplates: DocumentTemplateRepository,
    private readonly documentGeneration: DocumentGenerationService,
    private readonly requestContext: RequestContextService,
  ) {}

  async generate(employeeId: string, financialYear: string) {
    const { tenantId } = this.requireAuthenticated();
    const perquisites = await this.perquisiteRepository.findForEmployeeInFy(tenantId, employeeId, financialYear);
    if (perquisites.length === 0) {
      throw new ValidationAppError([
        { field: "financialYear", code: "NO_PERQUISITES", message: "No perquisite valuations exist for this employee in this financial year." },
      ]);
    }

    const totalValuation = perquisites.reduce((sum, p) => sum + p.valuationAmount, 0);
    const perquisiteLines = perquisites.map((p) => `- ${p.perquisiteType}: Rs. ${p.valuationAmount.toLocaleString("en-IN")}`).join("\n");

    const template = await this.getOrCreateTemplate(tenantId);
    return this.documentGeneration.generate(employeeId, template.id, {
      financialYear,
      perquisiteLines,
      totalValuation: totalValuation.toLocaleString("en-IN"),
    });
  }

  private async getOrCreateTemplate(tenantId: string) {
    const existing = await this.documentTemplates.findByName(tenantId, FORM12BA_TEMPLATE_NAME);
    if (existing) return existing;
    return this.documentTemplates.create(tenantId, {
      name: FORM12BA_TEMPLATE_NAME,
      category: "Form16",
      bodyTemplate: FORM12BA_BODY,
    });
  }

  private requireAuthenticated(): { tenantId: string } {
    const { tenantId } = this.requestContext.store ?? {};
    if (!tenantId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId };
  }
}
