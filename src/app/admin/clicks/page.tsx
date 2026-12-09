import type { Metadata } from "next";
import { ClickStats } from "@/components/admin/ClickStats";

export const metadata: Metadata = {
  title: "点击统计 · 后台",
  robots: { index: false, follow: false },
};

export default function AdminClicksPage() {
  return <ClickStats />;
}
