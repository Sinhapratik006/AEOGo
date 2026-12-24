"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { api, ApiError, errorMessage } from "@/lib/client/api";
import { Field, FormError, Spinner } from "../form";
import { GoogleButton } from "./google-button";
import { buttonClasses } from "../ui";

export function SignupForm({ destination, loginHref }: { destination: string; loginHref: string }) {
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const googleHref = `/api/auth/google?next=${encodeURIComponent(destination)}`;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    if (password.length < 8) {
      setFieldErrors({ password: "Password must be at least 8 characters." });
      return;
    }
    const petName = String(form.get("petName") ?? "");
    if (petName.trim().length < 2) {
      setFieldErrors({ petName: "Please enter your pet's name." });
      return;
    }
    setPending(true);
    try {
      await api("/api/auth/signup", {
        body: { name: form.get("name"), email: form.get("email"), password, petName },
      });
      window.location.assign(destination);
    } catch (err) {
      if (err instanceof ApiError && err.field) setFieldErrors({ [err.field]: err.message });
      else setError(errorMessage(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate>
      <FormError message={error} />
      <Field id="name" name="name" label="Your name" autoComplete="name" required autoFocus error={fieldErrors.name} />
      <Field id="email" name="email" type="email" label="Work email" autoComplete="email" required error={fieldErrors.email} />
      <Field
        id="password"
        name="password"
        type="password"
        label="Password"
        autoComplete="new-password"
        required
        minLength={8}
        hint="At least 8 characters."
        error={fieldErrors.password}
      />
      <Field
        id="petName"
        name="petName"
        label="Security question: what is your pet's name?"
        autoComplete="off"
        required
        maxLength={50}
        hint="We'll ask this, together with the emailed link, if you ever reset your password. No pet? Pick a name you'll remember."
        error={fieldErrors.petName}
      />
      <button type="submit" disabled={pending} className={buttonClasses("primary", "lg") + " w-full"}>
        {pending && <Spinner />} Create account
      </button>
      <p className="text-center text-xs text-ink-500">— Or sign up with —</p>
      <GoogleButton href={googleHref} className="w-full" />
      <p className="text-center text-xs text-ink-500">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="underline hover:text-ink-700">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline hover:text-ink-700">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="text-center text-sm text-ink-600">
        Already have an account?{" "}
        <Link href={loginHref} className="font-semibold text-aurora-600 hover:text-aurora-500">
          Sign in
        </Link>
      </p>
    </form>
  );
}
