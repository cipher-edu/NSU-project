// Kampus sayohati (Journey) uchun sahna va guruh kalitlari — lug'at kalitlari (i18n/units/10-ui.json).
// Kampus raqamlari (stats) va galereya endi admin "Bosh sahifa" sozlamasida: `home.campus`, `home.gallery`
// (src/lib/cms.ts, zaxira qiymatlar ham o'sha yerda).
import type { UiKey } from "@/lib/i18n";

export type GroupId = "admin" | "faculty" | "dorm" | "sport";

export const legend: { id: GroupId; name: UiKey; note: UiKey }[] = (["admin", "faculty", "dorm", "sport"] as const).map(
  (id) => ({ id, name: `journey.legend.${id}`, note: `journey.legend.${id}Note` }),
);

export const scenes = (["intro", "plan", "alley", "admin", "study", "dorm", "sport", "outro"] as const).map((key) => ({
  key,
  label: `journey.scene.${key}` as const,
}));
