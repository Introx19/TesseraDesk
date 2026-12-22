export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const rawContent = req.body?.content;
  if (typeof rawContent !== 'string' || rawContent.trim().length === 0 || rawContent.length > 2000) {
    return res.status(400).json({ error: 'Invalid bug report content' });
  }

  const sanitizedContent = rawContent.replace(/@(everyone|here)/gi, '@\u200B$1');

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        content: sanitizedContent,
        allowed_mentions: { parse: [] }
      })
    });

    res.status(response.ok ? 200 : 502).json({ ok: response.ok });
  } catch (error) {
    console.error('Fetch error:', error);
    res.status(500).json({ ok: false, error: 'Failed to submit bug report' });
  }
}
