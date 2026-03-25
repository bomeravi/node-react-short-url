const router = require('express').Router();
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');

// GET /api/analytics/:linkId/summary
router.get('/:linkId/summary', authenticate, async (req, res) => {
  try {
    const link = await pool.query(
      'SELECT * FROM links WHERE id = $1 AND user_id = $2',
      [req.params.linkId, req.user.id]
    );
    if (!link.rows[0]) return res.status(404).json({ error: 'Link not found' });

    const { days = 30 } = req.query;
    const since = `NOW() - INTERVAL '${parseInt(days)} days'`;

    const [total, byDevice, byCountry, byBrowser, byOS, byDay, recent] = await Promise.all([
      pool.query(`SELECT COUNT(*) as total FROM clicks WHERE link_id = $1 AND clicked_at > ${since}`, [req.params.linkId]),

      pool.query(`SELECT device_type, COUNT(*) as count FROM clicks WHERE link_id = $1 AND clicked_at > ${since} GROUP BY device_type ORDER BY count DESC`, [req.params.linkId]),

      pool.query(`SELECT country, country_code, COUNT(*) as count FROM clicks WHERE link_id = $1 AND clicked_at > ${since} AND country IS NOT NULL GROUP BY country, country_code ORDER BY count DESC LIMIT 10`, [req.params.linkId]),

      pool.query(`SELECT browser, COUNT(*) as count FROM clicks WHERE link_id = $1 AND clicked_at > ${since} AND browser IS NOT NULL GROUP BY browser ORDER BY count DESC LIMIT 10`, [req.params.linkId]),

      pool.query(`SELECT os, COUNT(*) as count FROM clicks WHERE link_id = $1 AND clicked_at > ${since} AND os IS NOT NULL GROUP BY os ORDER BY count DESC LIMIT 10`, [req.params.linkId]),

      pool.query(`
        SELECT DATE_TRUNC('day', clicked_at) as date, COUNT(*) as count
        FROM clicks WHERE link_id = $1 AND clicked_at > ${since}
        GROUP BY date ORDER BY date ASC
      `, [req.params.linkId]),

      pool.query(`
        SELECT clicked_at, country, country_code, browser, os, device_type, referrer
        FROM clicks WHERE link_id = $1
        ORDER BY clicked_at DESC LIMIT 20
      `, [req.params.linkId]),
    ]);

    res.json({
      link: { ...link.rows[0], short_url: `${process.env.BASE_URL}/r/${link.rows[0].slug}` },
      summary: {
        total_clicks: parseInt(total.rows[0].total),
        by_device: byDevice.rows,
        by_country: byCountry.rows,
        by_browser: byBrowser.rows,
        by_os: byOS.rows,
        by_day: byDay.rows,
        recent_clicks: recent.rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/analytics/dashboard — overall stats for user
router.get('/dashboard/overview', authenticate, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const since = `NOW() - INTERVAL '${parseInt(days)} days'`;

    const [totalLinks, totalClicks, topLinks, clicksByDay, deviceBreakdown] = await Promise.all([
      pool.query('SELECT COUNT(*) FROM links WHERE user_id = $1', [req.user.id]),

      pool.query(`
        SELECT COUNT(*) FROM clicks c 
        JOIN links l ON c.link_id = l.id 
        WHERE l.user_id = $1 AND c.clicked_at > ${since}
      `, [req.user.id]),

      pool.query(`
        SELECT l.slug, l.title, l.original_url, l.click_count,
          COUNT(c.id) as recent_clicks
        FROM links l
        LEFT JOIN clicks c ON c.link_id = l.id AND c.clicked_at > ${since}
        WHERE l.user_id = $1
        GROUP BY l.id ORDER BY recent_clicks DESC LIMIT 5
      `, [req.user.id]),

      pool.query(`
        SELECT DATE_TRUNC('day', c.clicked_at) as date, COUNT(*) as count
        FROM clicks c JOIN links l ON c.link_id = l.id
        WHERE l.user_id = $1 AND c.clicked_at > ${since}
        GROUP BY date ORDER BY date ASC
      `, [req.user.id]),

      pool.query(`
        SELECT device_type, COUNT(*) as count
        FROM clicks c JOIN links l ON c.link_id = l.id
        WHERE l.user_id = $1 AND c.clicked_at > ${since} AND c.device_type IS NOT NULL
        GROUP BY device_type
      `, [req.user.id]),
    ]);

    res.json({
      total_links: parseInt(totalLinks.rows[0].count),
      total_clicks: parseInt(totalClicks.rows[0].count),
      top_links: topLinks.rows,
      clicks_by_day: clicksByDay.rows,
      device_breakdown: deviceBreakdown.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
