export default async function handler(req, res) {
  try {
    const mode = String(req.query.mode || "latest").toLowerCase();
    const district = String(req.query.district || "Madurai").trim();
    let query = 'TNAU OR "Tamil Nadu agriculture" OR ICAR when:3d';
    if (mode === "popular") {
      query = '"Tamil Nadu agriculture" OR ICAR OR "PM-KISAN" OR "MSP crop" when:14d';
    } else if (mode === "country") {
      query = '"India agriculture" OR "Ministry of Agriculture" OR ICAR OR NABARD when:7d';
    } else if (mode === "district") {
      query = `"${district}" AND (agriculture OR farmer OR crop OR irrigation OR harvest) when:30d`;
    }
    const q = encodeURIComponent(query);
    const r = await fetch(`https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`, {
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
