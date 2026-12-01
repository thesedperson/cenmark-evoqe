export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(400).json({ error: "GEMINI_API_KEY is not set in Vercel Environment Variables." });

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  try {
    const { prompt, imageBase64, mimeType } = req.body || {};
    const parts = [{ text: prompt || "Explain in simple farmer-friendly words." }];
    if (imageBase64) {
      parts.push({ inline_data: { mime_type: mimeType || "image/jpeg", data: imageBase64 } });
    }
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }] }),
    });
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    res.status(r.status).json(text ? { text } : data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
