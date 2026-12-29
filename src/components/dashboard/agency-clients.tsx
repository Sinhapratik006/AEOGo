"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AUDIT_SCHEDULES, CREDIT_COSTS } from "@/lib/agency-plans";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import type { AuditSchedule } from "@/lib/constants";
import { Field, FormError, Spinner } from "../form";
import { buttonClasses, cn } from "../ui";

const SELECT = "rounded-lg bg-surface text-sm text-ink-900 ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:outline-none";
const SCHEDULES = Object.entries(AUDIT_SCHEDULES) as Array<[AuditSchedule, string]>;

function ScheduleOptions() {
  return SCHEDULES.map(([id, label]) => (
    <option key={id} value={id}>
      {label}
    </option>
  ));
}

export function AddClientForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [clientName, setClientName] = useState("");
  const [schedule, setSchedule] = useState<AuditSchedule>("weekly");
  const [pending, setPending] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Why the website didn't load, when it can be added anyway. */
  const [unreachable, setUnreachable] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  async function add(skipReachabilityCheck: boolean) {
    setPending(true);
    setUrlError(null);
    setError(null);
    setUnreachable(false);
    setAdded(null);
    try {
      const { auditId } = await api<{ auditId: string | null }>("/api/agency/clients", {
        body: { url, clientName, schedule, skipReachabilityCheck },
      });
      setAdded(
        auditId ? "Client added. The first audit is starting." : "Client added. No audit was started: you're out of credits, or one was already running.",
      );
      setUrl("");
      setClientName("");
      router.refresh();
    } catch (err) {
      setUnreachable(err instanceof ApiError && err.code === "UNREACHABLE");
      if (err instanceof ApiError && err.field === "url") setUrlError(err.message);
      else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void add(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <div className="grid gap-4 md:grid-cols-[2fr_2fr_auto_auto] md:items-start">
        <Field
          id="client-url"
          label="Website address"
          placeholder="example.com"
          inputMode="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setUnreachable(false);
            setUrlError(null);
          }}
          error={urlError}
          required
        />
        <Field
          id="client-name"
          label="Client name (optional)"
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          maxLength={100}
        />
        <div>
          <label htmlFor="client-schedule" className="block text-sm font-medium text-ink-800">
            Audits
          </label>
          <select
            id="client-schedule"
            value={schedule}
            onChange={(e) => setSchedule(e.target.value as AuditSchedule)}
            className={cn(SELECT, "mt-1.5 block w-full px-3 py-2")}
          >
            <ScheduleOptions />
          </select>
        </div>
        <button type="submit" disabled={pending || !url.trim()} className={cn(buttonClasses("primary"), "md:mt-[1.625rem]")}>
          {pending && <Spinner />}
          Add client
        </button>
      </div>
      {unreachable && (
        <button type="button" disabled={pending} onClick={() => void add(true)} className={buttonClasses("secondary", "sm")}>
          Add it anyway
        </button>
      )}
      <FormError message={error} />
      <p role="status" className={cn("text-sm", added ? "text-emerald-600" : "text-ink-500")}>
        {added ?? `The first audit starts right away. Every audit costs ${CREDIT_COSTS.audit} credit.`}
      </p>
    </form>
  );
}

/** Saves a new audit schedule as soon as it's picked. */
export function ClientScheduleSelect({ websiteId, domain, schedule }: { websiteId: string; domain: string; schedule: AuditSchedule }) {
  const router = useRouter();
  const [value, setValue] = useState(schedule);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: AuditSchedule) {
    setValue(next);
    setPending(true);
    setError(null);
    try {
      await api(`/api/agency/clients/${websiteId}`, { method: "PATCH", body: { schedule: next } });
      router.refresh();
    } catch (err) {
      setValue(value);
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <select
        aria-label={`How often ${domain} is audited`}
        value={value}
        disabled={pending}
        onChange={(e) => void change(e.target.value as AuditSchedule)}
        className={cn(SELECT, "px-2 py-1")}
      >
        <ScheduleOptions />
      </select>
      {error && (
        <p role="alert" className="mt-1 max-w-48 text-xs text-rose-600">
          {error}
        </p>
      )}
    </>
  );
}

/** The client's name, editable in place. */
export function ClientName({ websiteId, name }: { websiteId: string; name: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api(`/api/agency/clients/${websiteId}`, { method: "PATCH", body: { clientName: value } });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!editing) {
    return (
      <p className="mt-1 text-sm text-ink-600">
        {name ?? "No client name"}{" "}
        <button type="button" onClick={() => setEditing(true)} className="ml-1 font-medium text-aurora-600 hover:underline">
          {name ? "Rename" : "Add one"}
        </button>
      </p>
    );
  }
  return (
    <form onSubmit={save} className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          aria-label="Client name"
          autoFocus
          value={value}
          maxLength={100}
          onChange={(e) => setValue(e.target.value)}
          className={cn(SELECT, "px-3 py-1.5")}
        />
        <button type="submit" disabled={pending} className={buttonClasses("primary", "sm")}>
          {pending && <Spinner />}
          Save
        </button>
        <button
          type="button"
          onClick={() => {
            setValue(name ?? "");
            setError(null);
            setEditing(false);
          }}
          className={buttonClasses("ghost", "sm")}
        >
          Cancel
        </button>
      </div>
      <FormError message={error} />
    </form>
  );
}
