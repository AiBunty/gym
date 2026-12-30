"use client";

import { notFound } from "next/navigation";
import OperationsConsole, { type OperationsTab } from "@/components/admin/OperationsConsole";

const SECTION_MAP: Record<string, OperationsTab> = {
  overview: "dashboard",
  trial: "trial",
  payment: "payment",
  "pt-leads": "pt",
  reports: "reports",
  "lap-reports": "lapReports",
  "shake-approvals": "shakeApprovals",
  packages: "packages",
  rules: "rules",
  audit: "audit",
};

export default function AdminOperationsSectionPage({ params }: { params: { section: string } }) {
  const tab = SECTION_MAP[String(params.section || "").toLowerCase()];
  if (!tab) notFound();
  return <OperationsConsole tab={tab} />;
}
