const pool = require('../config/db');

const providerLabel = (provider) => {
  switch (provider) {
    case 'google':
      return 'Google';
    case 'facebook':
      return 'Facebook';
    default:
      return provider;
  }
};

const getUserProviders = async (userId) => {
  const result = await pool.query(
    'SELECT provider FROM oauth_accounts WHERE user_id = $1 ORDER BY provider',
    [userId]
  );
  return result.rows.map((row) => row.provider);
};

const providersToText = (providers = []) => {
  const labels = providers.map(providerLabel);
  if (labels.length === 0) return '';
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} or ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, or ${labels[labels.length - 1]}`;
};

module.exports = { providerLabel, getUserProviders, providersToText };
