"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errorMessage } from "@/lib/client/api";
import { DEPLOY_MINUTES } from "@/lib/constants";
import { Spinner } from "../form";
import { buttonClasses, Card } from "../ui";
import { CopyButton } from "./draft-actions";

function CopyRow({ label, value, hidden }: { label: string; value: string; hidden?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-28 shrink-0 text-ink-500">{label}</span>
      <code className="min-w-0 flex-1 truncate rounded bg-ink-50 px-2 py-1 text-xs text-ink-800">{hidden ? "•".repeat(24) : value}</code>
      <CopyButton text={value} />
    </div>
  );
}

/** Connects a GitHub repo through a webhook, and shows how to set it up. */
export function RepoConnection({
  websiteId,
  webhookUrl,
  secret,
  repoName,
  deployMinutes,
  localOnly,
}: {
  websiteId: string;
  webhookUrl: string;
  secret: string | null;
  /** Set once GitHub has reached us. */
  repoName: string | null;
  deployMinutes: number;
  /** GitHub can't reach this address (local development). */
  localOnly: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "PATCH" | "DELETE", body?: unknown) {
    setPending(true);
    setError(null);
    try {
      await api(`/api/websites/${websiteId}/repo`, { method, body });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="space-y-4 p-5 text-sm">
      <div>
        <h2 className="text-lg font-semibold text-ink-900">
          {repoName ? `Checking every push to ${repoName}` : "Check every commit"}
        </h2>
        <p className="mt-1 text-ink-600">
          {repoName
            ? "When you push to your main branch, we wait for your site to deploy, check the live pages and list the fixes it needs."
            : "Connect your website's GitHub repo. After each push to your main branch we check your live site and list the AEO, SEO and GEO fixes it needs. This webhook only sends us commit titles, never your code."}
        </p>
      </div>

      {secret && !repoName && (
        <>
          <ol className="list-decimal space-y-1.5 pl-5 text-ink-800">
            <li>On GitHub, open your repo and go to Settings → Webhooks → Add webhook.</li>
            <li>Paste the payload URL and secret below.</li>
            <li>Set the content type to application/json and keep &ldquo;Just the push event&rdquo; selected.</li>
            <li>Click Add webhook, then reload this page.</li>
          </ol>
          <div className="space-y-2">
            <CopyRow label="Payload URL" value={webhookUrl} />
            <CopyRow label="Secret" value={secret} hidden />
          </div>
          {localOnly && (
            <p className="text-amber-800">
              This app is running on a local address, which GitHub can&apos;t reach. Set this up on your live site instead.
            </p>
          )}
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {!secret ? (
          <button type="button" disabled={pending} onClick={() => send("POST")} className={buttonClasses("primary", "sm")}>
            {pending && <Spinner />} Set up commit checks
          </button>
        ) : (
          <>
            <label className="flex items-center gap-2 text-ink-700">
              My site is live
              <select
                value={deployMinutes}
                disabled={pending}
                onChange={(e) => send("PATCH", { deployMinutes: Number(e.target.value) })}
                className="rounded-lg bg-surface px-2 py-1 ring-1 ring-ink-300 ring-inset"
              >
                {DEPLOY_MINUTES.map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
              after a push
            </label>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                if (window.confirm("Disconnect this repo? New commits won't be checked. Your timeline is kept.")) void send("DELETE");
              }}
              className={buttonClasses("ghost", "sm")}
            >
              Disconnect
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-rose-600">
          {error}
        </p>
      )}
    </Card>
  );
}
