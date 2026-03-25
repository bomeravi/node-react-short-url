const passport = require('passport');
const { Strategy: LocalStrategy } = require('passport-local');
const { Strategy: JwtStrategy, ExtractJwt } = require('passport-jwt');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const { Strategy: FacebookStrategy } = require('passport-facebook');
const bcrypt = require('bcryptjs');
const pool = require('./db');
const { hashToken } = require('../utils/tokens');
const { generateUniqueUsername, baseFromEmailOrName } = require('../utils/usernames');
const { getUserProviders, providersToText, providerLabel } = require('../utils/providers');

const parseLinkState = (state) => {
  if (!state || !state.startsWith('link_')) return null;
  return state.slice(5);
};

const resolveLinkToken = async (state) => {
  const rawToken = parseLinkState(state);
  if (!rawToken) return { isLink: false };
  const tokenHash = hashToken(rawToken);
  const result = await pool.query(
    'SELECT user_id FROM oauth_link_tokens WHERE token_hash = $1 AND expires_at > NOW()',
    [tokenHash]
  );
  if (!result.rows[0]) return { isLink: true, error: 'Link request expired or invalid', tokenHash };
  return { isLink: true, userId: result.rows[0].user_id, tokenHash };
};

const clearLinkToken = async (tokenHash) => {
  if (!tokenHash) return;
  await pool.query('DELETE FROM oauth_link_tokens WHERE token_hash = $1', [tokenHash]);
};

const buildExistingAccountMessage = async (user, provider) => {
  const providers = await getUserProviders(user.id);
  const providerText = providersToText(providers);
  if (providers.length) {
    return `This email is associated with ${providerText}. Please sign in with ${providerText}, then link ${providerLabel(provider)} from your profile.`;
  }
  return `This email is registered with a password. Please sign in with email/username and password, then link ${providerLabel(provider)} from your profile.`;
};

// Local strategy (username/email + password)
passport.use(new LocalStrategy(
  { usernameField: 'login', passwordField: 'password' },
  async (login, password, done) => {
    try {
      const result = await pool.query(
        'SELECT * FROM users WHERE email = $1 OR username = $1',
        [login]
      );
      const user = result.rows[0];
      if (!user) return done(null, false, { message: 'User not found' });
      if (!user.password_hash) {
        const providers = await getUserProviders(user.id);
        const providerText = providersToText(providers);
        const message = providerText
          ? `This email is linked to ${providerText}. Please use ${providerText} login.`
          : 'Please use social login.';
        return done(null, false, { message, code: 'SOCIAL_ONLY', providers });
      }
      if (!user.email_verified) {
        return done(null, false, { message: 'Please verify your email before logging in.', code: 'EMAIL_NOT_VERIFIED' });
      }
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) return done(null, false, { message: 'Invalid password' });
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }
));

// JWT strategy
passport.use(new JwtStrategy(
  {
    jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: process.env.JWT_SECRET,
  },
  async (payload, done) => {
    try {
      const result = await pool.query('SELECT * FROM users WHERE id = $1 AND is_active = true', [payload.id]);
      const user = result.rows[0];
      if (!user) return done(null, false);
      return done(null, user);
    } catch (err) {
      return done(err);
    }
  }
));

const createOAuthHandler = ({ provider, getEmail, getDisplayName, getAvatar }) => {
  return async (req, accessToken, refreshToken, profile, done) => {
    try {
      const linkInfo = await resolveLinkToken(req.query.state);
      if (linkInfo.isLink && linkInfo.error) {
        await clearLinkToken(linkInfo.tokenHash);
        return done(null, false, { link: true, message: linkInfo.error, provider });
      }

      if (linkInfo.isLink && linkInfo.userId) {
        const existing = await pool.query(
          'SELECT user_id FROM oauth_accounts WHERE provider = $1 AND provider_id = $2',
          [provider, profile.id]
        );
        if (existing.rows[0] && existing.rows[0].user_id !== linkInfo.userId) {
          await clearLinkToken(linkInfo.tokenHash);
          return done(null, false, { link: true, message: 'This social account is already linked to another user.', provider });
        }

        await pool.query(
          'INSERT INTO oauth_accounts (user_id, provider, provider_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [linkInfo.userId, provider, profile.id]
        );
        await clearLinkToken(linkInfo.tokenHash);

        const userResult = await pool.query('SELECT * FROM users WHERE id = $1', [linkInfo.userId]);
        return done(null, userResult.rows[0], { link: true, provider });
      }

      let result = await pool.query(
        'SELECT u.* FROM users u JOIN oauth_accounts o ON u.id = o.user_id WHERE o.provider = $1 AND o.provider_id = $2',
        [provider, profile.id]
      );
      if (result.rows[0]) return done(null, result.rows[0]);

      let email = getEmail(profile);
      if (!email && provider === 'facebook') {
        email = `fb_${profile.id}@placeholder.com`;
      }

      if (email) {
        result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (result.rows[0]) {
          const message = await buildExistingAccountMessage(result.rows[0], provider);
          return done(null, false, { message, code: 'ACCOUNT_EXISTS' });
        }
      }

      const displayName = getDisplayName(profile);
      const avatarUrl = getAvatar(profile);
      const usernameBase = baseFromEmailOrName(email, displayName);
      const username = await generateUniqueUsername(pool, usernameBase);

      const newUser = await pool.query(
        'INSERT INTO users (email, display_name, avatar_url, username, email_verified) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [email, displayName, avatarUrl, username, true]
      );
      const user = newUser.rows[0];

      await pool.query(
        'INSERT INTO oauth_accounts (user_id, provider, provider_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
        [user.id, provider, profile.id]
      );

      return done(null, user);
    } catch (err) {
      return done(err);
    }
  };
};

// Google OAuth
if (process.env.GOOGLE_CLIENT_ID) {
  passport.use(new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      callbackURL: process.env.GOOGLE_CALLBACK_URL,
      passReqToCallback: true,
    },
    createOAuthHandler({
      provider: 'google',
      getEmail: (profile) => profile.emails?.[0]?.value,
      getDisplayName: (profile) => profile.displayName,
      getAvatar: (profile) => profile.photos?.[0]?.value,
    })
  ));
}

// Facebook OAuth
if (process.env.FACEBOOK_APP_ID) {
  passport.use(new FacebookStrategy(
    {
      clientID: process.env.FACEBOOK_APP_ID,
      clientSecret: process.env.FACEBOOK_APP_SECRET,
      callbackURL: process.env.FACEBOOK_CALLBACK_URL,
      profileFields: ['id', 'emails', 'name', 'displayName', 'photos'],
      passReqToCallback: true,
    },
    createOAuthHandler({
      provider: 'facebook',
      getEmail: (profile) => profile.emails?.[0]?.value,
      getDisplayName: (profile) => profile.displayName,
      getAvatar: (profile) => profile.photos?.[0]?.value,
    })
  ));
}

module.exports = passport;
