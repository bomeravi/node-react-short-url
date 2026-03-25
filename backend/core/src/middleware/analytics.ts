const UAParser = require('ua-parser-js');
const geoip = require('geoip-lite');
const pool = require('../config/db');

const getDeviceType = (ua) => {
  const parser = new UAParser(ua);
  const result = parser.getResult();
  const deviceType = result.device.type;
  if (!deviceType) return 'desktop';
  if (deviceType === 'mobile') return 'mobile';
  if (deviceType === 'tablet') return 'tablet';
  return 'desktop';
};

const trackClick = async ({ linkId, req }) => {
  try {
    const ua = req.headers['user-agent'] || '';
    const parser = new UAParser(ua);
    const result = parser.getResult();

    // Get real IP (handle proxies)
    const ip = (
      req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
      req.headers['x-real-ip'] ||
      req.connection.remoteAddress ||
      req.ip
    ).replace('::ffff:', '');

    const geo = geoip.lookup(ip) || {};
    const referrer = req.headers['referer'] || req.headers['referrer'] || null;

    await pool.query(
      `INSERT INTO clicks 
        (link_id, ip_address, country, country_code, city, browser, browser_version, os, os_version, device_type, referrer, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        linkId,
        ip || null,
        geo.country ? require('geoip-lite').lookup(ip)?.country : (geo.country || null),
        geo.country || null,
        geo.city || null,
        result.browser.name || null,
        result.browser.version || null,
        result.os.name || null,
        result.os.version || null,
        getDeviceType(ua),
        referrer,
        ua || null,
      ]
    );

    // Increment click count
    await pool.query('UPDATE links SET click_count = click_count + 1 WHERE id = $1', [linkId]);
  } catch (err) {
    console.error('Analytics tracking error:', err.message);
  }
};

module.exports = { trackClick, getDeviceType };
