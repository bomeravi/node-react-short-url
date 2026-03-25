const router = require('express').Router();
const pool = require('../config/db');
const redis = require('../config/redis');
const { trackClick } = require('../middleware/analytics');

const renderNotFound = (res) => {
  return res.status(404).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Link not found</title>
    <style>
      :root { color-scheme: light; }
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f9fafb; color: #111827; }
      .wrap { min-height: 100vh; display: grid; place-items: center; padding: 24px; }
      .card { background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 32px; max-width: 420px; width: 100%; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.05); }
      h1 { font-size: 20px; margin: 0 0 8px; }
      p { margin: 0; color: #6b7280; font-size: 14px; line-height: 1.5; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <div class="card">
        <h1>Link not found</h1>
        <p>The link you tried to open doesn’t exist or is no longer available.</p>
      </div>
    </div>
  </body>
</html>`);
};

// GET /r/:slug — redirect to original URL
router.get('/:slug', async (req, res) => {
  const { slug } = req.params;

  try {
    // 1. Check Redis cache first (fast path)
    let originalUrl = await redis.get(`url:${slug}`);

    if (!originalUrl) {
      // 2. Redis miss → query PostgreSQL
      const result = await pool.query(
        `SELECT id, original_url, is_active, expires_at 
         FROM links WHERE slug = $1`,
        [slug]
      );

      const link = result.rows[0];

      if (!link) {
        return renderNotFound(res);
      }

      if (!link.is_active) {
        return renderNotFound(res);
      }

      if (link.expires_at && new Date(link.expires_at) < new Date()) {
        return res.status(410).json({ error: 'Link has expired' });
      }

      originalUrl = link.original_url;

      // Write back to Redis cache (TTL: 24h)
      await redis.setex(`url:${slug}`, 86400, originalUrl);

      // Track analytics (non-blocking)
      setImmediate(() => trackClick({ linkId: link.id, req }));
    } else {
      // Get link ID for analytics from DB (async, don't block redirect)
      setImmediate(async () => {
        try {
          const result = await pool.query('SELECT id FROM links WHERE slug = $1', [slug]);
          if (result.rows[0]) {
            await trackClick({ linkId: result.rows[0].id, req });
          }
        } catch (err) {
          console.error('Async analytics error:', err.message);
        }
      });
    }

    // 3. Redirect immediately
    res.redirect(301, originalUrl);
  } catch (err) {
    console.error('Redirect error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
