"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { FormError, Spinner } from "../form";
import { buttonClasses, cn } from "../ui";

export function RepoPicker({ websiteId, repos, current }: { websiteId: string; repos: Array<{ fullName: string; private: boolean }>; current?: string | null }) {
  const router = useRouter();
  const [repo, setRepo] = useState(current ?? repos[0]?.fullName ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setPending(true);
    setError(null);
    try {
      await api(`/api/websites/${websiteId}/github`, { method: "PATCH", body: { repo } });
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <label htmlFor="github-repo" className="block text-sm font-medium text-ink-800">
        Repository with this website&apos;s code
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          id="github-repo"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          className="block w-full rounded-lg border-0 bg-transparent px-3 py-2 text-sm text-ink-900 ring-1 ring-inset ring-ink-300 focus:ring-2 focus:ring-aurora-600 focus:outline-none sm:max-w-sm"
        >
          {repos.map((r) => (
            <option key={r.fullName} value={r.fullName}>
              {r.fullName}
              {r.private ? " (private)" : ""}
            </option>
          ))}
        </select>
        <button type="button" onClick={save} disabled={pending || !repo} className={buttonClasses("primary")}>
          {pending && <Spinner />} Use this repository
        </button>
      </div>
      <FormError message={error} />
    </div>
  );
}

type ManualItem = { field: string; url: string; reason: string };

const FIELD_LABEL: Record<string, string> = {
  title: "Title",
  description: "Meta description",
  llms_txt: "llms.txt",
  robots_txt: "robots.txt",
  jsonld: "Schema markup",
  answer_summary: "Answer-first summary",
  faq: "FAQ section",
};

function pathOf(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

export function OpenPullRequestButton({ websiteId, fixCount }: { websiteId: string; fixCount: number }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; url?: string } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [manualItems, setManualItems] = useState<ManualItem[]>([]);
  const [opened, setOpened] = useState(false);

  async function open() {
    setPending(true);
    setError(null);
    setResult(null);
    setManualItems([]);
    try {
      const res = await api<{
        opened: boolean;
        url?: string;
        number?: number;
        changed?: number;
        manual: number;
        manualItems?: ManualItem[];
        message?: string;
      }>(`/api/websites/${websiteId}/github/pull-request`);
      setOpened(res.opened);
      setManualItems(res.opened ? [] : (res.manualItems ?? []));
      if (res.opened && res.url) {
        setResult(
          `Opened pull request #${res.number} with ${res.changed} change${res.changed === 1 ? "" : "s"}` +
            (res.manual ? `. ${res.manual} more ${res.manual === 1 ? "is" : "are"} listed in it to do by hand.` : "."),
        );
        window.open(res.url, "_blank", "noopener");
      } else {
        setResult(res.message ?? "No changes were needed.");
      }
      router.refresh();
    } catch (err) {
      const url = err instanceof ApiError && typeof err.data.url === "string" ? err.data.url : undefined;
      setError({ message: errorMessage(err), url });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={open} disabled={pending || fixCount === 0} className={buttonClasses("primary")}>
        {pending && <Spinner />}
        {pending ? "Opening pull request…" : `Open pull request with ${fixCount} fix${fixCount === 1 ? "" : "es"}`}
      </button>
      {pending && (
        <p className="text-xs text-ink-500">Reading your repository, and having AI place new content in your pages. This can take up to two minutes.</p>
      )}
      {result && (
        <p role="status" className={cn("animate-fade-up text-sm", opened ? "text-emerald-600" : "text-amber-700")}>
          {result}
        </p>
      )}
      {manualItems.length > 0 && (
        <div className="animate-fade-up rounded-lg bg-ink-50 p-3 text-sm ring-1 ring-ink-200">
          <p className="font-medium text-ink-800">To do by hand ({manualItems.length})</p>
          <ul className="mt-2 space-y-2">
            {manualItems.map((item, i) => (
              <li key={`${item.url}-${item.field}-${i}`}>
                <span className="font-medium text-ink-900">{FIELD_LABEL[item.field] ?? item.field}</span>
                <span className="text-ink-500"> · {pathOf(item.url)}</span>
                <p className="text-ink-600">{item.reason}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-500">
            The text for each one is on the website&apos;s All fixes tab, ready to copy.
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error.message}{" "}
          {error.url && (
            <a href={error.url} target="_blank" rel="noopener noreferrer" className="font-medium underline">
              View it on GitHub
            </a>
          )}
        </p>
      )}
    </div>
  );
}

export function DisconnectRepoButton({ websiteId, className }: { websiteId: string; className?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function disconnect() {
    if (!window.confirm("Stop opening pull requests for this website? The CrawlSite.si app stays installed on GitHub until you remove it there.")) return;
    setPending(true);
    try {
      await api(`/api/websites/${websiteId}/github`, { method: "DELETE" });
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <button type="button" onClick={disconnect} disabled={pending} className={cn("text-sm text-ink-500 hover:text-ink-800", className)}>
      {pending ? "Disconnecting…" : "Disconnect"}
    </button>
  );
}

export function DisconnectGithubButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function disconnect() {
    if (
      !window.confirm(
        "Disconnect GitHub from CrawlSite.si? Pull requests stop for all your websites. To remove the app's access completely, also uninstall CrawlSite.si in your GitHub settings under Applications.",
      )
    )
      return;
    setPending(true);
    try {
      await api("/api/github/connection", { method: "DELETE" });
      router.refresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <button type="button" onClick={disconnect} disabled={pending} className={buttonClasses("secondary", "sm")}>
      {pending && <Spinner />} Disconnect GitHub
    </button>
  );
}
