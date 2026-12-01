export default async function handler(req, res) {
  try {
    const mode = String(req.query.mode || "latest").toLowerCase();
    const country = String(req.query.country || "India").trim();
    const gl = String(req.query.gl || "IN").toUpperCase();
    const district = String(req.query.district || "Madurai").trim();
    const hl = gl === "US" ? "en-US" : gl === "GB" ? "en-GB" : gl === "AU" ? "en-AU" : gl === "KE" ? "en-KE" : "en-IN";
    const ceid = `${gl}:en`;

    let query = 'TNAU OR "Tamil Nadu agriculture" OR ICAR when:3d';
    if (mode === "popular") {
      query = `"${country}" AND (agriculture OR farming OR "crop price" OR agri) when:14d`;
    } else if (mode === "country") {
      query = `"${country}" AND (agriculture OR "Ministry of Agriculture" OR farmers OR irrigation OR harvest) when:7d`;
    } else if (mode === "district") {
      query = `"${district}" AND "${country}" AND (agriculture OR farmer OR crop OR irrigation OR harvest) when:30d`;
    }
    const q = encodeURIComponent(query);
    const r = await fetch(`https://news.google.com/rss/search?q=${q}&hl=${hl}&gl=${gl}&ceid=${ceid}`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CenmarkFarmingOS/1.0)" },
    });
    const xml = await r.text();
    const items = [];
    const itemRe = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = itemRe.exec(xml)) !== null && items.length < 12) {
      const block = m[1];
      const getTag = (tag) => {
        const tm = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(block);
        return tm ? tm[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim() : "";
      };
      items.push({
        title: getTag("title"),
        link: getTag("link"),
        pub_date: getTag("pubDate"),
        source: getTag("source"),
      });
    }
    if (mode === "latest") {
      items.sort((a, b) => new Date(b.pub_date || 0) - new Date(a.pub_date || 0));
    }
    res.status(200).json({ ok: true, mode, district, articles: items.slice(0, 8) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
