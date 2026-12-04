import sqlite3
import os

# If Railway (or any host) has mounted a persistent volume at /data,
# always use it — this takes priority over the DATABASE_PATH env var.
# Without this, DATABASE_PATH=./stockpulse.db in .env overrides the
# smart detection and all data is lost on every container restart.
if os.path.isdir("/data"):
    DATABASE_PATH = "/data/stockpulse.db"
else:
    DATABASE_PATH = os.getenv("DATABASE_PATH", "./stockpulse.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS stocks (
  id INTEGER PRIMARY KEY,
  ticker TEXT UNIQUE NOT NULL,
  name TEXT,
  market TEXT,
  exchange TEXT,
  currency TEXT,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS portfolio (
  id INTEGER PRIMARY KEY,
  ticker TEXT NOT NULL,
  shares REAL NOT NULL,
  buy_price REAL NOT NULL,
  buy_date DATE,
  notes TEXT,
  FOREIGN KEY (ticker) REFERENCES stocks(ticker)
);

CREATE TABLE IF NOT EXISTS watchlist (
  id INTEGER PRIMARY KEY,
  ticker TEXT NOT NULL,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  notes TEXT,
  FOREIGN KEY (ticker) REFERENCES stocks(ticker)
);

CREATE TABLE IF NOT EXISTS trust_scores (
  ticker TEXT PRIMARY KEY,
  total_score INTEGER,
  business_score INTEGER,
  smart_money_score INTEGER,
  momentum_score INTEGER,
  grade TEXT,
  auto_disqualified BOOLEAN DEFAULT FALSE,
  disqualify_reason TEXT,
  calculated_at TIMESTAMP,
  FOREIGN KEY (ticker) REFERENCES stocks(ticker)
);

CREATE TABLE IF NOT EXISTS signals (
  id INTEGER PRIMARY KEY,
  ticker TEXT NOT NULL,
  pattern TEXT NOT NULL,
  confidence REAL,
  plain_english TEXT,
  recommendation TEXT,
  stop_loss_pct REAL,
  time_horizon_days INTEGER,
  fired_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP,
  outcome TEXT,
  FOREIGN KEY (ticker) REFERENCES stocks(ticker)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY,
  ticker TEXT,
  alert_type TEXT,
  message TEXT,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS price_cache (
  ticker TEXT PRIMARY KEY,
  price REAL,
  change_pct REAL,
  volume REAL,
  updated_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS market_cache (
  key TEXT PRIMARY KEY,
  value REAL,
  updated_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS picks_universe (
  id INTEGER PRIMARY KEY,
  ticker TEXT UNIQUE NOT NULL,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS price_alerts (
  id INTEGER PRIMARY KEY,
  ticker TEXT NOT NULL,
  alert_name TEXT,
  alert_type TEXT NOT NULL,
  threshold REAL,
  entry_low REAL,
  entry_high REAL,
  is_active BOOLEAN DEFAULT TRUE,
  triggered_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS smart_picks_cache (
  id INTEGER PRIMARY KEY,
  all_picks_json TEXT NOT NULL DEFAULT '[]',
  sector_json TEXT NOT NULL DEFAULT '{}',
  scan_status TEXT NOT NULL DEFAULT 'idle',
  scan_started_at TIMESTAMP,
  scan_completed_at TIMESTAMP,
  tickers_scanned INTEGER DEFAULT 0,
  tickers_ok INTEGER DEFAULT 0,
  progress_current INTEGER DEFAULT 0,
  progress_total INTEGER DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS analyst_cache (
  ticker TEXT PRIMARY KEY,
  buy_count INTEGER DEFAULT 0,
  hold_count INTEGER DEFAULT 0,
  sell_count INTEGER DEFAULT 0,
  recommendation TEXT DEFAULT 'hold',
  target_price REAL,
  target_high REAL,
  target_low REAL,
  fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_config (
  key   TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS classification_state (
  ticker       TEXT    NOT NULL,
  user_id      TEXT    NOT NULL DEFAULT 'OWNER',
  stable_group TEXT    NOT NULL DEFAULT 'watch',
  pending_group TEXT,
  pending_since TIMESTAMP,
  stable_since  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ticker, user_id)
);

CREATE TABLE IF NOT EXISTS classification_audit (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  ticker                TEXT    NOT NULL,
  user_id               TEXT    NOT NULL DEFAULT 'OWNER',
  old_group             TEXT,
  new_group             TEXT    NOT NULL,
  changed_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  trigger_signal        TEXT,
  hysteresis_days_required REAL,
  hysteresis_days_elapsed  REAL
);

-- Pulse / Sector Rotation: one row per theme per date per session, the log the
-- rotation-regime detector reads.  Additive; feeds only the Pulse tab.
CREATE TABLE IF NOT EXISTS theme_daily_history (
  theme         TEXT    NOT NULL,
  date          TEXT    NOT NULL,          -- 'YYYY-MM-DD'
  session_type  TEXT    NOT NULL,          -- 'pre' | 'regular' | 'post' | 'close'
  avg_pct       REAL,                      -- average member % move that session
  breadth       REAL,                      -- fraction 0..1 of members green
  member_count  INTEGER,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (theme, date, session_type)
);
CREATE INDEX IF NOT EXISTS idx_theme_hist_date ON theme_daily_history(date);
"""


def get_connection():
    conn = sqlite3.connect(DATABASE_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    conn.executescript(SCHEMA)
    # Safe migrations for existing databases — ALTER TABLE IF NOT EXISTS is not
    # supported in older SQLite, so we catch the "duplicate column" error instead.
    for col, typedef in [
        ("progress_current", "INTEGER DEFAULT 0"),
        ("progress_total",   "INTEGER DEFAULT 0"),
        ("disq_json",        "TEXT DEFAULT '[]'"),
        # Set when a scan's results were rejected as degraded (throttled) and the
        # previous picks were kept; cleared by the next successful save.
        ("last_scan_note",   "TEXT DEFAULT NULL"),
    ]:
        try:
            conn.execute(
                f"ALTER TABLE smart_picks_cache ADD COLUMN {col} {typedef}"
            )
        except Exception:
            pass  # column already exists

    # Multi-user migration: add user_id to user-specific tables.
    # ALTER TABLE fails silently if the column already exists.
    _user_id_migrations = [
        ("portfolio",    "TEXT DEFAULT 'OWNER'"),
        ("watchlist",    "TEXT DEFAULT 'OWNER'"),
        ("price_alerts", "TEXT DEFAULT 'OWNER'"),
        ("alerts",       "TEXT DEFAULT 'OWNER'"),
    ]
    for table, typedef in _user_id_migrations:
        try:
            conn.execute(f"ALTER TABLE {table} ADD COLUMN user_id {typedef}")
        except Exception:
            pass  # column already exists

    conn.commit()
    conn.close()
