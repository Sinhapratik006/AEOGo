"use client";

import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { LOGO_MAX_BYTES, LOGO_TYPES } from "@/lib/branding";
import { api, errorMessage } from "@/lib/client/api";
import { Field, FormError, Spinner } from "../form";
import { buttonClasses, cn } from "../ui";
import { CopyButton } from "./draft-actions";
import { ActionButton } from "./website-actions";

export function ReportLinkActions({ websiteId, url }: { websiteId: string; url: string | null }) {
  const router = useRouter();
  const path = `/api/agency/clients/${websiteId}/report`;
  if (!url) {
    return (
      <ActionButton
        variant="primary"
        onAction={async () => {
          await api(path);
          router.refresh();
        }}
      >
        Create report link
      </ActionButton>
    );
  }
  return (
    <div className="space-y-3">
      <input
        readOnly
        aria-label="Report link"
        value={url}
        onFocus={(e) => e.target.select()}
        className="block w-full rounded-lg bg-ink-50 px-3 py-2 font-mono text-xs text-ink-700 ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:outline-none"
      />
      <div className="flex flex-wrap gap-2">
        <CopyButton text={url} label="Copy link" />
        <a href={url} target="_blank" rel="noopener noreferrer" className={buttonClasses("secondary", "sm")}>
          Open report
        </a>
        <ActionButton
          variant="ghost"
          confirmText="Turn off this link? It stops working for everyone who has it. A new link will have a different address."
          onAction={async () => {
            await api(path, { method: "DELETE" });
            router.refresh();
          }}
        >
          Turn off link
        </ActionButton>
      </div>
    </div>
  );
}

const DEFAULT_ACCENT = "#2563eb";

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("The file couldn't be read."));
    reader.readAsDataURL(file);
  });
}

export function BrandingForm({ name, accentColor, logoUrl }: { name: string; accentColor: string | null; logoUrl: string | null }) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState(name);
  const [accent, setAccent] = useState(accentColor ?? DEFAULT_ACCENT);
  /** Undefined: keep the saved logo. Null: remove it. */
  const [logo, setLogo] = useState<{ data: string; preview: string } | null | undefined>(undefined);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const preview = logo === undefined ? logoUrl : (logo?.preview ?? null);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // Picking the same file again must count as a change.
    if (!file) return;
    setSaved(false);
    if (file.size > LOGO_MAX_BYTES) return setError(`The logo can be up to ${LOGO_MAX_BYTES / 1024} KB.`);
    try {
      const data = await readBase64(file);
      setLogo({ data, preview: `data:${file.type};base64,${data}` });
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await api("/api/agency/branding", { body: { displayName, accentColor: accent, logo: logo === undefined ? undefined : (logo?.data ?? null) } });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-[2fr_1fr]">
        <Field
          id="brand-name"
          label="Name on reports"
          value={displayName}
          maxLength={100}
          onChange={(e) => {
            setDisplayName(e.target.value);
            setSaved(false);
          }}
        />
        <div>
          <label htmlFor="brand-accent" className="block text-sm font-medium text-ink-800">
            Color
          </label>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              id="brand-accent"
              type="color"
              value={accent}
              onChange={(e) => {
                setAccent(e.target.value);
                setSaved(false);
              }}
              className="h-9 w-14 cursor-pointer rounded-lg bg-surface p-1 ring-1 ring-ink-300 ring-inset"
            />
            <span className="font-mono text-sm text-ink-600">{accent}</span>
          </div>
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-ink-800">Logo</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-3">
          {preview && (
            <span className="inline-flex rounded-lg bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a private image of unknown size */}
              <img src={preview} alt="Your logo" className="h-10 max-w-60 object-contain" />
            </span>
          )}
          <label className={cn(buttonClasses("secondary", "sm"), "cursor-pointer has-focus-visible:ring-2 has-focus-visible:ring-aurora-600")}>
            {preview ? "Replace" : "Choose a file"}
            <input type="file" accept={LOGO_TYPES.join(",")} onChange={pick} className="sr-only" />
          </label>
          {preview && (
            <button
              type="button"
              onClick={() => {
                setLogo(null);
                setSaved(false);
              }}
              className={buttonClasses("ghost", "sm")}
            >
              Remove
            </button>
          )}
        </div>
        <p className="mt-1.5 text-xs text-ink-500">
          PNG, JPEG or WebP, up to {LOGO_MAX_BYTES / 1024} KB. Reports have a white background.
        </p>
      </div>
      <FormError message={error} />
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClasses("primary")}>
          {pending && <Spinner />}
          Save branding
        </button>
        <span role="status" className="text-sm text-emerald-600">
          {saved && "Saved."}
        </span>
      </div>
    </form>
  );
}
