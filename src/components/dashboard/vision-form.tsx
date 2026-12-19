"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MAX_POINT, MAX_POINTS, MAX_STATEMENT, type BrandVision } from "@/lib/aeo/brand-vision";
import { api, errorMessage } from "@/lib/client/api";
import { FormError, Spinner } from "../form";
import { buttonClasses, Card } from "../ui";

const INPUT =
  "block w-full rounded-lg border-0 px-3 py-2 text-sm text-ink-900 shadow-sm ring-1 ring-ink-300 ring-inset placeholder:text-ink-400 focus:ring-2 focus:ring-aurora-600 focus:ring-inset focus:outline-none";
const EXAMPLES = ["Fast setup without a developer", "Made for small restaurants", "Support in Hindi and English"];

const slots = (values: string[]) => Array.from({ length: MAX_POINTS }, (_, i) => values[i] ?? "");

export function VisionForm({ websiteId, initial, isSaved }: { websiteId: string; initial: BrandVision; isSaved: boolean }) {
  const router = useRouter();
  const [statement, setStatement] = useState(initial.statement);
  const [points, setPoints] = useState(() => slots(initial.knownFor));
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const res = await api<{ vision: BrandVision }>(`/api/websites/${websiteId}/vision`, {
        method: "PATCH",
        body: { statement, knownFor: points },
      });
      setStatement(res.vision.statement);
      setPoints(slots(res.vision.knownFor));
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="p-5">
      <form onSubmit={onSubmit} onChange={() => setSaved(false)} className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Your vision</h2>
          <p className="mt-1 text-sm text-ink-600">
            Write how you want ChatGPT, Claude and other AI assistants to describe you. We compare it with what they say now and
            show you what to change.
          </p>
        </div>
        <div>
          <label htmlFor="vision-statement" className="block text-sm font-medium text-ink-800">
            When someone asks AI about us, it should say:
          </label>
          <textarea
            id="vision-statement"
            rows={3}
            required
            maxLength={MAX_STATEMENT}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="What you do, who it's for, and what makes you different."
            className={`${INPUT} mt-1.5`}
          />
          {!isSaved && initial.statement && (
            <p className="mt-1.5 text-xs text-ink-500">We filled this in from your website. Change it to say what you want.</p>
          )}
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink-800">We want to be known for:</legend>
          <p className="mt-0.5 text-xs text-ink-500">One idea per line, up to {MAX_POINTS}. Each is checked on its own, so be specific and true.</p>
          <ol className="mt-2 space-y-2">
            {points.map((value, i) => (
              <li key={i}>
                <input
                  aria-label={`Known for ${i + 1}`}
                  value={value}
                  maxLength={MAX_POINT}
                  placeholder={EXAMPLES[i] ?? ""}
                  onChange={(e) => setPoints(points.map((p, j) => (j === i ? e.target.value : p)))}
                  className={INPUT}
                />
              </li>
            ))}
          </ol>
        </fieldset>
        <FormError message={error} />
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className={buttonClasses("primary", "sm")}>
            {pending && <Spinner />} Save vision
          </button>
          {saved && (
            <span role="status" className="text-sm text-emerald-600">
              Saved. Your next regular audit checks it.
            </span>
          )}
        </div>
      </form>
    </Card>
  );
}
