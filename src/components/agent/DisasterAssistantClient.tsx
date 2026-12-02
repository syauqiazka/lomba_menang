"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import gsap from "gsap";
import { SafeMarkdown } from "@/components/agent/SafeMarkdown";

interface AgentHealth {
  configured: boolean;
  mcpSecretConfigured?: boolean;
  model: string;
  mcpServers: Array<{
    id: string;
    name: string;
    endpoint: string;
    scope: string;
  }>;
  zeroTrustAuth: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
  toolsUsed?: string[];
  durationMs?: number;
  model?: string;
  mode?: "adk-gemini" | "mcp-direct-fallback";
  fallbackNotice?: string;
}

const QUICK_PROMPTS = [
  "Apa kejadian bencana dan gempabumi terkini di Indonesia hari ini?",
  "Provinsi mana yang mengalami kenaikan tren bencana tertinggi minggu ini?",
  "Cek status akses bantuan dan detail kejadian di wilayah Papua Selatan atau NTT.",
  "Layer bahaya inaRISK apa saja yang tersedia dan sumber data resmi apa yang dipakai?",
];

export function DisasterAssistantClient() {
  const [health, setHealth] = useState<AgentHealth | null>(null);
  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const msgCounterRef = useRef(0);
  const chatThreadRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length === 0) return;
    const thread = chatThreadRef.current;
    if (!thread) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const bubbles = thread.querySelectorAll(".chat-bubble");
    const lastBubble = bubbles[bubbles.length - 1];
    if (!lastBubble) return;

    const tween = gsap.fromTo(
      lastBubble,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.32, ease: "power2.out", clearProps: "transform,opacity,visibility" },
    );

    return () => {
      tween.kill();
    };
  }, [messages.length]);

  function nextMsgId(prefix: string): string {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  }

  useEffect(() => {
    let active = true;
    fetch("/api/agent", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: AgentHealth | null) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {
        // Ignore initial health probe error; handled on submit
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitQuestion(rawQuestion: string) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isLoading) return;

    const historyPayload = messages
      .filter((m): m is ChatMessage & { role: "user" | "assistant" } =>
        m.role === "user" || m.role === "assistant"
      )
      .slice(-6)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 1800),
      }));

    const userMsg: ChatMessage = {
      id: nextMsgId("user"),
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history: historyPayload,
        }),
      });

      const data = (await res.json()) as {
        answer?: string;
        model?: string;
        toolsUsed?: string[];
        durationMs?: number;
        mode?: "adk-gemini" | "mcp-direct-fallback";
        fallbackNotice?: string;
        error?: { code?: string; message?: string };
      };

      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("err"),
            role: "error",
            content:
              data.error?.message ??
              "Gagal memproses permintaan asisten. Silakan coba lagi.",
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("asst"),
            role: "assistant",
            content: data.answer ?? "",
            toolsUsed: data.toolsUsed ?? [],
            durationMs: data.durationMs,
            model: data.model,
            mode: data.mode,
            fallbackNotice: data.fallbackNotice,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: nextMsgId("err"),
          role: "error",
          content: "Koneksi jaringan ke server asisten terputus.",
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitQuestion(question);
  }

  function handleResetConversation() {
    if (isLoading) return;
    setMessages([]);
  }

  return (
    <div className="space-y-6">
      {/* Architecture Status Strip */}
      <section
        className="rounded-xl border border-border bg-white p-4 sm:p-5"
        aria-label="Status arsitektur agen AI"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-primary">
              Arsitektur Google ADK + 2 Zero-Trust MCP Server
            </h2>
            <p className="text-xs text-secondary-text">
              Orkestrasi read-only dengan token HMAC-SHA256 jangka pendek per permintaan.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              health?.configured
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.configured ? "bg-emerald-600" : "bg-amber-500"
              }`}
              aria-hidden="true"
            />
            {health
              ? health.configured
                ? `Siap (${health.model})`
                : "Menunggu GEMINI_API_KEY"
              : "Memeriksa status..."}
          </span>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-sky-200/80 bg-sky-50/70 p-3">
            <div className="font-semibold text-sky-950">1. ADK LlmAgent</div>
            <div className="text-sky-900/80 mt-0.5">
              Gemini ({health?.model ?? "gemini-2.5-flash"}) · Perencanaan &amp; sintesis
            </div>
          </div>
          <div className="rounded-lg border border-teal-200/80 bg-teal-50/70 p-3">
            <div className="font-semibold text-teal-950">2. MCP Data Bencana</div>
            <div className="text-teal-900/80 mt-0.5">
              Streamable HTTP · BMKG, BNPB, MAGMA, FIRMS, Tren
            </div>
          </div>
          <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 p-3">
            <div className="font-semibold text-amber-950">3. MCP Geospasial &amp; inaRISK</div>
            <div className="text-amber-900/80 mt-0.5">
              Streamable HTTP · Cari wilayah, radius insiden, inaRISK
            </div>
          </div>
        </div>
      </section>

      {/* Setup Banner if API Key not configured */}
      {health && !health.configured && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-semibold">Konfigurasi Gratis Diperlukan (GEMINI_API_KEY)</p>
          <p className="mt-1 text-amber-900">
            Kedua server MCP dan proteksi Zero-Trust sudah aktif, namun{" "}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              GEMINI_API_KEY
            </code>{" "}
            belum diatur di <code className="font-mono text-xs">.env</code>. Buat API key gratis dari
            Google AI Studio tanpa kartu kredit, lalu tambahkan ke <code className="font-mono text-xs">.env</code>.
          </p>
        </div>
      )}

      {/* Quick Prompts */}
      <section aria-label="Contoh pertanyaan cepat">
        <p className="text-xs font-medium uppercase tracking-wider text-secondary-text mb-2.5">
          Pertanyaan Cepat
        </p>
        <div className="flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => void submitQuestion(prompt)}
              className="min-h-[44px] rounded-lg border border-border bg-white px-3.5 py-2 text-left text-xs font-medium text-primary hover:bg-primary/5 hover:border-primary/40 transition-colors disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </section>

      {/* Chat Transcript */}
      <section
        className="rounded-xl border border-border bg-white p-4 sm:p-6 min-h-[340px] flex flex-col justify-between gap-4"
        aria-label="Percakapan dengan asisten bencana"
      >
        <div>
          {/* Chat Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-border/80">
            <div className="flex flex-wrap items-center gap-3 text-xs text-secondary-text">
              <span className="font-medium text-primary">Sesi Tanya Jawab Multi-Giliran</span>
              <span aria-hidden="true">·</span>
              <Link href="/peta" className="underline text-primary hover:opacity-80">
                Lihat Peta
              </Link>
              <Link href="/tren" className="underline text-primary hover:opacity-80">
                Lihat Tren
              </Link>
            </div>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetConversation}
                disabled={isLoading}
                className="min-h-[44px] rounded-lg border border-border bg-secondary-background/60 px-3 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors disabled:opacity-40"
              >
                Percakapan Baru
              </button>
            )}
          </div>

          <div ref={chatThreadRef} className="space-y-4">
            {messages.length === 0 ? (
              <div className="py-10 text-center text-sm text-secondary-text">
                <p className="font-medium text-primary">
                  Ajukan pertanyaan seputar bencana, tren wilayah, atau status akses bantuan.
                </p>
                <p className="mt-1 text-xs">
                  Setiap jawaban diambil langsung dari sumber resmi melalui tool MCP terotorisasi.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`chat-bubble rounded-xl p-4 text-sm leading-relaxed ${
                    msg.role === "user"
                      ? "ml-auto max-w-[85%] bg-primary text-white"
                      : msg.role === "error"
                        ? "border border-red-200 bg-red-50 text-red-900"
                        : "border border-border bg-[#faf9f5] text-primary-text"
                  }`}
                >
                  {msg.role === "assistant" ? (
                    <SafeMarkdown content={msg.content} />
                  ) : (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  )}

                  {msg.role === "assistant" && msg.fallbackNotice && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900">
                      {msg.fallbackNotice}
                    </div>
                  )}

                  {msg.role === "assistant" && (
                    <div className="mt-3 pt-2.5 border-t border-border/70 flex flex-wrap items-center gap-2 text-[11px] text-secondary-text">
                      {msg.toolsUsed && msg.toolsUsed.length > 0 ? (
                        <>
                          <span className="font-medium text-primary">Tool MCP:</span>
                          {msg.toolsUsed.map((tool) => (
                            <span
                              key={tool}
                              className="rounded-md border border-border bg-white px-2 py-0.5 font-mono text-[11px] text-primary"
                            >
                              {tool}
                            </span>
                          ))}
                        </>
                      ) : (
                        <span>Dijawab tanpa pemanggilan tool eksternal</span>
                      )}
                      {typeof msg.durationMs === "number" && (
                        <span className="ml-auto font-mono">
                          {(msg.durationMs / 1000).toFixed(1)}s
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}

            {isLoading && (
              <div className="rounded-xl border border-border bg-secondary-background/40 p-4 text-sm text-secondary-text">
                Sedang menganalisis data melalui server MCP resmi...
              </div>
            )}
          </div>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="pt-3 border-t border-border flex flex-col sm:flex-row gap-2.5">
          <label htmlFor="agent-question-input" className="sr-only">
            Tulis pertanyaan Anda tentang bencana di Indonesia
          </label>
          <input
            id="agent-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Contoh: Bagaimana kondisi gempa dan banjir terbaru di Indonesia?"
            maxLength={1500}
            disabled={isLoading}
            className="min-h-[44px] flex-1 rounded-lg border border-border bg-white px-3.5 py-2 text-sm text-primary placeholder:text-secondary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          />
          <button
            type="submit"
            disabled={isLoading || !question.trim()}
            className="min-h-[44px] rounded-lg bg-primary px-5 py-2 text-sm font-medium text-white hover:opacity-90 transition-opacity disabled:opacity-40"
          >
            {isLoading ? "Memproses..." : "Kirim"}
          </button>
        </form>
      </section>

      {/* Disclaimer */}
      <p className="text-xs text-secondary-text leading-relaxed">
        Catatan: Asisten ini hanya membaca data resmi publik (BMKG, BNPB, PVMBG MAGMA, NASA FIRMS, USGS, GDACS, SITABA PU) melalui endpoint MCP baca-saja. Untuk melihat visualisasi spasial lengkap, kunjungi{" "}
        <Link href="/peta" className="underline text-primary hover:opacity-80">
          Peta Nasional
        </Link>{" "}
        atau{" "}
        <Link href="/tren" className="underline text-primary hover:opacity-80">
          Tren Bencana
        </Link>
        .
      </p>
    </div>
  );
}
