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
        timeout: 8000,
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
    req.on("timeout", () => req.destroy(new Error("data.gov.in request timed out")));
    req.on("error", reject);
  });
}

export default async function handler(req, res) {
  const key = process.env.DATA_GOV_IN_API_KEY;
  if (!key) {
    return res.status(400).json({ error: "DATA_GOV_IN_API_KEY is not set in Vercel Environment Variables." });
  }

  const state = (req.query && req.query.state) || "Tamil Nadu";
  const district = (req.query && req.query.district) || "";
  const commodity = (req.query && req.query.commodity) || "";
  const limit = (req.query && req.query.limit) || "50";

  let url = `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${encodeURIComponent(key)}&format=json&limit=${encodeURIComponent(limit)}&filters%5Bstate.keyword%5D=${encodeURIComponent(state)}`;
  if (district) url += `&filters%5Bdistrict%5D=${encodeURIComponent(district)}`;
  if (commodity) url += `&filters%5Bcommodity%5D=${encodeURIComponent(commodity)}`;

  try {
    const out = await fetchJson(url);
    return res.status(out.status).json(out.data);
  } catch (err) {
    // NIC India blocks US datacenter IPs; return direct CORS-enabled URL for user's browser in India
    return res.status(200).json({ browserDirectUrl: url, serverNote: err.message });
  }
}
