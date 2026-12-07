/**
 * Service layer entry point — REST routes and D1/D2 Server Actions call the same functions.
 *
 *   import { currentActor, newsService, pagesService } from "@/server/services";
 *   const actor = await currentActor();                                  // 401/403 as AuthError
 *   const list = await newsService.list(actor, parseListQuery(sp, { sortable: newsService.sortable, filterable: newsService.filterable, defaultSort: newsService.defaultSort }));
 *   await pagesService.update(actor, id, { version, draft });           // 409 ConflictError on stale version
 *   await pagesService.publish(actor, id, { version, note });
 *
 * Every mutating call: permission check (rbac), audit_log, revalidateSite() after commit.
 * Errors: AppError subclasses from "@/server/http/errors" (VALIDATION has `fields`, CONFLICT has `details.currentVersion`),
 * AuthError (UNAUTHORIZED/FORBIDDEN) from "@/server/auth".
 */
import "server-only";

export * from "./types";
export { currentActor } from "./context";
export { actorFromUser, systemActor, can } from "./deps";
export { revalidateSite } from "./revalidate";

export { pagesService, pagePathError, PAGE_PATH_RE, type PageListItem, type PageDTO } from "./pages";
export { navigationService, navigationTree, publicMenu, buildTree, NAV_MAX_DEPTH, type NavTreeNode, type MenuItem } from "./navigation";
export { uiStringsService, publicDict, type UiStringsQuery } from "./ui-strings";
export { newsService, publicNews, type RawPost } from "./news";
export { programsService, publicPrograms, type PublicProgram } from "./programs";
export { leadsService, publicCreateLead, zPublicLead, notifyLead, LEAD_STATUS_LABEL, LEAD_KIND_LABEL, type LeadDTO, type PublicLeadInput } from "./leads";
export { settingsService, SETTING_SCHEMAS, SETTING_DEFAULTS, isSettingKey, telegramTest, type SettingDTO } from "./settings";
export { statsService, type DashboardStats } from "./stats";
export { mediaService, crudRegistry, type CrudResourceName } from "./resources";
export { trashService, TRASH_TYPES, type TrashItem, type TrashQuery } from "./trash";
export { usersService, usersWriteService, loginLimitsService, auditLogService, securityIncidentsService, ipBlocksService, type UserDTO } from "./system";
export { publicSite, publicPages, publicNewsFeed, publicProgramList, contentStamp, parseLang, resolvePage } from "./public";
export { zPageContent, zPageContentI18n, zBlock, zProgramContent, zProgramContentI18n, emptyPageContent, emptyProgramContent } from "./content-schemas";
export { uploadMedia } from "../upload";
