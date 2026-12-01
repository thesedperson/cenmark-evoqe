export default async function handler(req, res) {
  const cid = process.env.COPERNICUS_CLIENT_ID;
  const csec = process.env.COPERNICUS_CLIENT_SECRET;
  if (!cid || !csec) {
    return res.status(400).json({ error: "COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET not set in Vercel." });
  }

  let bbox;
  let lat = parseFloat((req.query && req.query.lat) || "9.93");
  let lon = parseFloat((req.query && req.query.lon) || "78.12");

  if (req.query && req.query.bbox) {
    const parts = String(req.query.bbox).split(",").map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      bbox = parts; // [west, south, east, north]
      lon = (parts[0] + parts[2]) / 2;
      lat = (parts[1] + parts[3]) / 2;
    }
  }
  if (!bbox) {
    const delta = 0.015;
    bbox = [lon - delta, lat - delta, lon + delta, lat + delta];
  }

  const now = new Date();
  const toIso = now.toISOString().split("T")[0] + "T23:59:59Z";
  const fromDate = new Date(now.getTime() - 45 * 86400000);
  const fromIso = fromDate.toISOString().split("T")[0] + "T00:00:00Z";

  try {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: cid,
      client_secret: csec,
    });
    const tokRes = await fetch("https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const tokData = await tokRes.json();
    if (!tokData.access_token) {
      return res.status(tokRes.status).json({ error: "Copernicus login failed" });
    }
    const token = tokData.access_token;

    const evalscript = `//VERSION=3
function setup() {
  return { input: ["B03", "B04", "B08", "B11", "SCL", "dataMask"], output: { bands: 4 } };
}
function evaluatePixel(s) {
  if (s.dataMask === 0 || s.SCL === 3 || s.SCL === 8 || s.SCL === 9 || s.SCL === 10) return [0, 0, 0, 0];
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 0.0001);
  let ndwi = (s.B03 - s.B08) / (s.B03 + s.B08 + 0.0001);
  let ndbi = (s.B11 - s.B08) / (s.B11 + s.B08 + 0.0001);
  if (s.SCL === 6 || ndwi > 0.02) return [0.12, 0.50, 0.88, 0.92];
  if (ndbi > -0.02 && ndvi < 0.24 && s.SCL !== 4) return [0.55, 0.58, 0.63, 0.55];
  if (ndvi < 0.16) return [0.75, 0.55, 0.35, 1];
  if (ndvi < 0.32) return [0.92, 0.78, 0.25, 1];
  if (ndvi < 0.52) return [0.45, 0.80, 0.28, 1];
  return [0.08, 0.55, 0.22, 1];
}`;

    const procRes = await fetch("https://sh.dataspace.copernicus.eu/api/v1/process", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "image/png" },
      body: JSON.stringify({
        input: {
          bounds: { bbox, properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" } },
          data: [{ type: "sentinel-2-l2a", dataFilter: { timeRange: { from: fromIso, to: toIso }, maxCloudCoverage: 40, mosaickingOrder: "leastCC" } }],
        },
        output: { width: 512, height: 320, responses: [{ identifier: "default", format: { type: "image/png" } }] },
        evalscript,
      }),
    });

    let imageBase64 = null;
    if (procRes.ok) {
      imageBase64 = Buffer.from(await procRes.arrayBuffer()).toString("base64");
    }

    const statsEval = `//VERSION=3
function setup() {
  return { input: [{ bands: ["B04", "B08", "SCL", "dataMask"] }], output: [{ id: "ndvi", bands: 1 }, { id: "dataMask", bands: 1 }] };
}
function evaluatePixel(s) {
  let valid = s.dataMask === 1 && s.SCL !== 3 && s.SCL !== 8 && s.SCL !== 9 && s.SCL !== 10 ? 1 : 0;
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 0.0001);
  return { ndvi: [ndvi], dataMask: [valid] };
}`;

    const statsRes = await fetch("https://sh.dataspace.copernicus.eu/api/v1/statistics", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        input: {
          bounds: { bbox, properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" } },
          data: [{ type: "sentinel-2-l2a", dataFilter: { mosaickingOrder: "leastCC" } }],
        },
        aggregation: { timeRange: { from: fromIso, to: toIso }, aggregationInterval: { of: "P45D" }, evalscript: statsEval },
      }),
    });

    let ndviMean = null;
    if (statsRes.ok) {
      const statsJson = await statsRes.json();
      const st = statsJson.data?.[0]?.outputs?.ndvi?.bands?.B0?.stats;
      if (st && typeof st.mean === "number") ndviMean = Number(st.mean.toFixed(2));
    }

    res.status(200).json({ ok: true, bbox, lat, lon, dateRange: `${fromIso.slice(0, 10)} to ${toIso.slice(0, 10)}`, ndviMean, imageBase64 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
