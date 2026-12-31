"use client";

import Link from "next/link";
import { useState } from "react";
import { passwordLink } from "./password-actions";

export type PasswordRequest = { id: string; name: string; org: string; org_id: string; email: string; phone: string | null; at: string; sent: boolean };

/** أصحاب المنشآت اللي طلبوا كلمة مرور جديدة. الرابط يروح لجوالهم المسجّل عندنا فقط. */
export function PasswordRequests({ list }: { list: PasswordRequest[] }) {
  const [links, setLinks] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  return (
    <section aria-labelledby="passwords" className="min-w-0 rounded-2xl border border-action bg-white p-4 sm:p-5 lg:col-span-2">
      <h2 id="passwords" className="font-bold">
        نسوا كلمة المرور ({list.length})
      </h2>
      <p className="mt-1 text-sm leading-6 text-muted">جهّز الرابط ثم أرسله لجوال صاحب المنشأة المسجّل. لا ترسله لرقم ثاني قبل ما تتأكد منه، لأن من معه الرابط يدخل الحساب.</p>
      <ul className="divide-y divide-line">
        {list.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-3">
            <Link href={`/hq/subscribers/${r.org_id}`} prefetch={false} className="min-w-0">
              <span className="block font-medium break-words">{r.org}</span>
              <span className="block text-sm break-all text-muted">
                {r.name}، {r.email}
                {r.sent && ". جهّزت له رابطاً قبل"}
              </span>
            </Link>
            {links[r.id] ? (
              <a href={links[r.id]} target="_blank" rel="noopener noreferrer" className="grid min-h-11 shrink-0 place-items-center rounded-xl bg-action px-4 font-bold text-white">
                أرسله واتساب
              </a>
            ) : r.phone ? (
              <button
                disabled={!!busy}
                onClick={async () => {
                  setBusy(r.id);
                  setError("");
                  const result = await passwordLink(r.id).catch(() => ({ error: "انقطع الاتصال. حاول مرة ثانية" }));
                  if ("error" in result) setError(result.error);
                  else setLinks({ ...links, [r.id]: result.link });
                  setBusy("");
                }}
                className="min-h-11 shrink-0 rounded-xl border border-action px-4 font-bold text-action disabled:opacity-60"
              >
                {busy === r.id ? "لحظة…" : "جهّز الرابط"}
              </button>
            ) : (
              <span className="shrink-0 text-sm text-muted">بدون جوال</span>
            )}
          </li>
        ))}
      </ul>
      <p role="alert" className="font-medium text-red-700 empty:hidden">
        {error}
      </p>
    </section>
  );
}
