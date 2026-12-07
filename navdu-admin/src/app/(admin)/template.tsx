import { ToastBridge } from "@/components/admin/_temp-ui";
import { SignalCenter } from "@/components/admin/SignalCenter";
import "@/components/admin/admin-overrides.css";

/** D2: har bir (admin) sahifasi uchun umumiy klient ko'priklari (toast, yangi buyurtma/ariza signali). Layout D1'niki. */
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ToastBridge />
      <SignalCenter />
      {children}
    </>
  );
}
