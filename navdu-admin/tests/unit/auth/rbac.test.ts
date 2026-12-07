import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  canSeeNav,
  hasPermission,
  permissionsOf,
  settingPermission,
} from "../../../src/server/rbac";

describe("NavDU RBAC permissions", () => {
  it("owner has every permission", () => {
    expect(permissionsOf("owner").length).toBe(ALL_PERMISSIONS.length);
    for (const p of ALL_PERMISSIONS) expect(hasPermission("owner", p)).toBe(true);
  });

  it("admin has everything except users.* and security.*", () => {
    expect(hasPermission("admin", "pages.publish")).toBe(true);
    expect(hasPermission("admin", "news.delete")).toBe(true);
    expect(hasPermission("admin", "programs.update")).toBe(true);
    expect(hasPermission("admin", "leads.delete")).toBe(true);
    expect(hasPermission("admin", "settings.update")).toBe(true);
    expect(hasPermission("admin", "audit.read")).toBe(true);
    expect(hasPermission("admin", "users.read")).toBe(false);
    expect(hasPermission("admin", "security.read")).toBe(false);
  });

  it("editor manages content (including pages.publish) but not leads/settings/users/audit/security", () => {
    for (const p of ["dashboard.read", "pages.publish", "navigation.update", "home.update", "ui.update", "news.create", "programs.update", "media.create"] as const) {
      expect(hasPermission("editor", p)).toBe(true);
    }
    for (const p of ["leads.read", "settings.read", "users.read", "audit.read", "security.read"] as const) {
      expect(hasPermission("editor", p)).toBe(false);
    }
  });

  it("operator only handles dashboard + leads (read/update, no delete)", () => {
    expect(hasPermission("operator", "dashboard.read")).toBe(true);
    expect(hasPermission("operator", "leads.read")).toBe(true);
    expect(hasPermission("operator", "leads.update")).toBe(true);
    expect(hasPermission("operator", "leads.delete")).toBe(false);
    expect(hasPermission("operator", "pages.read")).toBe(false);
    expect(hasPermission("operator", "news.read")).toBe(false);
  });

  it("unknown role has nothing", () => {
    expect(permissionsOf("ghost")).toEqual([]);
    expect(hasPermission("ghost", "dashboard.read")).toBe(false);
  });

  it("settingPermission routes home/contact/header vs system settings", () => {
    expect(settingPermission("home.sections", "update")).toBe("home.update");
    expect(settingPermission("site.contact", "read")).toBe("home.read");
    expect(settingPermission("header.photos", "update")).toBe("navigation.update");
    expect(settingPermission("site.seo", "update")).toBe("settings.update");
    expect(settingPermission("telegram.notify", "read")).toBe("settings.read");
  });

  it("canSeeNav matches role permissions and hides unknown resources", () => {
    expect(canSeeNav({ role: "owner" }, "security")).toBe(true);
    expect(canSeeNav({ role: "editor" }, "pages")).toBe(true);
    expect(canSeeNav({ role: "editor" }, "leads")).toBe(false);
    expect(canSeeNav({ role: "operator" }, "leads")).toBe(true);
    expect(canSeeNav({ role: "operator" }, "settings")).toBe(false);
    expect(canSeeNav({ role: "owner" }, "unknown_resource")).toBe(false);
  });
});
