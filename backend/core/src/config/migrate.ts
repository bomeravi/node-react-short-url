require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const migrate = async () => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        username VARCHAR(50) UNIQUE,
        email VARCHAR(255) UNIQUE NOT NULL,
        password_hash VARCHAR(255),
        display_name VARCHAR(100),
        avatar_url TEXT,
        is_active BOOLEAN DEFAULT true,
        email_verified BOOLEAN DEFAULT false,
        email_verification_token VARCHAR(64),
        email_verification_expires TIMESTAMPTZ,
        password_reset_token VARCHAR(64),
        password_reset_expires TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS email_verified BOOLEAN DEFAULT false
    `);
    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS email_verification_token VARCHAR(64)
    `);
    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS email_verification_expires TIMESTAMPTZ
    `);
    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS password_reset_token VARCHAR(64)
    `);
    await client.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS password_reset_expires TIMESTAMPTZ
    `);
    await client.query(`
      UPDATE users
      SET email_verified = true
      WHERE email_verified IS NULL OR (email_verified = false AND email_verification_token IS NULL)
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS oauth_accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider VARCHAR(50) NOT NULL,
        provider_id VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(provider, provider_id)
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS oauth_link_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS links (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        slug VARCHAR(20) UNIQUE NOT NULL,
        original_url TEXT NOT NULL,
        title VARCHAR(255),
        description TEXT,
        is_active BOOLEAN DEFAULT true,
        expires_at TIMESTAMPTZ,
        click_count BIGINT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS clicks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        link_id UUID NOT NULL REFERENCES links(id) ON DELETE CASCADE,
        clicked_at TIMESTAMPTZ DEFAULT NOW(),
        ip_address INET,
        country VARCHAR(100),
        country_code CHAR(2),
        city VARCHAR(100),
        browser VARCHAR(100),
        browser_version VARCHAR(50),
        os VARCHAR(100),
        os_version VARCHAR(50),
        device_type VARCHAR(20),
        referrer TEXT,
        user_agent TEXT
      )
    `);

    await client.query(`CREATE INDEX IF NOT EXISTS idx_links_slug ON links(slug)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_links_user_id ON links(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_oauth_link_tokens_user_id ON oauth_link_tokens(user_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_clicks_link_id ON clicks(link_id)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_clicks_clicked_at ON clicks(clicked_at)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_clicks_country ON clicks(country_code)`);
    await client.query(`CREATE INDEX IF NOT EXISTS idx_clicks_device ON clicks(device_type)`);

    await client.query('COMMIT');
    console.log('✅ Migration completed successfully');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Migration failed:', err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
};

migrate();
