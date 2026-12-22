export const config = {
  api: {
    bodyParser: false,
  },
};

const MAX_UPLOAD_BYTES = 4.5 * 1024 * 1024;

export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'OPTIONS,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const contentType = req.headers['content-type'];
  if (typeof contentType !== 'string' || !contentType.toLowerCase().startsWith('multipart/form-data')) {
    return res.status(400).json({ error: 'Invalid Content-Type' });
  }

  const rawContentLength = req.headers['content-length'];
  if (rawContentLength !== undefined) {
    const parsedLength = Number(rawContentLength);
    if (!Number.isFinite(parsedLength) || parsedLength < 0 || parsedLength > MAX_UPLOAD_BYTES) {
      return res.status(413).json({ error: 'Payload Too Large' });
    }
  }

  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const forwardHeaders = {
    'content-type': contentType
  };
  if (rawContentLength !== undefined) {
    forwardHeaders['content-length'] = String(rawContentLength);
  }

  try {
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: forwardHeaders,
      body: req,
      duplex: 'half'
    });

    res.status(response.ok ? 200 : 502).json({ ok: response.ok });
  } catch (error) {
    console.error('Proxy error:', error);
    res.status(500).json({ ok: false, error: 'Failed to submit plugin' });
  }
}
