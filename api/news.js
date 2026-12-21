// Новости из RSS. Vercel → Settings → Environment Variables → NEWS_RSS_URL
export default async function handler(req, res) {
  const url = process.env.NEWS_RSS_URL;
  if (!url) return res.status(200).json({ items: [] });
  try {
    const xml = await (await fetch(url, { signal: AbortSignal.timeout(6000) })).text();
    const pick = (s, tag) => (s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))?.[1] || '')
      .replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
    const items = (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).slice(0, 8).map(s => ({
      title: pick(s, 'title'), link: pick(s, 'link'), text: pick(s, 'description').slice(0, 200)
    }));
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');
    res.status(200).json({ items });
  } catch {
    res.status(200).json({ items: [] });
  }
}
