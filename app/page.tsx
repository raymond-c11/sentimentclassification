"use client";

import { useState } from "react";
import { marked } from "marked";
import type { AnalyzeResult, Sentiment } from "@/lib/types";

type Phase = "idle" | "analyzing" | "reporting" | "done";

const SENTIMENTS: Sentiment[] = ["positive", "neutral", "negative"];

function scoreLabel(score: number): Sentiment {
  if (score > 0.5) return "positive";
  if (score < -0.5) return "negative";
  return "neutral";
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [openaiKey, setOpenaiKey] = useState("");
  const [xBearerToken, setXBearerToken] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const busy = phase === "analyzing" || phase === "reporting";

  async function analyze(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setResult(null);
    setReport(null);
    setPhase("analyzing");

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, openaiKey, xBearerToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
      setResult(data);

      setPhase("reporting");
      const repRes = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: data.query,
          overallScore: data.overallScore,
          tweets: data.tweets,
          openaiKey,
        }),
      });
      const repData = await repRes.json();
      if (!repRes.ok)
        throw new Error(repData.error ?? `Report failed (${repRes.status})`);
      setReport(repData.report);
      setPhase("done");
    } catch (err: any) {
      setError(err?.message ?? "Something went wrong.");
      setPhase(result ? "done" : "idle");
    }
  }

  const maxCount = result
    ? Math.max(...SENTIMENTS.map((s) => result.counts[s]), 1)
    : 1;

  return (
    <main>
      <h1>Market Sentiment Analyzer</h1>
      <p className="subtitle">
        Pulls recent posts from X, scores them with VADER, and asks an OpenAI
        judge to settle the ambiguous ones.
      </p>

      <form className="search" onSubmit={analyze}>
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ticker or topic, e.g. AAPL"
          aria-label="Search term"
        />
        <button className="primary" type="submit" disabled={busy || !query.trim()}>
          {phase === "analyzing"
            ? "Analyzing…"
            : phase === "reporting"
              ? "Writing report…"
              : "Analyze"}
        </button>
      </form>

      <details className="keys">
        <summary>API keys</summary>
        <div className="fields">
          <label>
            OpenAI API key
            <input
              type="password"
              value={openaiKey}
              onChange={(e) => setOpenaiKey(e.target.value)}
              placeholder="sk-…"
              autoComplete="off"
            />
          </label>
          <label>
            X API bearer token
            <input
              type="password"
              value={xBearerToken}
              onChange={(e) => setXBearerToken(e.target.value)}
              placeholder="AAAA…"
              autoComplete="off"
            />
          </label>
          <span className="hint">
            Keys are used only for this analysis and are never stored. Leave
            blank to use the server&apos;s configured keys, if any.
          </span>
        </div>
      </details>

      {error && <div className="error">{error}</div>}
      {phase === "analyzing" && (
        <p className="status">Fetching tweets and scoring sentiment…</p>
      )}

      {result && (
        <section className="results">
          <div className="card">
            <h2>Overall sentiment — {result.query}</h2>
            <div className="score-row">
              <span className="score-value">
                {result.overallScore >= 0 ? "+" : ""}
                {result.overallScore.toFixed(3)}
              </span>
              <span className={`score-label ${scoreLabel(result.overallScore)}`}>
                <span className={`badge ${scoreLabel(result.overallScore)}`}>
                  {scoreLabel(result.overallScore)}
                </span>
              </span>
            </div>
            <div className="meter">
              <div
                className="needle"
                style={{ left: `${((result.overallScore + 1) / 2) * 100}%` }}
              />
            </div>
            <div className="meter-scale">
              <span>-1 bearish</span>
              <span>0</span>
              <span>+1 bullish</span>
            </div>
            <p className="hint">
              {result.tweets.length} tweets analyzed · {result.refinedCount}{" "}
              re-judged by OpenAI
            </p>
          </div>

          <div className="card">
            <h2>Label distribution</h2>
            <div className="dist">
              {SENTIMENTS.map((s) => (
                <div className="dist-row" key={s}>
                  <span className={`badge ${s}`}>{s}</span>
                  <div
                    className="dist-bar"
                    style={{
                      width: `${(result.counts[s] / maxCount) * 100}%`,
                      background: `var(--${s})`,
                    }}
                  />
                  <span>{result.counts[s]}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>Analyst report</h2>
            {report ? (
              <div
                className="report"
                dangerouslySetInnerHTML={{ __html: marked.parse(report) }}
              />
            ) : phase === "reporting" ? (
              <p className="status">Generating the analyst report…</p>
            ) : (
              <p className="status">Report unavailable.</p>
            )}
          </div>

          <div className="card">
            <h2>Tweets</h2>
            <div className="table-scroll">
              <table className="tweets">
                <thead>
                  <tr>
                    <th>Tweet</th>
                    <th>VADER</th>
                    <th>Sentiment</th>
                  </tr>
                </thead>
                <tbody>
                  {result.tweets.map((t) => (
                    <tr key={t.id}>
                      <td>{t.text}</td>
                      <td>{t.vaderScore.toFixed(3)}</td>
                      <td>
                        <span className={`badge ${t.finalLabel}`}>
                          {t.finalLabel}
                        </span>{" "}
                        {t.refined && (
                          <span
                            className="refined-star"
                            title="Re-judged by OpenAI"
                          >
                            ✦
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
