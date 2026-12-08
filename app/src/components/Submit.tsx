"use client";
import { useFormStatus } from "react-dom";

export function Submit({ children, className = "btn", pendingText = "Anchoring on-chain…" }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
