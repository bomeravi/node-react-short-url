const { nanoid } = require('nanoid');

const normalizeBase = (value) => {
  if (!value) return 'user';
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length < 3) return 'user';
  return cleaned;
};

const generateUniqueUsername = async (pool, baseValue) => {
  const base = normalizeBase(baseValue);
  const maxLength = 30;
  const baseTrimmed = base.slice(0, maxLength);

  const exists = await pool.query('SELECT 1 FROM users WHERE username = $1', [baseTrimmed]);
  if (!exists.rows[0]) return baseTrimmed;

  for (let i = 0; i < 5; i += 1) {
    const suffix = nanoid(5).toLowerCase();
    const trimmed = base.slice(0, Math.max(3, maxLength - suffix.length - 1));
    const candidate = `${trimmed}_${suffix}`;
    const check = await pool.query('SELECT 1 FROM users WHERE username = $1', [candidate]);
    if (!check.rows[0]) return candidate;
  }

  return `user_${nanoid(6).toLowerCase()}`;
};

const baseFromEmailOrName = (email, displayName) => {
  if (email) {
    const local = email.split('@')[0];
    if (local) return local;
  }
  if (displayName) return displayName;
  return 'user';
};

module.exports = { generateUniqueUsername, baseFromEmailOrName };
