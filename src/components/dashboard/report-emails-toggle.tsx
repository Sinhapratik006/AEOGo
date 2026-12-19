"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/client/api";
import { buttonClasses } from "../ui";

export function ReportEmailsToggle({ websiteId, enabled }: { websiteId: string; enabled: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setPending(true);
    setError(null);
    try {
      await api(`/api/websites/${websiteId}`, { method: "PATCH", body: { reportEmails: !enabled } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={toggle} disabled={pending} className={buttonClasses("secondary", "sm")}>
        {enabled ? "Turn off emails" : "Turn on emails"}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
