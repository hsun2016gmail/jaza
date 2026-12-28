"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-12 rounded-xl border border-line bg-white font-medium text-action"
    >
      طباعة
    </button>
  );
}
