"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { DnsRecord } from "@/db/schema";
import { api, errorMessage } from "@/lib/client/api";
import { Field, Spinner } from "../form";
import { buttonClasses } from "../ui";
import { CopyButton } from "./draft-actions";
import { ActionButton } from "./website-actions";

const PATH = "/api/agency/domain";

export function DomainForm() {
  const router = useRouter();
  const [domain, setDomain] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api(PATH, { body: { domain } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={add} className="space-y-4">
      <Field
        id="report-domain"
        label="Subdomain"
        placeholder="reports.youragency.com"
        className="max-w-md"
        value={domain}
        error={error}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        maxLength={300}
        onChange={(e) => setDomain(e.target.value)}
      />
      <button type="submit" disabled={pending || !domain.trim()} className={buttonClasses("primary")}>
        {pending && <Spinner />}
        Add domain
      </button>
    </form>
  );
}

/** `root`: the registered domain, which most DNS providers add to record names themselves. */
export function DomainSetup({ domain, root, records, connected }: { domain: string; root: string; records: DnsRecord[]; connected: boolean }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const table = (
    <div className="space-y-2">
      <div className="relative overflow-x-auto rounded-lg border border-ink-200">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-ink-200 bg-ink-50 text-xs text-ink-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Type</th>
              <th scope="col" className="px-4 py-3 font-medium">Name</th>
              <th scope="col" className="px-4 py-3 font-medium">Value</th>
              <th scope="col" className="px-4 py-3"><span className="sr-only">Copy</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100 text-ink-700">
            {records.map((r) => (
              <tr key={r.name + r.value}>
                <td className="px-4 py-3">{r.type}</td>
                <td className="px-4 py-3 font-mono text-xs break-all">{r.name.slice(0, -root.length - 1)}</td>
                <td className="px-4 py-3 font-mono text-xs break-all">{r.value}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap"><CopyButton text={r.value} label="Copy value" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-500">
        If your DNS provider asks for full names, add <span className="font-mono">.{root}</span> to each one. On Cloudflare, set the CNAME
        to &quot;DNS only&quot;.
      </p>
    </div>
  );
  return (
    <div className="space-y-4">
      {connected ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-500 hover:text-ink-700">Show DNS records</summary>
          <div className="mt-2">{table}</div>
        </details>
      ) : (
        <>
          <p className="font-mono text-sm text-ink-900">{domain}</p>
          {table}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <ActionButton
          variant={connected ? "secondary" : "primary"}
          onAction={async () => {
            setMessage(null);
            const result = await api<{ message: string }>(PATH, { method: "PATCH" });
            setMessage(result.message);
            router.refresh();
          }}
        >
          {connected ? "Check again" : "Check DNS records"}
        </ActionButton>
        <ActionButton
          variant="ghost"
          confirmText={
            connected
              ? `Remove ${domain}? Report links that use it stop working, and clients need the new link from you.`
              : `Remove ${domain}?`
          }
          onAction={async () => {
            await api(PATH, { method: "DELETE" });
            router.refresh();
          }}
        >
          Remove domain
        </ActionButton>
      </div>
      <p role="status" className="text-sm text-ink-600 empty:hidden">
        {message}
      </p>
    </div>
  );
}
