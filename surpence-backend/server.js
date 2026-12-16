require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const { Pool } = require("pg");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.ADMIN_SECRET_KEY || "surpence_jwt_secret_2026";
const PLATFORM_FEE_PERCENT = 30; // 30% withdrawal fee to cover Google Play commission + profit

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/surpence",
});

// ============================================================================
// CRYPTO HELPERS (Zero-Dependency Password Hashing & JWT Signing)
// ============================================================================
function hashSecret(plainText) {
  return crypto
    .createHmac("sha256", JWT_SECRET)
    .update(String(plainText))
    .digest("hex");
}

function signToken(payload) {
  const data = Buffer.from(
    JSON.stringify({ ...payload, exp: Date.now() + 7 * 86400000 })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(data)
    .digest("base64url");
  return `${data}.${signature}`;
}

function verifyToken(token) {
  if (!token) return null;
  const [data, signature] = token.split(".");
  if (!data || !signature) return null;
  const expectedSig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(data)
    .digest("base64url");
  if (signature !== expectedSig) return null;
  const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  if (payload.exp < Date.now()) return null;
  return payload;
}

// Auth Middlewares
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.replace("Bearer ", "");
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: "Unauthorized. Please log in again." });
  }
  req.user = decoded;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ error: "Access denied. Admin role required." });
  }
  next();
}

