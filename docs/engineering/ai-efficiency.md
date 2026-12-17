# AI efficiency

Status: established engineering requirements under the product-owner amendment. Implementation is not authorized. Numerical targets remain proposed until measured.

Use Vercel AI SDK through adapters for Groq, Gemini, OpenAI and Anthropic Claude. Select task/model by measured accuracy, latency and cost; template-first deterministic discovery avoids unnecessary calls. Structured proposals still require deterministic validation and human pricing approval. Optimize context, bound tokens/time/retries/concurrency, deduplicate by tenant/input/prompt/model/version, and use provider-supported caching only where privacy permits. Reserve and settle usage once per operation/workspace. Controlled fallback requires equivalent schema support, remaining budget and authorized data handling; no silent cross-provider transmission. Zero AI inference calls for normal published deterministic calculations.
