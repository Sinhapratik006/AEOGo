"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { FormError, Spinner } from "../form";
import { buttonClasses, Card } from "../ui";

const INPUT =
  "block w-full rounded-lg border-0 px-3 py-2 text-sm text-ink-900 shadow-sm ring-1 ring-ink-300 ring-inset placeholder:text-ink-400 focus:ring-2 focus:ring-aurora-600 focus:ring-inset focus:outline-none";

/** One value per plan slot; unused slots are blank. */
const slots = (values: string[], count: number) => Array.from({ length: count }, (_, i) => values[i] ?? "");

function SlotInputs({
  label,
  values,
  onChange,
  placeholder,
  maxLength,
}: {
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
  maxLength: number;
}) {
  return (
    <ol className="space-y-2">
      {values.map((value, i) => (
        <li key={i}>
          <input
            aria-label={`${label} ${i + 1}`}
            value={value}
            maxLength={maxLength}
            placeholder={placeholder}
            onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
            className={INPUT}
          />
        </li>
      ))}
    </ol>
  );
}

export function TrackingForm({
  websiteId,
  initialQuestions,
  initialCompetitors,
  maxQuestions,
  maxCompetitors,
  maxQuestionLength,
  suggestions,
}: {
  websiteId: string;
  initialQuestions: string[];
  initialCompetitors: string[];
  maxQuestions: number;
  maxCompetitors: number;
  maxQuestionLength: number;
  /** Domains AI cited in the last audit. */
  suggestions: string[];
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState(() => slots(initialQuestions, maxQuestions));
  const [competitors, setCompetitors] = useState(() => slots(initialCompetitors, maxCompetitors));
  const [error, setError] = useState<{ field?: string; message: string } | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  const firstFree = competitors.findIndex((c) => !c.trim());
  const unused = suggestions.filter((s) => !competitors.some((c) => c.trim().toLowerCase() === s));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    setPending(true);
    try {
      const res = await api<{ questions: string[] | null; competitors: string[] }>(`/api/websites/${websiteId}/tracking`, {
        method: "PATCH",
        body: { questions, competitors },
      });
      setQuestions(slots(res.questions ?? [], maxQuestions));
      setCompetitors(slots(res.competitors, maxCompetitors));
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError({ field: err instanceof ApiError ? err.field : undefined, message: errorMessage(err) });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} onChange={() => setSaved(false)} className="space-y-6">
      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Questions to track</h2>
          <p className="mt-1 text-sm text-ink-600">
            Enter what your customers would ask an AI assistant. Leave your brand name out, because naming it makes AI talk
            about you and inflates the result. Clear every question to let AI pick them.
          </p>
        </div>
        <SlotInputs
          label="Question"
          values={questions}
          onChange={setQuestions}
          placeholder="Best accounting software for freelancers?"
          maxLength={maxQuestionLength}
        />
        <FormError message={error?.field === "questions" ? error.message : null} />
      </Card>

      <Card className="space-y-4 p-5">
        <div>
          <h2 className="text-lg font-semibold text-ink-900">Competitors to compare with</h2>
          <p className="mt-1 text-sm text-ink-600">
            We count how often AI cites each of these websites for your questions, next to how often it cites you.
          </p>
        </div>
        <SlotInputs label="Competitor" values={competitors} onChange={setCompetitors} placeholder="competitor.com" maxLength={253} />
        {unused.length > 0 && firstFree !== -1 && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
            <span>AI cited these last time:</span>
            {unused.map((domain) => (
              <button
                key={domain}
                type="button"
                className={buttonClasses("secondary", "sm")}
                onClick={() => {
                  setSaved(false);
                  setCompetitors(competitors.map((c, i) => (i === firstFree ? domain : c)));
                }}
              >
                + {domain}
              </button>
            ))}
          </div>
        )}
        <FormError message={error?.field === "competitors" ? error.message : null} />
      </Card>

      <FormError message={error && !error.field ? error.message : null} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={buttonClasses("primary")}>
          {pending && <Spinner />} Save
        </button>
        {saved && (
          <span role="status" className="text-sm text-emerald-600">
            Saved. Your next audit uses these.
          </span>
        )}
      </div>
      <p className="text-xs text-ink-500">
        Changing the questions restarts the comparison: your visibility score is compared again once two audits have used the
        same questions.
      </p>
    </form>
  );
}
