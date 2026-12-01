export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(400).json({ error: "GEMINI_API_KEY is not set in Vercel Environment Variables." });

  const preferred = process.env.GEMINI_MODEL && process.env.GEMINI_MODEL !== "gemini-2.5-flash"
    ? process.env.GEMINI_MODEL
    : "gemini-3.8-flash";
  const candidates = [...new Set([preferred, "gemini-3.8-flash", "gemini-3.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"])];

  const { prompt, imageBase64, mimeType } = req.body || {};
  const parts = [{ text: prompt || "Explain in simple farmer-friendly words." }];
  if (imageBase64) {
    parts.push({ inline_data: { mime_type: mimeType || "image/jpeg", data: imageBase64 } });
  }

  let lastError = "Gemini request failed";
  for (const model of candidates) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] }),
      });
      const data = await r.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) return res.status(200).json({ text, model });
      lastError = data.error?.message || JSON.stringify(data);
    } catch (err) {
      lastError = err.message;
    }
  }
  return res.status(503).json({ error: lastError });
}
