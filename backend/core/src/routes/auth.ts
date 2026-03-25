const router = require('express').Router();
const bcrypt = require('bcryptjs');
const passport = require('passport');
const { body, validationResult } = require('express-validator');
const pool = require('../config/db');
const { signToken, formatUser } = require('../utils/jwt');
const { authenticate } = require('../middleware/auth');
const { createToken, hashToken } = require('../utils/tokens');
const { generateUniqueUsername, baseFromEmailOrName } = require('../utils/usernames');
const { getUserProviders, providersToText, providerLabel } = require('../utils/providers');
const { enqueueEmail } = require('../utils/emailQueue');

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
const EMAIL_VERIFY_TTL_HOURS = parseInt(process.env.EMAIL_VERIFY_TTL_HOURS || '24', 10);
const RESET_PASSWORD_TTL_MINUTES = parseInt(process.env.RESET_PASSWORD_TTL_MINUTES || '60', 10);
const LINK_TOKEN_TTL_MINUTES = parseInt(process.env.OAUTH_LINK_TTL_MINUTES || '10', 10);

const buildVerifyEmail = (token) => {
  const url = `${FRONTEND_URL}/verify-email?token=${token}`;
  return {
    subject: 'Verify your ShortUrl email',
    text: `Welcome to ShortUrl! Verify your email to activate your account: ${url}`,
    html: `
      <p>Welcome to ShortUrl!</p>
      <p>Please verify your email to activate your account:</p>
      <p><a href="${url}">${url}</a></p>
    `,
  };
};

const buildResetEmail = (token) => {
  const url = `${FRONTEND_URL}/reset-password?token=${token}`;
  return {
    subject: 'Reset your ShortUrl password',
    text: `We received a request to reset your password. Set a new password here: ${url}`,
    html: `
      <p>We received a request to reset your ShortUrl password.</p>
      <p>Set a new password here:</p>
      <p><a href="${url}">${url}</a></p>
    `,
  };
};

const oauthCallback = (provider) => (req, res, next) => {
  passport.authenticate(provider, { session: false }, (err, user, info) => {
    if (err) return next(err);
    if (!user) {
      const message = info?.message || 'OAuth failed';
      if (info?.link) {
        const params = new URLSearchParams({ link: provider, status: 'error', message });
        return res.redirect(`${FRONTEND_URL}/profile?${params.toString()}`);
      }
      return res.redirect(`${FRONTEND_URL}/login?error=${encodeURIComponent(message)}`);
    }

    if (info?.link) {
      const params = new URLSearchParams({ link: provider, status: 'success' });
      return res.redirect(`${FRONTEND_URL}/profile?${params.toString()}`);
    }

    const token = signToken(user);
    return res.redirect(`${FRONTEND_URL}/oauth/callback?token=${token}`);
  })(req, res, next);
};

