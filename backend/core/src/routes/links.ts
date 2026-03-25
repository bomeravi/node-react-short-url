const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const pool = require('../config/db');
const redis = require('../config/redis');
const { authenticate } = require('../middleware/auth');
const { generateSlug } = require('../utils/slug');

// GET /api/links — list user's links
router.get('/', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, search = '' } = req.query;
    const offset = (page - 1) * limit;

    const query = `
      SELECT l.*, 
        (SELECT COUNT(*) FROM clicks c WHERE c.link_id = l.id) as total_clicks
      FROM links l
      WHERE l.user_id = $1
        AND ($4 = '' OR l.original_url ILIKE $4 OR l.title ILIKE $4 OR l.slug ILIKE $4)
      ORDER BY l.created_at DESC
      LIMIT $2 OFFSET $3
    `;
    const countQuery = `
      SELECT COUNT(*) FROM links 
      WHERE user_id = $1 AND ($2 = '' OR original_url ILIKE $2 OR title ILIKE $2 OR slug ILIKE $2)
    `;
    const searchParam = search ? `%${search}%` : '';

    const [links, countResult] = await Promise.all([
      pool.query(query, [req.user.id, limit, offset, searchParam]),
      pool.query(countQuery, [req.user.id, searchParam]),
    ]);

    res.json({
      links: links.rows,
      total: parseInt(countResult.rows[0].count),
      page: parseInt(page),
      limit: parseInt(limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/links — create short link
router.post('/', authenticate, [
  body('original_url').isURL({ protocols: ['http', 'https'] }).withMessage('Invalid URL'),
  body('custom_slug').optional().matches(/^[a-zA-Z0-9_-]+$/).isLength({ min: 3, max: 20 }),
  body('title').optional().isLength({ max: 255 }),
  body('expires_at').optional().isISO8601(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { original_url, custom_slug, title, expires_at } = req.body;
  try {
    const slug = await generateSlug(custom_slug);
    const result = await pool.query(
      `INSERT INTO links (user_id, slug, original_url, title, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.user.id, slug, original_url, title || null, expires_at || null]
    );
    const link = result.rows[0];

    // Cache in Redis (TTL 24h)
    await redis.setex(`url:${slug}`, 86400, original_url);

    res.status(201).json({
      ...link,
      short_url: `${process.env.BASE_URL}/r/${slug}`,
    });
  } catch (err) {
    if (err.message.includes('slug')) return res.status(409).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/links/:id — get single link details
router.get('/:id', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM links WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Link not found' });
    res.json({
      ...result.rows[0],
      short_url: `${process.env.BASE_URL}/r/${result.rows[0].slug}`,
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT /api/links/:id — update link
router.put('/:id', authenticate, [
  body('title').optional().isLength({ max: 255 }),
  body('is_active').optional().isBoolean(),
  body('expires_at').optional().isISO8601(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { title, is_active, expires_at } = req.body;
  try {
    const result = await pool.query(
      `UPDATE links SET
        title = COALESCE($1, title),
        is_active = COALESCE($2, is_active),
        expires_at = COALESCE($3, expires_at),
        updated_at = NOW()
       WHERE id = $4 AND user_id = $5 RETURNING *`,
      [title, is_active, expires_at, req.params.id, req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Link not found' });

    // Invalidate Redis cache if deactivated
    if (is_active === false) {
      await redis.del(`url:${result.rows[0].slug}`);
    }

    res.json({
      ...result.rows[0],
      short_url: `${process.env.BASE_URL}/r/${result.rows[0].slug}`,
    });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE /api/links/:id
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM links WHERE id = $1 AND user_id = $2 RETURNING slug',
      [req.params.id, req.user.id]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'Link not found' });
    await redis.del(`url:${result.rows[0].slug}`);
    res.json({ message: 'Link deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
