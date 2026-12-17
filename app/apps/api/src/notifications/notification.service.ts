import { Injectable } from "@nestjs/common";
import { RequestContextService } from "../platform/context/request-context.service";
import { AuthenticationAppError, ValidationAppError } from "../platform/errors/errors";
import { categoryForType, isCriticalCategory, NOTIFICATION_CATEGORIES } from "./notification-categories";
import type { CreateNotificationInput } from "./notification.repository";
import { NotificationRepository } from "./notification.repository";

@Injectable()
export class NotificationService {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly requestContext: RequestContextService,
  ) {}

  /** Called by other modules (e.g. leave) to notify a specific user — not necessarily the caller. */
  async notify(tenantId: string, userId: string, input: CreateNotificationInput) {
    // Non-critical categories honour the recipient's preferences (a switched-off category is simply not created).
    const category = categoryForType(input.type);
    if (!isCriticalCategory(category)) {
      const disabled = await this.repository.findDisabledCategories(tenantId, userId);
      if (disabled.includes(category)) return null;
    }
    return this.repository.create(tenantId, userId, input);
  }

  async listPreferences() {
    const { tenantId, userId } = this.requireAuthenticated();
    const disabled = new Set(await this.repository.findDisabledCategories(tenantId, userId));
    return NOTIFICATION_CATEGORIES.map((c) => ({ ...c, enabled: c.critical || !disabled.has(c.key) }));
  }

  async setPreference(category: string, enabled: boolean) {
    const { tenantId, userId } = this.requireAuthenticated();
    const known = NOTIFICATION_CATEGORIES.find((c) => c.key === category);
    if (!known) throw new ValidationAppError([{ field: "category", code: "UNKNOWN_CATEGORY", message: "Unknown notification category." }]);
    if (known.critical) throw new ValidationAppError([{ field: "category", code: "CRITICAL_CATEGORY", message: "This category is always on." }]);
    await this.repository.setPreference(tenantId, userId, category, enabled);
    return this.listPreferences();
  }

  async list() {
    const { tenantId, userId } = this.requireAuthenticated();
    const [items, unreadCount] = await Promise.all([
      this.repository.findForUser(tenantId, userId),
      this.repository.countUnread(tenantId, userId),
    ]);
    return { items, unreadCount };
  }

  async markRead(id: string) {
    const { tenantId, userId } = this.requireAuthenticated();
    await this.repository.markRead(tenantId, userId, id);
  }

  async markAllRead() {
    const { tenantId, userId } = this.requireAuthenticated();
    await this.repository.markAllRead(tenantId, userId);
  }

  private requireAuthenticated(): { tenantId: string; userId: string } {
    const { tenantId, userId } = this.requestContext.store ?? {};
    if (!tenantId || !userId) {
      throw new AuthenticationAppError(this.requestContext.correlationId);
    }
    return { tenantId, userId };
  }
}