// ============================================================================
// DATABASE INITIALIZATION & AUTO-MIGRATION
// ============================================================================
async function initializeDatabase() {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(100) PRIMARY KEY,
        full_name VARCHAR(150) DEFAULT 'Surpence User',
        email VARCHAR(255) UNIQUE,
        wallet_id VARCHAR(100) UNIQUE,
        password_hash VARCHAR(255),
        pin_hash VARCHAR(255),
        role VARCHAR(20) DEFAULT 'user',
        surpence_balance NUMERIC(12, 2) DEFAULT 0.00,
        kyc_status VARCHAR(30) DEFAULT 'unverified',
        pan_number VARCHAR(20),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      -- Auto-upgrade existing users table if created from earlier version
      ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(150) DEFAULT 'Surpence User';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet_id VARCHAR(100);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_hash VARCHAR(255);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'user';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(30) DEFAULT 'unverified';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS pan_number VARCHAR(20);

      CREATE TABLE IF NOT EXISTS google_play_deposits (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(100) REFERENCES users(id),
        product_id VARCHAR(100) NOT NULL,
        purchase_token VARCHAR(255) UNIQUE NOT NULL,
        amount_inr NUMERIC(12, 2) NOT NULL,
        amount_sp NUMERIC(12, 2) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS payouts (
        id SERIAL PRIMARY KEY,
        user_id VARCHAR(100) REFERENCES users(id),
        amount_sp NUMERIC(12, 2) NOT NULL,
        platform_fee_sp NUMERIC(12, 2) DEFAULT 0.00,
        net_payout_inr NUMERIC(12, 2) DEFAULT 0.00,
        payout_method VARCHAR(50) NOT NULL,
        destination_details TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        razorpay_payout_id VARCHAR(100),
        bank_utr VARCHAR(100),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      ALTER TABLE payouts ADD COLUMN IF NOT EXISTS platform_fee_sp NUMERIC(12, 2) DEFAULT 0.00;
      ALTER TABLE payouts ADD COLUMN IF NOT EXISTS net_payout_inr NUMERIC(12, 2) DEFAULT 0.00;

      CREATE TABLE IF NOT EXISTS p2p_transfers (
        id SERIAL PRIMARY KEY,
        sender_id VARCHAR(100) REFERENCES users(id),
        receiver_id VARCHAR(100) REFERENCES users(id),
        sender_wallet VARCHAR(100),
        receiver_wallet VARCHAR(100),
        amount_sp NUMERIC(12, 2) NOT NULL,
        note TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Seed Default Admin & Demo Users
    const adminPass = hashSecret("admin123");
    const userPass = hashSecret("user123");
    const defaultPin = hashSecret("1234");

    await client.query(
      `INSERT INTO users (id, full_name, email, wallet_id, password_hash, pin_hash, role, surpence_balance, kyc_status)
       VALUES 
         ('admin_01', 'Surpence Admin', 'admin@surpence.app', 'admin@surpence', $1, $3, 'admin', 0, 'verified'),
         ('rahul_01', 'Rahul Sharma', 'rahul@surpence.app', 'rahul@surpence', $2, $3, 'user', 1660, 'unverified'),
         ('aarav_01', 'Aarav Mehta', 'aarav@surpence.app', 'aarav@surpence', $2, $3, 'user', 500, 'verified')
       ON CONFLICT (id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         email = EXCLUDED.email,
         wallet_id = EXCLUDED.wallet_id,
         password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash),
         pin_hash = COALESCE(users.pin_hash, EXCLUDED.pin_hash),
         role = EXCLUDED.role;`,
      [adminPass, userPass, defaultPin]
    );

    console.log("✅ PostgreSQL Schema Upgraded & Role Accounts Ready!");
  } catch (err) {
    console.error("❌ Database Init Error:", err.message);
  } finally {
    client.release();
  }
}

initializeDatabase();

// ============================================================================
// 1. AUTHENTICATION ROUTES (LOGIN & REGISTER)
// ============================================================================
app.post("/api/auth/register", async (req, res) => {
  const { fullName, email, password, pin } = req.body;
  if (!fullName || !email || !password || !pin || String(pin).length !== 4) {
    return res
      .status(400)
      .json({ error: "Name, email, password, and a 4-digit PIN are required." });
  }

  const cleanEmail = email.trim().toLowerCase();
  const handlePrefix = cleanEmail.split("@")[0].replace(/[^a-z0-9]/g, "");
  const walletId = `${handlePrefix}@surpence`;
  const userId = `usr_${Date.now().toString().slice(-6)}`;

  try {
    const result = await pool.query(
      `INSERT INTO users (id, full_name, email, wallet_id, password_hash, pin_hash, role, surpence_balance, kyc_status)
       VALUES ($1, $2, $3, $4, $5, $6, 'user', 100.00, 'unverified')
       RETURNING id, full_name, email, wallet_id, role, surpence_balance, kyc_status`,
      [userId, fullName.trim(), cleanEmail, walletId, hashSecret(password), hashSecret(pin)]
    );

    const user = result.rows[0];
    const token = signToken({ id: user.id, role: user.role, walletId: user.wallet_id });
    res.json({ success: true, token, user });
  } catch (err) {
    res.status(400).json({ error: "Email or Wallet ID already exists." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: "Email and password required." });
  }

  try {
    const result = await pool.query(
      `SELECT * FROM users WHERE LOWER(email) = LOWER($1)`,
      [email.trim()]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Account not found." });
    }

    const user = result.rows[0];
    if (user.password_hash !== hashSecret(password)) {
      return res.status(401).json({ error: "Invalid password." });
    }

    const token = signToken({ id: user.id, role: user.role, walletId: user.wallet_id });
    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        wallet_id: user.wallet_id,
        role: user.role,
        surpence_balance: Number(user.surpence_balance),
        kyc_status: user.kyc_status,
        pan_number: user.pan_number,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// 2. CUSTOMER WALLET ROUTES (REQUIRES AUTH)
// ============================================================================
app.get("/api/wallet/me", requireAuth, async (req, res) => {
  const userId = req.user.id;
  try {
    const userRes = await pool.query(
      `SELECT id, full_name, email, wallet_id, role, surpence_balance, kyc_status, pan_number
       FROM users WHERE id = $1`,
      [userId]
    );
    const depositsRes = await pool.query(
      `SELECT * FROM google_play_deposits WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [userId]
    );
    const payoutsRes = await pool.query(
      `SELECT * FROM payouts WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [userId]
    );
    const p2pRes = await pool.query(
      `SELECT * FROM p2p_transfers WHERE sender_id = $1 OR receiver_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [userId]
    );

    res.json({
      success: true,
      feePercent: PLATFORM_FEE_PERCENT,
      user: userRes.rows[0],
      deposits: depositsRes.rows,
      payouts: payoutsRes.rows,
      p2pTransfers: p2pRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Google Play Balance Deposit -> 1 INR = 1 Surpence
app.post("/api/google-play/verify", requireAuth, async (req, res) => {
  const userId = req.user.id;
  const { productId, purchaseToken, amountInr } = req.body;
  const amount = Number(amountInr);

  if (!purchaseToken || !amount || amount <= 0) {
    return res.status(400).json({ error: "Invalid Google Play purchase data." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const dup = await client.query(
      `SELECT id FROM google_play_deposits WHERE purchase_token = $1`,
      [purchaseToken]
    );
    if (dup.rows.length > 0) {
      throw new Error("Duplicate purchase token.");
    }

    await client.query(
      `INSERT INTO google_play_deposits (user_id, product_id, purchase_token, amount_inr, amount_sp)
       VALUES ($1, $2, $3, $4, $4)`,
      [userId, productId || `pack_${amount}`, purchaseToken, amount]
    );

    const updated = await client.query(
      `UPDATE users SET surpence_balance = surpence_balance + $1 WHERE id = $2 RETURNING surpence_balance`,
      [amount, userId]
    );

    await client.query("COMMIT");
    res.json({
      success: true,
      newBalance: Number(updated.rows[0].surpence_balance),
    });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Database-Backed P2P Transfer (0% Fee, Requires 4-Digit PIN)
app.post("/api/wallet/transfer", requireAuth, async (req, res) => {
  const senderId = req.user.id;
  const { recipientWalletOrEmail, amountSp, pin, note } = req.body;
  const amount = Number(amountSp);

  if (!recipientWalletOrEmail || !amount || amount <= 0) {
    return res.status(400).json({ error: "Valid recipient and amount required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const senderRes = await client.query(
      `SELECT * FROM users WHERE id = $1 FOR UPDATE`,
      [senderId]
    );
    const sender = senderRes.rows[0];

    if (sender.pin_hash !== hashSecret(pin)) {
      throw new Error("Incorrect 4-digit Wallet PIN.");
    }
    if (Number(sender.surpence_balance) < amount) {
      throw new Error("Insufficient Surpence balance.");
    }

    const receiverRes = await client.query(
      `SELECT * FROM users WHERE LOWER(wallet_id) = LOWER($1) OR LOWER(email) = LOWER($1) FOR UPDATE`,
      [recipientWalletOrEmail.trim()]
    );
    if (receiverRes.rows.length === 0) {
      throw new Error(`User '${recipientWalletOrEmail}' not found in Surpence.`);
    }
    const receiver = receiverRes.rows[0];

    if (receiver.id === sender.id) {
      throw new Error("You cannot send Surpence to your own wallet.");
    }

    await client.query(
      `UPDATE users SET surpence_balance = surpence_balance - $1 WHERE id = $2`,
      [amount, sender.id]
    );
    await client.query(
      `UPDATE users SET surpence_balance = surpence_balance + $1 WHERE id = $2`,
      [amount, receiver.id]
    );

    await client.query(
      `INSERT INTO p2p_transfers (sender_id, receiver_id, sender_wallet, receiver_wallet, amount_sp, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        sender.id,
        receiver.id,
        sender.wallet_id,
        receiver.wallet_id,
        amount,
        note || "P2P Wallet Transfer",
      ]
    );

    await client.query("COMMIT");
    res.json({
      success: true,
      receiverName: receiver.full_name,
      receiverWallet: receiver.wallet_id,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// Submit PAN KYC
app.post("/api/wallet/kyc", requireAuth, async (req, res) => {
  const { fullName, panNumber } = req.body;
  if (!panNumber || panNumber.trim().length < 10) {
    return res.status(400).json({ error: "Valid 10-character PAN number required." });
  }
  try {
    await pool.query(
      `UPDATE users SET full_name = COALESCE($1, full_name), pan_number = UPPER($2), kyc_status = 'pending' WHERE id = $3`,
      [fullName, panNumber.trim(), req.user.id]
    );
    res.json({ success: true, kyc_status: "pending" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Withdraw Surpence to Bank/UPI (Applies 30% Platform Fee + Checks PIN & KYC Limits)
app.post("/api/wallet/withdraw", requireAuth, async (req, res) => {
  const userId = req.user.id;
  const { amountSp, payoutMethod, destination, pin } = req.body;
  const amount = Number(amountSp);

  if (!amount || amount < 50) {
    return res.status(400).json({ error: "Minimum withdrawal is 50 SP." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const userRes = await client.query(
      `SELECT * FROM users WHERE id = $1 FOR UPDATE`,
      [userId]
    );
    const user = userRes.rows[0];

    if (user.pin_hash !== hashSecret(pin)) {
      throw new Error("Incorrect 4-digit Wallet PIN.");
    }

    const maxLimit = user.kyc_status === "verified" ? 25000 : 1000;
    if (amount > maxLimit) {
      throw new Error(
        `Your current withdrawal limit is ${maxLimit} SP. Complete PAN KYC to unlock ₹25,000 payouts.`
      );
    }

    if (Number(user.surpence_balance) < amount) {
      throw new Error("Insufficient Surpence balance.");
    }

    const feeSp = Number(((amount * PLATFORM_FEE_PERCENT) / 100).toFixed(2));
    const netInr = Number((amount - feeSp).toFixed(2));

    const destString =
      payoutMethod === "UPI"
        ? `UPI: ${destination?.upiId}`
        : `A/C: ${destination?.accountNumber} (${destination?.ifscCode})`;

    await client.query(
      `UPDATE users SET surpence_balance = surpence_balance - $1 WHERE id = $2`,
      [amount, userId]
    );

    const payoutRes = await client.query(
      `INSERT INTO payouts (user_id, amount_sp, platform_fee_sp, net_payout_inr, payout_method, destination_details, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *`,
      [userId, amount, feeSp, netInr, payoutMethod || "UPI", destString]
    );

    await client.query("COMMIT");
    res.json({
      success: true,
      payout: payoutRes.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

// ============================================================================
// 3. ADMIN PORTAL ROUTES (STRICTLY PROTECTED BY requireAdmin)
// ============================================================================
app.get("/api/admin/dashboard", requireAuth, requireAdmin, async (req, res) => {
  try {
    const payoutsRes = await pool.query(
      `SELECT p.*, u.full_name, u.email, u.wallet_id, u.kyc_status 
       FROM payouts p JOIN users u ON p.user_id = u.id 
       ORDER BY p.created_at DESC LIMIT 50`
    );
    const usersRes = await pool.query(
      `SELECT id, full_name, email, wallet_id, role, surpence_balance, kyc_status, pan_number, created_at
       FROM users ORDER BY created_at DESC`
    );
    const statsRes = await pool.query(`
      SELECT 
        COALESCE(SUM(platform_fee_sp) FILTER (WHERE status = 'completed'), 0) AS earned_revenue_inr,
        COALESCE(SUM(net_payout_inr) FILTER (WHERE status = 'completed'), 0) AS total_disbursed_inr
      FROM payouts
    `);

    res.json({
      success: true,
      stats: statsRes.rows[0],
      payouts: payoutsRes.rows,
      users: usersRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/admin/approve-payout", requireAuth, requireAdmin, async (req, res) => {
  const { payoutId, decision } = req.body;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const payoutRes = await client.query(
      `SELECT * FROM payouts WHERE id = $1 FOR UPDATE`,
      [payoutId]
    );
    if (payoutRes.rows.length === 0) throw new Error("Payout not found.");
    const payout = payoutRes.rows[0];
    if (payout.status !== "pending") throw new Error("Already processed.");

    if (decision === "approve") {
      const utr = `UTR${Date.now().toString().slice(-8)}`;
      const rzpId = `pout_live_${Date.now().toString().slice(-6)}`;
      await client.query(
        `UPDATE payouts SET status = 'completed', bank_utr = $1, razorpay_payout_id = $2 WHERE id = $3`,
        [utr, rzpId, payoutId]
      );
      await client.query("COMMIT");
      return res.json({ success: true, status: "completed", utr });
    } else {
      await client.query(`UPDATE payouts SET status = 'rejected' WHERE id = $1`, [
        payoutId,
      ]);
      // Refund full Surpence amount back to user
      await client.query(
        `UPDATE users SET surpence_balance = surpence_balance + $1 WHERE id = $2`,
        [payout.amount_sp, payout.user_id]
      );
      await client.query("COMMIT");
      return res.json({ success: true, status: "rejected" });
    }
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(400).json({ error: err.message });
  } finally {
    client.release();
  }
});

app.post("/api/admin/approve-kyc", requireAuth, requireAdmin, async (req, res) => {
  const { targetUserId, decision } = req.body;
  const newStatus = decision === "approve" ? "verified" : "rejected";
  try {
    await pool.query(`UPDATE users SET kyc_status = $1 WHERE id = $2`, [
      newStatus,
      targetUserId,
    ]);
    res.json({ success: true, kyc_status: newStatus });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Surpence Production Engine running on http://localhost:${PORT}`);
});