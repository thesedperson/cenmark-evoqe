import https from "https";

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; CenmarkFarmingOS/1.0)",
          Accept: "application/json",
        },
        timeout: 12000,
      },
      (resp) => {
        let body = "";
        resp.on("data", (chunk) => (body += chunk));
        resp.on("end", () => {
          try {
            resolve({ status: resp.statusCode || 200, data: JSON.parse(body) });
          } catch (e) {
            reject(new Error("Invalid JSON from data.gov.in"));
          }
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error("data.gov.in request timed out"));
    });
    req.on("error", reject);
  });
}

export default async function handler(req, res) {
  const key = process.env.DATA_GOV_IN_API_KEY;
  if (!key) {
    return res.status(400).json({ error: "DATA_GOV_IN_API_KEY is not set in Vercel Environment Variables." });
  }

  const state = (req.query && req.query.state) || "Tamil Nadu";
  const limit = (req.query && req.query.limit) || "10";
  try {
    const tnUrl = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(key)}&format=json&limit=${encodeURIComponent(limit)}&filters%5Bstate.keyword%5D=${encodeURIComponent(state)}`;
    let out = await fetchJson(tnUrl);
    if (!out.data?.records?.length) {
      const allUrl = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(key)}&format=json&limit=${encodeURIComponent(limit)}`;
      out = await fetchJson(allUrl);
    }
    res.status(out.status).json(out.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
