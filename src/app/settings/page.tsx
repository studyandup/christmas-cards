import type { Metadata } from "next";
import { SettingsPage } from "@/components/settings/SettingsPage";

export const metadata: Metadata = {
  title: "设置 · 圣诞信",
  robots: { index: false, follow: false },
};

export default function SettingsRoutePage() {
  return <SettingsPage />;
}
