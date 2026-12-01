export default async function handler(req, res) {
  const key = process.env.DATA_GOV_IN_API_KEY;
  if (!key) return res.status(400).json({ error: "DATA_GOV_IN_API_KEY is not set in Vercel Environment Variables." });

  const state = (req.query && req.query.state) || "Tamil Nadu";
  const limit = (req.query && req.query.limit) || "12";
  try {
    const url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(key)}&format=json&limit=${encodeURIComponent(limit)}&filters[state.keyword]=${encodeURIComponent(state)}`;
    const r = await fetch(url);
    const data = await r.json();
    res.status(r.status).json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
