export default async function handler(req, res) {
  const cid = process.env.COPERNICUS_CLIENT_ID;
  const csec = process.env.COPERNICUS_CLIENT_SECRET;
  if (!cid || !csec) {
    return res.status(400).json({ error: "COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET not set in Vercel." });
  }

  const lat = parseFloat((req.query && req.query.lat) || "9.93");
  const lon = parseFloat((req.query && req.query.lon) || "78.12");
  const delta = 0.015; // ~3km farm area box
  const bbox = [lon - delta, lat - delta, lon + delta, lat + delta];

  const now = new Date();
  const toIso = now.toISOString().split("T")[0] + "T23:59:59Z";
  const fromDate = new Date(now.getTime() - 45 * 86400000);
  const fromIso = fromDate.toISOString().split("T")[0] + "T00:00:00Z";

  try {
    // 1. Get OAuth token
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
      return res.status(tokRes.status).json({ error: "Copernicus login failed", details: tokData });
    }
    const token = tokData.access_token;

    // 2. Fetch real Sentinel-2 L2A NDVI image (Process API)
    const evalscript = `//VERSION=3
function setup() {
  return { input: ["B04", "B08", "dataMask"], output: { bands: 4 } };
}
function evaluatePixel(s) {
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 0.0001);
  if (s.dataMask === 0) return [0, 0, 0, 0];
  if (ndvi < 0.1) return [0.75, 0.55, 0.35, 1];
  if (ndvi < 0.35) return [0.92, 0.78, 0.25, 1];
  if (ndvi < 0.55) return [0.45, 0.80, 0.28, 1];
  return [0.08, 0.55, 0.22, 1];
}`;

    const procRes = await fetch("https://sh.dataspace.copernicus.eu/api/v1/process", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "image/png",
      },
      body: JSON.stringify({
        input: {
          bounds: { bbox, properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" } },
          data: [{
            type: "sentinel-2-l2a",
            dataFilter: { timeRange: { from: fromIso, to: toIso }, maxCloudCoverage: 40, mosaickingOrder: "leastCC" },
          }],
        },
        output: { width: 512, height: 320, responses: [{ identifier: "default", format: { type: "image/png" } }] },
        evalscript,
      }),
    });

    let imageBase64 = null;
    if (procRes.ok) {
      const buf = Buffer.from(await procRes.arrayBuffer());
      imageBase64 = buf.toString("base64");
    }

    // 3. Fetch NDVI statistics (Statistical API)
    const statsEval = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ["B04", "B08", "SCL", "dataMask"] }],
    output: [{ id: "ndvi", bands: 1 }, { id: "dataMask", bands: 1 }]
  };
}
function evaluatePixel(s) {
  let valid = s.dataMask === 1 && s.SCL !== 3 && s.SCL !== 8 && s.SCL !== 9 && s.SCL !== 10 ? 1 : 0;
  let ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 0.0001);
  return { ndvi: [ndvi], dataMask: [valid] };
}`;

    const statsRes = await fetch("https://sh.dataspace.copernicus.eu/api/v1/statistics", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        input: {
          bounds: { bbox, properties: { crs: "http://www.opengis.net/def/crs/OGC/1.3/CRS84" } },
          data: [{ type: "sentinel-2-l2a", dataFilter: { mosaickingOrder: "leastCC" } }],
        },
        aggregation: {
          timeRange: { from: fromIso, to: toIso },
          aggregationInterval: { of: "P45D" },
          evalscript: statsEval,
        },
      }),
    });

    let ndviMean = null;
    let dateRange = `${fromIso.slice(0, 10)} to ${toIso.slice(0, 10)}`;
    if (statsRes.ok) {
      const statsJson = await statsRes.json();
      const interval = statsJson.data?.[0];
      const st = interval?.outputs?.ndvi?.bands?.B0?.stats;
      if (st && typeof st.mean === "number") {
        ndviMean = Number(st.mean.toFixed(2));
      }
    }

    res.status(200).json({
      ok: true,
      lat,
      lon,
      dateRange,
      ndviMean,
      imageBase64,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
