import React, { Suspense } from "react";
import { AdminVerificationsPanel } from "@/components/admin/admin-verifications-panel";

export default function AdminVerificationsPage() {
  return (
    <Suspense fallback={<div className="surface-card h-80 animate-pulse" />}>
      <AdminVerificationsPanel />
    </Suspense>
  );
}
