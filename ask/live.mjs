// @ts-check
import { MAX_PROGRAM_CHARS } from "./program.mjs";

/** @typedef {(system: string, user: string) => Promise<string>} LiveModel */

const MAX_REPLY_CHARS = MAX_PROGRAM_CHARS * 8;

/** Takes the first fenced block when the model wrapped its program, otherwise the whole reply. */
export function extractProgram(/** @type {string} */ content) {
  const fenced = /```[^\n`]*\n([\s\S]*?)```/.exec(content);
  if (fenced?.[1] !== undefined) return fenced[1].trim();
  return content.replace(/^\s*```[^\n`]*\n/, "").trim();
}

/**
 * An OpenAI-compatible chat completion (Thesys by default), bounded in time and size,
 * with no tools and no retries. The key travels only in the authorization header.
 * @param {{ baseUrl: string, model: string, apiKey: string, timeoutMs: number, fetchImpl?: typeof fetch }} options
 * @returns {LiveModel}
 */
export function createLiveModel({ baseUrl, model, apiKey, timeoutMs, fetchImpl = fetch }) {
  if (new URL(baseUrl).protocol !== "https:") throw new Error("the model base URL must use https");
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  return async (system, user) => {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`provider status ${response.status}`);
    if (Number(response.headers.get("content-length") ?? "0") > MAX_REPLY_CHARS) throw new Error("provider response too large");
    const raw = await response.text();
    if (raw.length > MAX_REPLY_CHARS) throw new Error("provider response too large");
    const body = JSON.parse(raw);
    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("provider returned no program");
    return extractProgram(content);
  };
}
