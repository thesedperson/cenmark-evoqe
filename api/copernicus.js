export default async function handler(req, res) {
  const cid = process.env.COPERNICUS_CLIENT_ID;
  const csec = process.env.COPERNICUS_CLIENT_SECRET;
  if (!cid || !csec) {
    return res.status(400).json({ error: "COPERNICUS_CLIENT_ID / COPERNICUS_CLIENT_SECRET not set in Vercel Environment Variables." });
  }
  try {
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      client_id: cid,
      client_secret: csec,
    });
    const r = await fetch("https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    const data = await r.json();
    if (!data.access_token) return res.status(r.status).json({ error: "Token exchange failed", details: data });
    res.status(200).json({ ok: true, expires_in: data.expires_in, token_type: data.token_type });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
