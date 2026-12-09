const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password, appSlug } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  try {
    // The same email may exist in several apps (unique key is email + app_id).
    // When the client names an app, only that app's accounts are accepted; an account
    // from another app is reported as invalid credentials.
    const params = [email];
    let sql =
      'SELECT u.id, u.username, u.email, u.role, u.app_id, u.password_hash, a.slug ' +
      'FROM user_profiles u JOIN apps a ON a.id = u.app_id WHERE u.email = ?';
    if (appSlug) {
      sql += ' AND a.slug = ?';
      params.push(appSlug);
    }
    sql += ' ORDER BY u.created_at ASC';
    const [rows] = await pool.execute(sql, params);

    let user = null;
    for (const row of rows) {
      if (await bcrypt.compare(password, row.password_hash)) {
        user = row;
        break;
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const appId = user.app_id;
    const slug = user.slug;

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, appId, appSlug: slug },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    return res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        appId,
        appSlug: slug,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
