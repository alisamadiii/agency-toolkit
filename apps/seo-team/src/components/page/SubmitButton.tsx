"use client";
import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

/** A form's submit button that shows it is working while the form's action runs. For server-rendered forms. */
export function SubmitButton({ busyText, children, ...rest }: ComponentProps<"button"> & { busyText?: string }) {
  const { pending } = useFormStatus();
  return <button {...rest} type="submit" disabled={pending || rest.disabled} aria-busy={pending}>{pending && busyText ? busyText : children}</button>;
}