// POST /api/auth/register
router.post('/register', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('display_name').optional().isLength({ max: 100 }),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email, password, display_name } = req.body;
  try {
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows[0]) return res.status(409).json({ error: 'Email already registered' });

    const usernameBase = baseFromEmailOrName(email, display_name);
    const username = await generateUniqueUsername(pool, usernameBase);
    const password_hash = await bcrypt.hash(password, 12);

    const { token, tokenHash } = createToken();
    const expires = new Date(Date.now() + EMAIL_VERIFY_TTL_HOURS * 60 * 60 * 1000);

    const result = await pool.query(
      `INSERT INTO users (email, password_hash, username, display_name, email_verified, email_verification_token, email_verification_expires)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [email, password_hash, username, display_name || null, false, tokenHash, expires]
    );
    const user = result.rows[0];

    const message = buildVerifyEmail(token);
    try {
      await enqueueEmail({
        to: email,
        ...message,
        meta: { type: 'verify_email' },
      });
    } catch (err) {
      await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
      throw err;
    }

    res.status(201).json({
      message: 'Verification email sent. Please check your inbox.',
      requires_verification: true,
      email,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/login
router.post('/login', [
  body('login').notEmpty().withMessage('Email or username required'),
  body('password').notEmpty(),
], (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  passport.authenticate('local', { session: false }, async (err, user, info) => {
    if (err) return next(err);
    if (!user) return res.status(401).json({ error: info?.message || 'Invalid credentials', code: info?.code, providers: info?.providers });
    const token = signToken(user);
    const providers = await getUserProviders(user.id);
    res.json({ token, user: formatUser(user, providers) });
  })(req, res, next);
});

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  const providers = await getUserProviders(req.user.id);
  res.json({ user: formatUser(req.user, providers) });
});

// POST /api/auth/verify-email
router.post('/verify-email', [
  body('token').notEmpty().withMessage('Token required'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const tokenHash = hashToken(req.body.token);
  try {
    const result = await pool.query(
      `SELECT * FROM users
       WHERE email_verification_token = $1 AND email_verification_expires > NOW()`,
      [tokenHash]
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Invalid or expired verification token' });

    await pool.query(
      `UPDATE users
       SET email_verified = true,
           email_verification_token = NULL,
           email_verification_expires = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [user.id]
    );

    res.json({ message: 'Email verified. You can now sign in.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail(),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { email } = req.body;
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];

    if (!user) {
      return res.json({ message: 'If an account exists, you will receive a reset email shortly.' });
    }

    if (!user.password_hash) {
      const providers = await getUserProviders(user.id);
      const providerText = providersToText(providers);
      const message = providerText
        ? `This email is linked to ${providerText}. Please use that login, then add a password from your profile.`
        : 'This account uses social login. Please sign in with your social provider.';
      return res.status(400).json({ error: message });
    }

    const { token, tokenHash } = createToken();
    const expires = new Date(Date.now() + RESET_PASSWORD_TTL_MINUTES * 60 * 1000);

    await pool.query(
      `UPDATE users
       SET password_reset_token = $1,
           password_reset_expires = $2,
           updated_at = NOW()
       WHERE id = $3`,
      [tokenHash, expires, user.id]
    );

    const message = buildResetEmail(token);
    await enqueueEmail({
      to: email,
      ...message,
      meta: { type: 'reset_password' },
    });

    res.json({ message: 'If an account exists, you will receive a reset email shortly.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', [
  body('token').notEmpty().withMessage('Token required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  try {
    const result = await pool.query(
      `SELECT * FROM users
       WHERE password_reset_token = $1 AND password_reset_expires > NOW()`,
      [tokenHash]
    );
    const user = result.rows[0];
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset token' });

    const password_hash = await bcrypt.hash(password, 12);
    await pool.query(
      `UPDATE users
       SET password_hash = $1,
           password_reset_token = NULL,
           password_reset_expires = NULL,
           email_verified = true,
           updated_at = NOW()
       WHERE id = $2`,
      [password_hash, user.id]
    );

    res.json({ message: 'Password reset successful. You can now sign in.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/set-password
router.post('/set-password', authenticate, [
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  try {
    if (req.user.password_hash) {
      return res.status(400).json({ error: 'Password already set. Use reset password instead.' });
    }
    const password_hash = await bcrypt.hash(req.body.password, 12);
    const result = await pool.query(
      `UPDATE users
       SET password_hash = $1,
           email_verified = true,
           updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [password_hash, req.user.id]
    );
    const providers = await getUserProviders(req.user.id);
    res.json({ user: formatUser(result.rows[0], providers) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST /api/auth/change-password
router.post('/change-password', authenticate, [
  body('current_password').notEmpty().withMessage('Current password is required'),
  body('new_password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const { current_password, new_password } = req.body;
  try {
    if (!req.user.password_hash) {
      return res.status(400).json({ error: 'No password set. Use "Set password" instead.' });
    }

    if (current_password === new_password) {
      return res.status(400).json({ error: 'New password must be different from current password' });
    }

    const valid = await bcrypt.compare(current_password, req.user.password_hash);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });

    const password_hash = await bcrypt.hash(new_password, 12);
    const result = await pool.query(
      `UPDATE users
       SET password_hash = $1,
           updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [password_hash, req.user.id]
    );
    const providers = await getUserProviders(req.user.id);
    res.json({ user: formatUser(result.rows[0], providers) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// GET /api/auth/providers
router.get('/providers', authenticate, async (req, res) => {
  const providers = await getUserProviders(req.user.id);
  res.json({ providers });
});

// POST /api/auth/link/:provider
router.post('/link/:provider', authenticate, async (req, res) => {
  const provider = req.params.provider;
  if (!['google', 'facebook'].includes(provider)) {
    return res.status(400).json({ error: 'Unsupported provider' });
  }
  if (provider === 'google' && !process.env.GOOGLE_CLIENT_ID) {
    return res.status(400).json({ error: 'Google login is not configured' });
  }
  if (provider === 'facebook' && !process.env.FACEBOOK_APP_ID) {
    return res.status(400).json({ error: 'Facebook login is not configured' });
  }

  try {
    const { token, tokenHash } = createToken();
    const expires = new Date(Date.now() + LINK_TOKEN_TTL_MINUTES * 60 * 1000);
    await pool.query('DELETE FROM oauth_link_tokens WHERE user_id = $1', [req.user.id]);
    await pool.query(
      'INSERT INTO oauth_link_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
      [req.user.id, tokenHash, expires]
    );

    const url = `${BASE_URL}/api/auth/${provider}?state=link_${token}`;
    res.json({ url, provider: providerLabel(provider) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Google OAuth
router.get('/google', (req, res, next) => {
  const options = { scope: ['profile', 'email'], session: false };
  if (req.query.state) options.state = req.query.state;
  passport.authenticate('google', options)(req, res, next);
});
router.get('/google/callback', oauthCallback('google'));

// Facebook OAuth
router.get('/facebook', (req, res, next) => {
  const options = { scope: ['email'], session: false };
  if (req.query.state) options.state = req.query.state;
  passport.authenticate('facebook', options)(req, res, next);
});
router.get('/facebook/callback', oauthCallback('facebook'));

// PUT /api/auth/profile
router.put('/profile', authenticate, [
  body('display_name').optional().isLength({ max: 100 }),
  body('username').optional().matches(/^[a-zA-Z0-9_]+$/).isLength({ min: 3, max: 30 }),
], async (req, res) => {
  const { display_name, username } = req.body;
  try {
    if (username) {
      const uExists = await pool.query('SELECT id FROM users WHERE username = $1 AND id != $2', [username, req.user.id]);
      if (uExists.rows[0]) return res.status(409).json({ error: 'Username already taken' });
    }
    const result = await pool.query(
      'UPDATE users SET display_name = COALESCE($1, display_name), username = COALESCE($2, username), updated_at = NOW() WHERE id = $3 RETURNING *',
      [display_name, username, req.user.id]
    );
    const providers = await getUserProviders(req.user.id);
    res.json({ user: formatUser(result.rows[0], providers) });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
