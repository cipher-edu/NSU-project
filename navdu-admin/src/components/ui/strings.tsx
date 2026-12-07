"use client";

import { createContext, useContext } from "react";

/**
 * UI kit strings. Components never hard-code user-facing text: they read from this dictionary.
 * ru/en: pass another dictionary to <UiStringsProvider value={...}>.
 */
export const uiStringsUz = {
  close: "Yopish",
  cancel: "Bekor qilish",
  confirm: "Tasdiqlash",
  save: "Saqlash",
  delete: "O'chirish",
  loading: "Yuklanmoqda…",
  search: "Qidirish…",
  noResults: "Hech narsa topilmadi",
  clear: "Tozalash",
  retry: "Qayta urinish",
  errorTitle: "Ma'lumotlarni yuklab bo'lmadi",
  emptyTitle: "Hozircha yozuv yo'q",
  selectPlaceholder: "Tanlang…",
  selectedCount: (n: number) => `${n} ta tanlandi`,
  selectAll: "Hammasini tanlash",
  selectRow: "Qatorni tanlash",
  columns: "Ustunlar",
  density: "Zichlik",
  densityCompact: "Ixcham",
  densityComfortable: "Qulay",
  sortAsc: "o'sish bo'yicha",
  sortDesc: "kamayish bo'yicha",
  rowsPerPage: "Sahifada",
  pageOf: (from: number, to: number, total: number) => `${from}–${to} / ${total}`,
  prevPage: "Oldingi sahifa",
  nextPage: "Keyingi sahifa",
  page: (n: number) => `${n}-sahifa`,
  increase: "Oshirish",
  decrease: "Kamaytirish",
  currency: "so'm",
  required: "majburiy",
  optional: "ixtiyoriy",
  missingTranslation: "Tarjima yo'q",
  dropFiles: "Faylni shu yerga tashlang yoki",
  browse: "tanlang",
  replace: "Almashtirish",
  remove: "Olib tashlash",
  fileTypes: (accept: string) => `Ruxsat etilgan: ${accept}`,
  pickDate: "Sanani tanlang",
  today: "Bugun",
  prevMonth: "Oldingi oy",
  nextMonth: "Keyingi oy",
  months: ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"],
  weekdaysShort: ["Du", "Se", "Ch", "Pa", "Ju", "Sh", "Ya"],
  breadcrumbs: "Yo'l",
  notifications: "Bildirishnomalar",
  more: "Yana",
  pagination: "Sahifalash",
  add: "Qo'shish",
} as const;

export type UiStrings = { [K in keyof typeof uiStringsUz]: (typeof uiStringsUz)[K] extends (...a: infer A) => string ? (...a: A) => string : (typeof uiStringsUz)[K] extends readonly string[] ? readonly string[] : string };

const Ctx = createContext<UiStrings>(uiStringsUz);

export function UiStringsProvider({ value, children }: { value: UiStrings; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useUiStrings(): UiStrings {
  return useContext(Ctx);
}
