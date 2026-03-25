const { nanoid } = require('nanoid');
const pool = require('../config/db');

const generateSlug = async (customSlug = null) => {
  if (customSlug) {
    // Validate custom slug
    if (!/^[a-zA-Z0-9_-]+$/.test(customSlug)) {
      throw new Error('Slug can only contain letters, numbers, hyphens and underscores');
    }
    const existing = await pool.query('SELECT id FROM links WHERE slug = $1', [customSlug]);
    if (existing.rows[0]) throw new Error('This custom slug is already taken');
    return customSlug;
  }

  // Generate unique slug
  const length = parseInt(process.env.SLUG_LENGTH) || 7;
  let slug;
  let attempts = 0;
  do {
    slug = nanoid(length);
    const existing = await pool.query('SELECT id FROM links WHERE slug = $1', [slug]);
    if (!existing.rows[0]) return slug;
    attempts++;
  } while (attempts < 10);

  throw new Error('Could not generate unique slug');
};

module.exports = { generateSlug };
