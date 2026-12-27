"use client";

import { useState } from "react";
import { KeyRound, Copy, Check, Plug } from "lucide-react";

export default function DevelopersMcpPage() {
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [tokenLabel, setTokenLabel] = useState("Claude Desktop");
  const [minting, setMinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleMintToken() {
    setMinting(true);
    setError(null);
    const resp = await fetch("/api/profile/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: tokenLabel }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setMintedToken(data.token);
    } else {
      setError(data.message || "Sign in first to mint a personal MCP token.");
    }
    setMinting(false);
  }

  function copyText(id: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  const appOrigin =
    typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const displayToken = mintedToken || "<YOUR_MCP_BEARER_TOKEN>";

  const claudeConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          url: `${appOrigin}/mcp`,
          headers: { Authorization: `Bearer ${displayToken}` },
        },
      },
    },
    null,
    2
  );

  const cursorConfig = JSON.stringify(
    {
      mcpServers: {
        "twiggy-genie": {
          type: "http",
          url: `${appOrigin}/mcp`,
          headers: { Authorization: `Bearer ${displayToken}` },
        },
      },
    },
    null,
    2
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 space-y-6">
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-xs space-y-5">
        <div>
          <div className="flex items-center gap-2 text-orange-600 text-xs font-semibold">
            <Plug className="h-4 w-4" />
            Remote MCP Server ({appOrigin}/mcp)
          </div>
          <h1 className="mt-1 text-lg font-bold text-zinc-900">
            Connect Claude Desktop, Cursor, or MCP Inspector
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Mint a personal Bearer token (stored as a SHA-256 hash) to order via any MCP-compatible AI client.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={tokenLabel}
            onChange={(e) => setTokenLabel(e.target.value)}
            placeholder="Token label (e.g. Claude Desktop)"
            className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={minting}
            onClick={handleMintToken}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <KeyRound className="h-3.5 w-3.5" />
            {minting ? "Minting..." : "Mint Token"}
          </button>
        </div>

        {error && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </p>
        )}

        {mintedToken && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
            <p className="text-xs font-semibold text-amber-900">
              Copy your token now — it won&apos;t be shown again:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-white px-2.5 py-1.5 text-[11px] font-mono text-zinc-900 border border-amber-200">
                {mintedToken}
              </code>
              <button
                type="button"
                onClick={() => copyText("token", mintedToken)}
                className="rounded-lg border border-amber-300 bg-white p-1.5 text-amber-800 hover:bg-amber-100"
              >
                {copiedId === "token" ? (
                  <Check className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-zinc-700">
                Claude Desktop / Remote MCP Config
              </span>
              <button
                type="button"
                onClick={() => copyText("claude", claudeConfig)}
                className="text-[11px] font-medium text-orange-600 hover:underline"
              >
                {copiedId === "claude" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-[11px] text-zinc-100">
              {claudeConfig}
            </pre>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-zinc-700">
                Cursor (.cursor/mcp.json)
              </span>
              <button
                type="button"
                onClick={() => copyText("cursor", cursorConfig)}
                className="text-[11px] font-medium text-orange-600 hover:underline"
              >
                {copiedId === "cursor" ? "Copied!" : "Copy JSON"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-zinc-900 p-3 text-[11px] text-zinc-100">
              {cursorConfig}
            </pre>
          </div>
        </div>
      </section>
    </div>
  );
}
