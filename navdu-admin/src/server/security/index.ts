/** Xavfsizlik moduli (B3 ommaviy endpointlari va admin uchun). */
export * from "./sanitize";
export * from "./html";
export * from "./ip";
export * from "./ids";
export * from "./rate-limit";
export * from "./incidents";
export * from "./audit";
export { sendTelegram, sendTelegramVia } from "./telegram";

/** Ommaviy POST tanasi uchun maksimal hajm (bayt). */
export const MAX_BODY_BYTES = 8 * 1024;
