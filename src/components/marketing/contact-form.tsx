"use client";

import { useState, type FormEvent } from "react";
import { api, errorMessage } from "@/lib/client/api";
import { CONTACT_MESSAGE_MAX } from "@/lib/constants";
import { Field, FormError, Spinner } from "../form";
import { buttonClasses } from "../ui";

export function ContactForm() {
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setPending(true);
    try {
      await api("/api/contact", {
        body: { name: form.get("name"), email: form.get("email"), message: form.get("message") },
      });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-700">
        Thanks, your message has been sent. We&apos;ll reply by email.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <FormError message={error} />
      <Field id="name" name="name" label="Name" autoComplete="name" maxLength={100} required />
      <Field id="email" name="email" type="email" label="Email" autoComplete="email" maxLength={254} required />
      <div>
        <label htmlFor="message" className="block text-sm font-medium text-ink-800">
          Message
        </label>
        <textarea
          id="message"
          name="message"
          rows={7}
          maxLength={CONTACT_MESSAGE_MAX}
          required
          className="mt-1.5 block w-full resize-y rounded-lg border-0 bg-transparent px-3 py-2 text-sm text-ink-900 ring-1 ring-ink-300 ring-inset focus:ring-2 focus:ring-aurora-600 focus:outline-none focus:ring-inset"
        />
      </div>
      <button type="submit" disabled={pending} className={buttonClasses("primary", "lg")}>
        {pending && <Spinner />} Send message
      </button>
    </form>
  );
}
