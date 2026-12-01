export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(400).json({ error: "GEMINI_API_KEY is not set in Vercel Environment Variables." });

  let model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  if (model === "gemini-2.5-flash") model = "gemini-3.8-flash";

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
    if (text) return res.status(200).json({ text, model });
    const errMsg = data.error?.message || JSON.stringify(data);
    return res.status(r.status || 400).json({ error: errMsg });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
