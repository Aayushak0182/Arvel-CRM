"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";

type CallbackState = "connecting" | "success" | "error";

export default function WhatsAppCallbackPage() {
  const [state, setState] = useState<CallbackState>("connecting");
  const [message, setMessage] = useState("Completing Meta WhatsApp connection...");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const error = params.get("error_description") || params.get("error");

    if (error || !code) {
      setState("error");
      setMessage(error || "Meta did not return a connection code.");
      return;
    }

    fetch("/api/whatsapp/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        redirectUri: `${window.location.origin}/whatsapp/callback`,
      }),
    })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok) throw new Error(json.error || "Meta connection failed.");
        setState("success");
        setMessage(json.warning || "WhatsApp is connected. This window will close automatically.");
        window.opener?.postMessage({ type: "arvel-whatsapp-connected" }, window.location.origin);
        window.setTimeout(() => window.close(), 900);
      })
      .catch((connectionError: Error) => {
        setState("error");
        setMessage(connectionError.message);
      });
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#fcfaff] via-[#f4eeff] to-white p-6">
      <section className="w-full max-w-md rounded-3xl border border-purple-100 bg-white p-8 text-center shadow-xl shadow-purple-900/10">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
          {state === "connecting" && <Loader2 className="h-6 w-6 animate-spin" />}
          {state === "success" && <CheckCircle2 className="h-7 w-7 text-emerald-600" />}
          {state === "error" && <XCircle className="h-7 w-7 text-rose-600" />}
        </div>
        <h1 className="mt-5 text-lg font-extrabold text-slate-900">
          {state === "connecting" ? "Connecting WhatsApp" : state === "success" ? "WhatsApp Connected" : "Connection Failed"}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{message}</p>
        {state === "error" && (
          <button
            type="button"
            onClick={() => window.close()}
            className="mt-5 rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700"
          >
            Close window
          </button>
        )}
      </section>
    </main>
  );
}
