const jwt = require('jsonwebtoken');

const signToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
};

const formatUser = (user, providers = []) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  display_name: user.display_name,
  avatar_url: user.avatar_url,
  created_at: user.created_at,
  email_verified: Boolean(user.email_verified),
  has_password: Boolean(user.password_hash),
  providers,
});

module.exports = { signToken, formatUser };
