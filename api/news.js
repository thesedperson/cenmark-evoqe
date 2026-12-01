export default async function handler(req, res) {
  try {
    const q = encodeURIComponent('TNAU OR "Tamil Nadu agriculture" OR ICAR when:7d');
    const r = await fetch(`https://news.google.com/rss/search?q=${q}&hl=en-IN&gl=IN&ceid=IN:en`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CenmarkFarmingOS/1.0)" },
    });
    const xml = await r.text();
    const items = [];
    const itemRe = /<item>([\s\S]*?)<\/item>/g;
    let m;
    while ((m = itemRe.exec(xml)) !== null && items.length < 8) {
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
    res.status(200).json({ ok: true, articles: items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
