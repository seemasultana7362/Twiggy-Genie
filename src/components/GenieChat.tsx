"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "ai/react";
import ReactMarkdown from "react-markdown";
import {
  Send,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Bell,
  CloudSun,
  Users,
  Tag,
  RotateCcw,
  Wrench,
  ChevronDown,
  ShieldAlert,
  CheckCircle2,
} from "lucide-react";
import type { CartView, OrderRecord, OrderStatus, Profile } from "@/lib/types";
import { CartPanel } from "./CartPanel";

interface StatusBubble {
  id: string;
  orderId: string;
  restaurantName: string;
  status: OrderStatus;
  timestamp: string;
}

interface GenieChatProps {
  profile: Profile;
}

export function GenieChat({ profile }: GenieChatProps) {
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [offers, setOffers] = useState<
    Array<{
      id: string;
      code: string;
      badge: string;
      title: string;
      subtitle: string;
      prompt: string;
    }>
  >([]);
  const [weatherNote, setWeatherNote] = useState<string | null>(null);
  const [mealSlot, setMealSlot] = useState<string>("Meal");
  const [statusBubbles, setStatusBubbles] = useState<StatusBubble[]>([]);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "hi-IN">("en-IN");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [showTrace, setShowTrace] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speakIndianFemale = useCallback(
    (rawText: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();

        // Turn markdown/symbols into natural spoken Indian English / Hinglish
        const lines = rawText
          .replace(/cfm_[a-zA-Z0-9_]+/g, "") // never read confirmation IDs aloud
          .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "") // strip emojis
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
          .replace(/[*_`#>~|]/g, " ")
          .replace(/₹\s*(\d[\d,]*)/g, "$1 rupees")
          .replace(/(\d+)\s*[×x]\s+/gi, "$1 ")
          .replace(/·|—|–/g, ", ")
          .split(/\n+/)
          .map((l) => l.replace(/^[-•\s]+/, "").trim())
          .filter(Boolean);

        // Keep only the essential lines: dishes, restaurant, qty, price/total, and confirmation/reorder question
        const essential = lines.filter((l) =>
          /rupees|total|cart|order|confirm|place|add|reorder|usual|which|should|shall|go ahead|ready|delivered|placed|cancelled|\?/i.test(
            l
          )
        );
        const spokenSource = (essential.length > 0 ? essential : lines)
          .slice(0, 4)
          .join(". ")
          .replace(/\s+/g, " ")
          .replace(/\.\s*\./g, ".")
          .trim()
          .slice(0, 280);

        if (!spokenSource) return;

        const hasHindiScript = /[\u0900-\u097F]/.test(spokenSource);
        const targetLang = hasHindiScript || voiceLang === "hi-IN" ? "hi-IN" : "en-IN";
        const voices = window.speechSynthesis.getVoices();

        const maleBlocklist = /rishi|prabhat|madhur|daniel|alex|fred|jorge|male/i;
        const preferredFemaleNames =
          targetLang === "hi-IN"
            ? [/lekha.*enhanced|lekha/i, /swara/i, /google.*हिन्दी/i, /google.*hindi/i, /kalpana/i, /heera/i, /neerja/i, /veena/i]
            : [/lekha.*enhanced|lekha.*premium|lekha/i, /neerja.*natural|neerja/i, /veena/i, /heera/i, /kavya/i, /aditi/i, /google.*english.*india/i, /samantha.*enhanced|samantha/i];

        const chosen =
          preferredFemaleNames
            .map((re) => voices.find((v) => re.test(v.name) && !maleBlocklist.test(v.name)))
            .find(Boolean) ||
          voices.find(
            (v) =>
              v.lang.toLowerCase().startsWith(targetLang.toLowerCase()) &&
              !maleBlocklist.test(v.name)
          ) ||
          voices.find(
            (v) =>
              v.lang.toLowerCase().includes("in") && !maleBlocklist.test(v.name)
          ) ||
          voices.find((v) => /female|woman|samantha|karen|moira|tessa/i.test(v.name));

        const utter = new SpeechSynthesisUtterance(spokenSource);
        utter.lang = chosen?.lang || targetLang;
        if (chosen) utter.voice = chosen;
        utter.rate = 0.94;
        utter.pitch = 1.02;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore TTS failure
      }
    },
    [voiceLang]
  );

  const refreshCommerce = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([
        fetch("/api/cart"),
        fetch("/api/orders"),
      ]);
      if (cRes.ok) {
        const cData = await cRes.json();
        setCart(cData.cart ?? null);
      }
      if (oRes.ok) {
        const oData = await oRes.json();
        setOrders(oData.orders ?? []);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  const storageKey = `twiggy_genie_chat_${profile.user_id}`;
  const hydratedRef = useRef(false);

  const {
    messages,
    setMessages,
    input,
    handleInputChange,
    handleSubmit,
    setInput,
    append,
    isLoading,
    error,
  } = useChat({
    api: "/api/chat",
    id: profile.user_id,
    onFinish: (msg) => {
      refreshCommerce();
      if (ttsEnabled) {
        let finalText = msg.content;
        if (Array.isArray(msg.parts) && msg.parts.length > 0) {
          let lastToolIdx = -1;
          msg.parts.forEach((p, idx) => {
            if (p.type === "tool-invocation") lastToolIdx = idx;
          });
          const trailing = msg.parts
            .slice(lastToolIdx + 1)
            .filter((p): p is { type: "text"; text: string } => p.type === "text")
            .map((p) => p.text)
            .join("")
            .trim();
          if (trailing) finalText = trailing;
        }
        speakIndianFemale(finalText);
      }
    },
  });

  // Restore persisted chat history on mount
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch {
      // ignore malformed storage
    }
  }, [storageKey, setMessages]);

  // Persist chat history whenever messages update
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // ignore quota errors
    }
  }, [messages, storageKey]);

  function handleResetChat() {
    setMessages([]);
    setStatusBubbles([]);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshCommerce();
    fetch(`/api/suggestions?city=${encodeURIComponent(profile.city)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          setSuggestions(d.suggestions ?? []);
          setWeatherNote(d.weather_note ?? null);
          setMealSlot(d.meal_slot ?? "Meal");
        }
      })
      .catch(() => {});

    fetch("/api/offers")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.offers) setOffers(d.offers);
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const w = window as unknown as Record<string, unknown>;
      setSpeechSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    }
  }, [profile.city, refreshCommerce]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, statusBubbles]);

  const handleOrderStatusChange = useCallback(
    (updated: OrderRecord, prevStatus: OrderStatus) => {
      if (updated.status === prevStatus) return;
      setStatusBubbles((prev) => [
        ...prev,
        {
          id: `${updated.id}-${updated.status}-${Date.now()}`,
          orderId: updated.id,
          restaurantName: updated.restaurant_name,
          status: updated.status,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        },
      ]);
      setOrders((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
    },
    []
  );

  function toggleVoiceInput() {
    if (typeof window === "undefined") return;
    setVoiceError(null);

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onend: () => void;
        onerror: (e: { error?: string }) => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: (e: {
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onend: () => void;
        onerror: (e: { error?: string }) => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setVoiceError("Voice input is not supported in this browser (try Chrome or Edge).");
      return;
    }

    try {
      const rec = new Rec();
      rec.lang = voiceLang;
      rec.interimResults = true;
      rec.continuous = false;
      recognitionRef.current = rec;
      setListening(true);

      rec.onresult = (event) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i]?.[0]?.transcript ?? "";
        }
        if (combined.trim()) {
          setInput(combined.trim());
        }
      };
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };
      rec.onerror = (evt) => {
        setListening(false);
        recognitionRef.current = null;
        const code = evt?.error || "unknown";
        if (code === "not-allowed" || code === "service-not-allowed") {
          setVoiceError(
            "Microphone access blocked. Allow microphone access in browser settings (or use Chrome)."
          );
        } else if (code !== "aborted" && code !== "no-speech") {
          setVoiceError(`Voice input error (${code}). Try Chrome if Safari blocks Web Speech.`);
        }
      };
      rec.start();
    } catch {
      setListening(false);
      setVoiceError("Could not start microphone. Please allow mic permission.");
    }
  }

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
      {/* Left: Genie Streaming Chat */}
      <section className="flex flex-col rounded-2xl border border-zinc-200 bg-white shadow-sm lg:col-span-8 h-[calc(100vh-7.5rem)] min-h-[560px]">
        {/* Chat header */}
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-zinc-900">
                Twiggy Genie Assistant
              </h1>
              <p className="text-xs text-zinc-500">
                {mealSlot} in {profile.city} •{" "}
                <span className="capitalize font-medium text-emerald-700">
                  {profile.diet_type}
                </span>
                {profile.default_budget ? ` • Budget ₹${profile.default_budget}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {weatherNote && (
              <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-medium text-sky-700">
                <CloudSun className="h-3.5 w-3.5" />
                {weatherNote}
              </span>
            )}
            <Link
              href="/restaurants"
              title="Start a shared Group Order link for friends"
              className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
            >
              <Users className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Group Order</span>
            </Link>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                title="Start a new chat"
                aria-label="Start a new chat"
                className="rounded-lg border border-zinc-200 p-1.5 text-xs text-zinc-500 hover:bg-zinc-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTrace((v) => !v)}
              title={showTrace ? "Hide tool-call trace" : "Show tool-call trace (G1)"}
              aria-label={showTrace ? "Hide tool-call trace" : "Show tool-call trace"}
              className={`rounded-lg border p-1.5 text-xs ${
                showTrace
                  ? "border-orange-300 bg-orange-50 text-orange-700"
                  : "border-zinc-200 text-zinc-400 hover:bg-zinc-50 hover:text-zinc-600"
              }`}
            >
              <Wrench className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setTtsEnabled((v) => !v)}
              title={
                ttsEnabled
                  ? "Mute Genie female Indian voice"
                  : "Speak Genie replies in Indian English / Hinglish female voice"
              }
              aria-label={ttsEnabled ? "Mute voice replies" : "Enable voice replies"}
              className={`rounded-lg border p-1.5 text-xs ${
                ttsEnabled
                  ? "border-orange-300 bg-orange-50 text-orange-700"
                  : "border-zinc-200 text-zinc-500 hover:bg-zinc-50"
              }`}
            >
              {ttsEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Messages stream */}
        <div
          aria-live="polite"
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {messages.length === 0 && (
            <div className="mx-auto max-w-xl py-8 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                <Sparkles className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-zinc-900">
                  What are you craving today?
                </h2>
                <p className="mt-1 text-xs text-zinc-500">
                  Ask in English or Hinglish. Genie enforces your{" "}
                  <strong className="text-zinc-700">{profile.diet_type}</strong> diet
                  {profile.allergens.length > 0
                    ? `, blocks ${profile.allergens.join(", ")}`
                    : ""}
                  , and always confirms before placing any order.
                </p>
              </div>

              {offers.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5 pt-2 text-left sm:grid-cols-3">
                  {offers.map((offer) => (
                    <button
                      key={offer.id}
                      type="button"
                      onClick={() => append({ role: "user", content: offer.prompt })}
                      className="group rounded-xl border border-orange-200/80 bg-gradient-to-br from-orange-50 to-amber-50/70 p-3 transition-all hover:border-orange-400 hover:shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-orange-700">
                          <Tag className="h-3 w-3" />
                          {offer.badge}
                        </span>
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-orange-700 border border-orange-200">
                          {offer.code}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-zinc-900 group-hover:text-orange-700">
                        {offer.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-zinc-600 line-clamp-2">
                        {offer.subtitle}
                      </p>
                    </button>
                  ))}
                </div>
              )}

              {suggestions.length > 0 && (
                <div className="flex flex-wrap justify-center gap-2 pt-2">
                  {suggestions.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => append({ role: "user", content: chip })}
                      className="rounded-full border border-orange-200 bg-orange-50/70 px-3.5 py-1.5 text-xs font-medium text-orange-800 hover:bg-orange-100 transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {messages.map((m) => {
            // For assistant messages, show only the final answer after any tool calls (hiding intermediate "Let me search..." narration)
            let displayContent = m.content;
            if (m.role === "assistant" && Array.isArray(m.parts) && m.parts.length > 0) {
              let lastToolIdx = -1;
              m.parts.forEach((p, idx) => {
                if (p.type === "tool-invocation") lastToolIdx = idx;
              });
              const trailingText = m.parts
                .slice(lastToolIdx + 1)
                .filter((p): p is { type: "text"; text: string } => p.type === "text")
                .map((p) => p.text)
                .join("")
                .trim();
              if (trailingText) {
                displayContent = trailingText;
              } else if (lastToolIdx >= 0 && isLoading) {
                displayContent = "";
              }
            }

            if (!displayContent) return null;

            return (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                {showTrace &&
                  m.role === "assistant" &&
                  m.toolInvocations &&
                  m.toolInvocations.length > 0 && (
                    <details className="mb-2 w-full max-w-[90%] rounded-xl border border-zinc-200 bg-zinc-50/90 text-xs">
                      <summary className="flex cursor-pointer items-center justify-between px-3 py-2 font-medium text-zinc-700 select-none">
                        <span className="inline-flex items-center gap-1.5">
                          <Wrench className="h-3.5 w-3.5 text-orange-600" />
                          Tool-Call Trace ({m.toolInvocations.length}{" "}
                          {m.toolInvocations.length === 1 ? "call" : "calls"})
                        </span>
                        <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                      </summary>
                      <div className="divide-y divide-zinc-200 border-t border-zinc-200 px-3 py-2 space-y-2">
                        {m.toolInvocations.map((inv) => {
                          const resultObj =
                            "result" in inv && inv.result && typeof inv.result === "object"
                              ? (inv.result as Record<string, unknown>)
                              : null;
                          const isBlocked = Boolean(
                            resultObj && resultObj.ok === false && resultObj.error
                          );
                          return (
                            <div key={inv.toolCallId} className="pt-2 first:pt-0">
                              <div className="flex items-center justify-between gap-2">
                                <code className="font-semibold text-orange-700">
                                  {inv.toolName}
                                </code>
                                {isBlocked ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                    <ShieldAlert className="h-3 w-3" />
                                    {String(resultObj?.error)}
                                  </span>
                                ) : "result" in inv ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    OK
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-zinc-400">
                                    running…
                                  </span>
                                )}
                              </div>
                              <pre className="mt-1 overflow-x-auto rounded bg-white p-2 text-[10px] text-zinc-600 border border-zinc-100">
                                args: {JSON.stringify(inv.args)}
                              </pre>
                              {"result" in inv && (
                                <pre className="mt-1 max-h-36 overflow-auto rounded bg-white p-2 text-[10px] text-zinc-600 border border-zinc-100">
                                  {JSON.stringify(inv.result, null, 2).slice(0, 1200)}
                                </pre>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  )}
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-orange-600 text-white"
                      : "border border-zinc-200 bg-zinc-50 text-zinc-900 prose prose-sm prose-zinc max-w-none"
                  }`}
                >
                  {m.role === "user" ? (
                    <p className="whitespace-pre-wrap">{displayContent}</p>
                  ) : (
                    <ReactMarkdown>{displayContent}</ReactMarkdown>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex items-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-orange-100 bg-orange-50/70 px-4 py-2 text-xs font-medium text-orange-700">
                <span className="h-2 w-2 rounded-full bg-orange-500 animate-ping" />
                Genie is picking the best options for you…
              </div>
            </div>
          )}

          {/* Real-time SSE Order Status Bubbles pushed into chat */}
          {statusBubbles.map((b) => (
            <div key={b.id} className="flex justify-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3.5 py-1.5 text-xs font-medium text-orange-900 shadow-xs">
                <Bell className="h-3.5 w-3.5 text-orange-600" />
                <span>
                  <strong>{b.restaurantName}</strong> order is now{" "}
                  <strong className="uppercase">
                    {b.status.replace(/_/g, " ")}
                  </strong>
                </span>
                <span className="text-[10px] text-orange-600">{b.timestamp}</span>
              </div>
            </div>
          ))}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              <strong>Chat Error:</strong> {error.message}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {voiceError && (
          <div className="mx-3.5 mb-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-800">
            {voiceError}
          </div>
        )}

        {/* Input bar */}
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 border-t border-zinc-100 p-3.5"
        >
          {speechSupported && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setVoiceLang((l) => (l === "en-IN" ? "hi-IN" : "en-IN"))
                }
                title="Switch speech language between Indian English and Hindi/Hinglish"
                className="h-10 rounded-xl border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
              >
                {voiceLang === "en-IN" ? "EN-IN" : "हिन्दी"}
              </button>
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={listening ? "Stop voice input" : "Start voice input"}
                title={
                  listening
                    ? "Listening… click to stop"
                    : `Speak in ${voiceLang === "en-IN" ? "Indian English / Hinglish" : "Hindi / Hinglish"}`
                }
                className={`flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                  listening
                    ? "border-rose-400 bg-rose-50 text-rose-600 animate-pulse"
                    : "border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            </div>
          )}
          <input
            type="text"
            value={input}
            onChange={handleInputChange}
            placeholder="Ask Genie… e.g. 'Jain dal tadka under ₹400' or 'spicy biryani'"
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">{isLoading ? "Thinking..." : "Send"}</span>
          </button>
        </form>
      </section>

      {/* Right: Live Cart + Order Tracker */}
      <div className="lg:col-span-4">
        <CartPanel
          cart={cart}
          orders={orders}
          onRefresh={refreshCommerce}
          onOrderPlaced={(newOrder) => {
            setOrders((prev) => [newOrder, ...prev]);
            setStatusBubbles((prev) => [
              ...prev,
              {
                id: `${newOrder.id}-PLACED-${Date.now()}`,
                orderId: newOrder.id,
                restaurantName: newOrder.restaurant_name,
                status: "PLACED",
                timestamp: new Date().toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              },
            ]);
          }}
          onOrderStatusChange={handleOrderStatusChange}
        />
      </div>
    </div>
  );
}
