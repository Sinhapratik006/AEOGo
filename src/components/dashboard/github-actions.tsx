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

export function OpenPullRequestButton({ websiteId, fixCount, retry }: { websiteId: string; fixCount: number; retry?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ message: string; url?: string } | null>(null);

  async function open() {
    setPending(true);
    setError(null);
    try {
      // The worker prepares and opens it; the page shows its progress.
      await api(`/api/websites/${websiteId}/github/pull-request`);
      router.refresh();
    } catch (err) {
      const url = err instanceof ApiError && typeof err.data.url === "string" ? err.data.url : undefined;
      setError({ message: errorMessage(err), url });
    } finally {
      setPending(false);
    }
  }

  const label = `${retry ? "Try again: open" : "Open"} pull request with ${fixCount} fix${fixCount === 1 ? "" : "es"}`;
  return (
    <div className="space-y-2">
      <button type="button" onClick={open} disabled={pending || fixCount === 0} className={buttonClasses("primary")}>
        {pending && <Spinner />}
        {label}
      </button>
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

/** Switch: crawlsite-si[bot] opens a pull request with the new fixes after each audit. */
export function AutoPullRequestSwitch({
  websiteId,
  on,
  limitText = "within your monthly allowance",
}: {
  websiteId: string;
  on: boolean;
  limitText?: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(on);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    const next = !value;
    setPending(true);
    setError(null);
    setValue(next);
    try {
      await api(`/api/websites/${websiteId}/github`, { method: "PATCH", body: { autoPullRequests: next } });
      router.refresh();
    } catch (err) {
      setValue(!next);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-1">
      <label className="flex cursor-pointer items-start gap-3 text-sm">
        <button
          type="button"
          role="switch"
          aria-checked={value}
          onClick={toggle}
          disabled={pending}
          className={cn(
            "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition",
            value ? "bg-accent" : "bg-ink-300",
          )}
        >
          <span className={cn("inline-block h-4 w-4 rounded-full bg-white shadow transition", value ? "translate-x-4" : "translate-x-0.5")} />
        </button>
        <span>
          <span className="font-medium text-ink-900">Open a pull request automatically after each audit</span>
          <span className="block text-ink-500">
            crawlsite-si[bot] sends the new fixes, keyword fixes included, as soon as an audit finishes. One pull request is open at a
            time, {limitText}.
          </span>
        </span>
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
