"""StockPulse FastAPI backend."""
import os
import sys
import time as _time
import json as _json
import threading
from pathlib import Path

# Ensure backend directory is in path
sys.path.insert(0, str(Path(__file__).parent))

from dotenv import load_dotenv
load_dotenv(Path(__file__).parent.parent / ".env")

from fastapi import FastAPI, HTTPException, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

from database.models import init_db
from database import db
from auth import get_current_user, require_owner
from data.fetcher import get_stock_price, get_market_data, get_fundamentals, get_analyst_data, get_stock_history, get_news, get_insider_data
from data.india import get_india_signals, is_indian_stock
from intelligence.trust_score import get_trust_score_with_fallback
from intelligence.patterns import detect_all_patterns
from intelligence.claude_ai import get_verdict, generate_strategy_playbook
from intelligence.signals import evaluate_and_fire_signals
from intelligence.verification import verify_pick, get_verification_log
from intelligence.dip_filter import run_dip_scan
from intelligence.multi_lens_filter import compute_conviction_score
from portfolio.tracker import get_portfolio_with_pnl, get_watchlist_with_signals

app = FastAPI(title="StockPulse API", version="1.0.0")

ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "").split(",")
ALLOWED_ORIGINS += ["http://localhost:3000", "http://localhost:3002", "http://127.0.0.1:3000"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def timing_middleware(request: Request, call_next):
    t0 = _time.monotonic()
    response = await call_next(request)
    elapsed = _time.monotonic() - t0
    ms = int(elapsed * 1000)
    response.headers["X-Response-Time"] = f"{ms}ms"
    # Log slow requests (>1s) so Railway logs show the bottlenecks
    if elapsed > 1.0:
        print(f"[SLOW] {request.method} {request.url.path} → {ms}ms", flush=True)
    return response


# ── Assembled portfolio/watchlist SNAPSHOTS ──────────────────────────────────
# get_portfolio_with_pnl is ~13s COLD for a large portfolio (51 positions × several
# trust sub-fetches each). Instead of making every load pay that, a background loop
# computes the whole assembled result per user and caches it here; the endpoints
# serve the snapshot instantly. Mutations invalidate the user's snapshot.
_SNAPSHOT_TTL = 780        # 13 min — warm loop refreshes every 10, so always fresh
_pf_snapshot: dict = {}    # user_id -> (monotonic_ts, data)
_wl_snapshot: dict = {}


def _snapshot_get(store: dict, user_id: str):
    row = store.get(user_id)
    if row and (_time.monotonic() - row[0] < _SNAPSHOT_TTL):
        return row[1]
    return None


def _snapshot_put(store: dict, user_id: str, data) -> None:
    store[user_id] = (_time.monotonic(), data)


def _snapshot_invalidate(user_id: str) -> None:
    _pf_snapshot.pop(user_id, None)
    _wl_snapshot.pop(user_id, None)


def _portfolio_for(user_id: str):
    """Assembled portfolio P&L — snapshot if fresh, else compute + cache."""
    cached = _snapshot_get(_pf_snapshot, user_id)
    if cached is not None:
        return cached
    data = get_portfolio_with_pnl(user_id=user_id)
    _snapshot_put(_pf_snapshot, user_id, data)
    return data


def _watchlist_for(user_id: str):
    cached = _snapshot_get(_wl_snapshot, user_id)
    if cached is not None:
        return cached
    data = get_watchlist_with_signals(user_id=user_id)
    _snapshot_put(_wl_snapshot, user_id, data)
    return data


def _prewarm_portfolio_cache():
    """Keep assembled portfolio + watchlist SNAPSHOTS hot so every load is instant.

    The external pinger keeps the server awake but the 15-min price cache still
    expires between visits, so a cold load pays ~85 per-ticker fetches (~13s for the
    portfolio alone). This computes the full assembled result per user ~5s after
    startup, then every ~10 min, and caches it — the endpoints serve the snapshot
    directly. User loads no longer trigger the heavy fetch at all.
    """
    import time as _t
    _t.sleep(5)
    first = True
    while True:
        try:
            uids = {p.get("user_id") for p in db.get_portfolio()} \
                | {w.get("user_id") for w in db.get_watchlist()}
            uids = {u for u in uids if u}
            for uid in uids:
                try:
                    _snapshot_put(_pf_snapshot, uid, get_portfolio_with_pnl(user_id=uid))
                    _snapshot_put(_wl_snapshot, uid, get_watchlist_with_signals(user_id=uid))
                except Exception as exc:
                    print(f"[prewarm] {uid} snapshot failed: {exc}", flush=True)
            print(f"[prewarm] snapshots refreshed for {len(uids)} user(s)"
                  f"{' (startup)' if first else ''}", flush=True)
            first = False
        except Exception as exc:
            print(f"[prewarm] cycle failed: {exc}", flush=True)
        _t.sleep(600)   # refresh every 10 min (< 15-min price TTL)


@app.on_event("startup")
def startup():
    init_db()
    # Repair any stock row saved with a wrong market/currency for its exchange
    # suffix (e.g. Copenhagen .CO rows stored as US/USD → 6.6x SEK values).
    try:
        _fixed = db.normalize_stock_markets()
        if _fixed:
            print(f"[startup] normalized market/currency on {_fixed} stock rows", flush=True)
    except Exception as e:
        print(f"[startup] market normalization skipped: {e}", flush=True)
    # 1) Load all persisted scans FIRST so every tab shows instantly after a restart
    #    (dip, elite, RPO, frameworks). They refresh in the background on their TTLs.
    _load_dip_elite_snapshots()
    _load_rpo_snapshot()
    _load_frameworks_snapshot()
    # 2) Warm the light, request-critical caches (market + portfolio/watchlist snapshot).
    threading.Thread(target=lambda: get_market_data(), daemon=True).start()
    threading.Thread(target=_prewarm_portfolio_cache, daemon=True).start()
    # 3) Refresh the light scans in the background (fast — they read the picks cache).
    threading.Thread(target=_refresh_dip_scan, daemon=True).start()
    threading.Thread(target=_refresh_elite_scan, daemon=True).start()
    if not _frameworks_scan:
        threading.Thread(target=_refresh_frameworks_scan, daemon=True).start()
    # Rebuild the RPO screen from the current picks if the persisted snapshot scanned a
    # much smaller universe (i.e. was saved during a degraded run). EDGAR-based, so it's
    # unaffected by any Yahoo/Finnhub throttling.
    try:
        _pc = db.get_picks_cache()
        _np = len(_json.loads(_pc["all_picks_json"])) if _pc and _pc.get("all_picks_json") else 0
        if _np >= 100 and (_rpo_scan_result.get("universe") or 0) < 0.6 * _np:
            print(f"[RPO] persisted universe {_rpo_scan_result.get('universe')} << picks {_np} — rebuilding", flush=True)
            threading.Thread(target=_refresh_rpo_scan, daemon=True).start()
    except Exception:
        pass
    # 4) LAST — the heavy 468-ticker picks scan, and only if stale. It's delayed 2m
    #    inside _maybe_auto_scan so the warms above finish before it loads the backend.
    _maybe_auto_scan()
    # 5) Re-check hourly so picks stay fresh while the server stays up between deploys.
    threading.Thread(target=_daily_picks_scheduler, daemon=True).start()


# ── HEALTH ───────────────────────────────────────────────────────────────────

@app.get("/api/health")
def health():
    """Health + which build is actually serving.

    Railway injects RAILWAY_GIT_COMMIT_SHA at deploy time. Without it there is
    no way to tell from outside whether a push has landed — every AI or
    provider-chain change is invisible over HTTP, so "is it deployed?" was
    unanswerable without dashboard access.
    """
    sha = (os.getenv("RAILWAY_GIT_COMMIT_SHA")
           or os.getenv("SOURCE_COMMIT")
           or os.getenv("GIT_COMMIT_SHA") or "")
    return {
        "status": "ok",
        "timestamp": datetime.utcnow().isoformat(),
        "commit": sha[:7] or "unknown",
        "ai_chain": _ai_chain(),
    }


def _ai_chain() -> list:
    """The live provider order, read from the modules that own it — never
    a hardcoded copy. A health check that misreports the chain is worse than
    no health check: it is a wrong answer that looks authoritative."""
    try:
        from intelligence.claude_ai import _GROQ_MODELS, _GEMINI_MODELS
        return ([m for m, _ in _GROQ_MODELS]
                + list(_GEMINI_MODELS)
                + ["claude-sonnet-4-6"])
    except Exception:
        return []


def _frameworks_probe() -> dict:
    """One-shot: does statement + assetProfile data reach this host?"""
    try:
        from data.fetcher import get_financial_statements, get_asset_profile
        s = get_financial_statements("NVDA")
        ap = get_asset_profile("O")   # REIT — should return 'Real Estate'
        return {"source": s.get("source"), "periods": len(s.get("periods") or []),
                "has_total_assets": bool([v for v in (s.get("total_assets") or []) if v]),
                "reit_sector": ap.get("sector"), "reit_industry": ap.get("industry")}
    except Exception as e:
        return {"error": str(e)[:120]}


@app.get("/api/dip-status")
def dip_status(_u: str = Depends(get_current_user)):
    """No-auth diagnostic endpoint — shows dip scan state for debugging prod."""
    if _time.monotonic() - _shock_scan_ts > _SHOCK_SCAN_TTL:
        threading.Thread(target=_refresh_shock_scan, daemon=True).start()
    if _time.monotonic() - _rotation_scan_ts > _ROTATION_SCAN_TTL:
        threading.Thread(target=_refresh_rotation_scan, daemon=True).start()
    cache = db.get_picks_cache()
    picks_count = 0
    dip_picks_count = 0
    picks_updated = None
    top_week_changes = []
    if cache and cache.get("all_picks_json"):
        try:
            all_picks = _json.loads(cache["all_picks_json"])
            picks_count = len(all_picks)
            dip_picks_count = sum(1 for p in all_picks if p.get("is_dip"))
            picks_updated = cache.get("updated_at")
            # Show top stocks by week_change (most negative = most likely dip candidates)
            sorted_by_week = sorted(all_picks, key=lambda p: float(p.get("week_change") or 0))
            top_week_changes = [
                {
                    "ticker": p["ticker"],
                    "week_change": float(p.get("week_change") or 0),
                    "change_pct": float(p.get("change_pct") or 0),
                    "trust": int((p.get("trust") or {}).get("total_score") or 0),
                    "is_dip": bool(p.get("is_dip")),
                }
                for p in sorted_by_week[:15]
            ]
        except Exception:
            pass

    candidates = list(_dip_scan_result)
    age_s = round(_time.monotonic() - _dip_scan_ts, 1) if _dip_scan_ts else None
    if _time.monotonic() - _rpo_scan_ts > _RPO_SCAN_TTL:
        threading.Thread(target=_refresh_rpo_scan, daemon=True).start()
    _rpo = _rpo_scan_result
    return {
        "build": "restart-resilience-v2",
        "rpo_screen": {
            "ranked": len(_rpo.get("ranked") or []),
            "unavailable": len(_rpo.get("unavailable") or []),
            "na_count": _rpo.get("na_count"),
            "universe": _rpo.get("universe"),
            "diag": _rpo_diag,
            "top5": [{"t": r["ticker"], "ratio": r.get("ratio"), "variant": r.get("variant"),
                      "rpo_bn": round((r.get("rpo") or 0) / 1e9, 1), "ccy": r.get("rpo_ccy"),
                      "as_of": r.get("rpo_as_of"), "stale": r.get("stale")}
                     for r in (_rpo.get("ranked") or [])[:5]],
        },
        "cf_worker_configured": bool(os.getenv("CF_WORKER_URL", "").strip()),
        "elite_count": sum(len(s.get("stocks", [])) for s in _elite_scan_result),
        "elite_sectors": len(_elite_scan_result),
        "frameworks_diag": _frameworks_probe(),
        "frameworks_scan": {"counts": _frameworks_scan.get("counts"),
                            "as_of": _frameworks_scan.get("as_of"),
                            "ready": bool(_frameworks_scan)},
        "dip_candidates_in_cache": len(candidates),
        "scan_age_seconds": age_s,
        "picks_in_db": picks_count,
        "dip_picks_in_db": dip_picks_count,
        "picks_updated_at": picks_updated,
        "candidates": [{"ticker": c["ticker"], "dip_tier": c.get("dip_tier"),
                        "quality_score": c.get("quality_score"),
                        "dip_rec": c.get("dip_rec"), "unwind": bool(c.get("unwind")),
                        "safety_capped": bool(c.get("safety_capped"))} for c in candidates],
        # Tier 4b — authless verification window for the Unwind system
        "unwind_themes": [
            {"theme": u.get("theme_key"), "name": u.get("name"),
             "affected": u.get("affected_tickers"),
             "theme_5d_avg": u.get("theme_5d_avg"),
             "stabilization_met": (u.get("stabilization") or {}).get("met_count")}
            for u in list(_dip_unwind)
        ],
        "sector_shocks": [
            {"theme": s.get("theme_key"), "name": s.get("name"), "kind": s.get("kind"),
             "affected": s.get("affected_tickers"), "today_avg": s.get("today_avg"),
             "week_avg": s.get("week_avg")}
            for s in list(_dip_shocks)
        ],
        # Pulse — authless verification window for the Sector Rotation tab.
        "rotation": {
            "state": _rotation_result.get("state"),
            "session_label": _rotation_result.get("session_label"),
            "sessions_stored": _rotation_result.get("sessions_stored"),
            "premarket_coverage": _rotation_result.get("premarket_coverage"),
            "data_fallback": _rotation_result.get("data_fallback"),
            "heatmap_themes": len(_rotation_result.get("heatmap") or []),
            "watch_main": len(_rotation_result.get("watch_main") or []),
            "watch_earnings": len(_rotation_result.get("watch_earnings") or []),
            "out": (_rotation_result.get("detection") or {}).get("out", {}).get("label"),
            "in": (_rotation_result.get("detection") or {}).get("in", {}).get("label"),
            "out_themes": [{"n": t["name"], "today": t.get("today_pct")}
                           for t in ((_rotation_result.get("detection") or {}).get("out", {}) or {}).get("themes", [])],
            "in_themes": [{"n": t["name"], "today": t.get("today_pct")}
                          for t in ((_rotation_result.get("detection") or {}).get("in", {}) or {}).get("themes", [])],
            "today_gap": (_rotation_result.get("detection") or {}).get("today_gap"),
            "divergence_cum": (_rotation_result.get("detection") or {}).get("divergence_cum"),
            "watch_sample": [{"t": w["ticker"], "theme": w.get("theme"), "today": w.get("change_pct")}
                             for w in (_rotation_result.get("watch_main") or [])[:5]],
            "stock_pairs": [{"out": p["out_ticker"], "out_today": p["out_today"],
                             "in": p["in_ticker"], "in_today": p["in_today"],
                             "opp": p["opposite_days"]}
                            for p in (_rotation_result.get("stock_pairs") or [])],
            "day_count": (_rotation_result.get("detection") or {}).get("day_count"),
            "reason": (_rotation_result.get("detection") or {}).get("reason"),
            "top3": [{"n": t["name"], "avg": t["avg_pct"], "br": t["breadth"]}
                     for t in (_rotation_result.get("heatmap") or [])[:3]],
            "bottom3": [{"n": t["name"], "avg": t["avg_pct"], "br": t["breadth"]}
                        for t in (_rotation_result.get("heatmap") or [])[-3:]],
        },
        "top_15_by_week_change": top_week_changes,
    }



@app.get("/api/auth/me")
def auth_me(user_id: str = Depends(get_current_user)):
    """Called once on login. Triggers owner-data migration. Returns user UID.

    is_owner tells the frontend whether to offer the admin panel. It is a UI
    hint only — every admin route re-checks with require_owner, so a client
    that forges this flag still gets a 403.
    """
    db.migrate_owner_data(user_id)
    owner_uid = os.getenv("OWNER_UID", "").strip()
    return {"uid": user_id, "status": "ok",
            "is_owner": bool(owner_uid) and user_id == owner_uid}


@app.get("/api/admin/db-status")
def db_status(_owner: str = Depends(require_owner)):
    """Owner-only diagnostic — row counts per user_id (no personal data)."""
    import os
    from database.models import get_connection as _gc
    conn = _gc()
    config = {r["key"]: r["value"] for r in conn.execute("SELECT key,value FROM app_config").fetchall()}
    summary = {}
    for table in ("portfolio", "watchlist"):
        rows = conn.execute(f"SELECT user_id, COUNT(*) as cnt FROM {table} GROUP BY user_id").fetchall()
        summary[table] = [{"user_id": r["user_id"][:8] + "...", "count": r["cnt"]} for r in rows]
    conn.close()
    return {
        "owner_uid_env_set": bool(os.getenv("OWNER_UID","").strip()),
        "owner_migrated_flag": config.get("owner_migrated"),
        "rows_by_user": summary,
    }


@app.get("/api/admin/users")
def admin_users(_owner: str = Depends(require_owner)):
    """Owner-only: every registered account, newest sign-in first.

    Answers "has anyone signed up / logged in" without opening the Firebase
    console. last_sign_in is Firebase's own figure and only moves on a real
    sign-in; last_request is this process's view of actual API use and resets
    when the server restarts.
    """
    from auth import list_all_users
    try:
        users = list_all_users()
    except Exception as exc:
        # Almost always the service account lacking firebaseauth.users.list.
        # Say so, rather than letting it surface as an opaque 500.
        raise HTTPException(
            status_code=503,
            detail=f"Firebase would not list accounts ({type(exc).__name__}: {exc}). "
                   f"Grant the service account the Firebase Authentication Admin role.",
        )
    return {
        "count": len(users),
        "active_since_restart": sum(1 for u in users if u["last_request"]),
        "users": users,
    }






@app.get("/api/ping")
def ping():
    """Keep-alive endpoint — frontend pings every 10 min to prevent Railway sleep."""
    return {"ok": True}


@app.delete("/api/reset")
def reset_all_data(user_id: str = Depends(get_current_user)):
    """Clear the CALLER'S portfolio, watchlist and alerts.

    Never global. This endpoint was once unauthenticated and unscoped, which
    let anyone who knew the URL erase every user's data — hence both the login
    requirement and the user_id argument below.
    """
    db.clear_all_data(user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "cleared"}


@app.post("/api/cache/clear")
def clear_data_cache(user_id: str = Depends(get_current_user)):
    """Clear in-memory data cache — forces fresh data fetch for all stocks.
    Use this after deploying fixes to get updated trust scores immediately.
    """
    from data.cache import clear_cache
    clear_cache()
    return {"status": "cache cleared"}


# ── SEARCH ───────────────────────────────────────────────────────────────────

@app.get("/api/rates")
def exchange_rates(_u: str = Depends(get_current_user)):
    """Live exchange rates: SEK per 1 USD/EUR/INR. Cached 15 min."""
    from data.fetcher import get_exchange_rates
    return get_exchange_rates()


@app.get("/api/search")
def search_stocks(q: str = "", _u: str = Depends(get_current_user)):
    """Search tickers by name or symbol."""
    if len(q.strip()) < 2:
        return []
    from data.fetcher import search_ticker
    return search_ticker(q.strip())


# ── MARKET ───────────────────────────────────────────────────────────────────

@app.get("/api/market")
def market(_u: str = Depends(get_current_user)):
    """VIX + 4 market indices + market status."""
    return get_market_data()


# ── PORTFOLIO ────────────────────────────────────────────────────────────────

class AddPositionRequest(BaseModel):
    ticker: str
    shares: float = Field(..., gt=0)
    buy_price: float = Field(..., gt=0)
    buy_date: Optional[str] = None
    notes: Optional[str] = None


class UpdatePositionRequest(BaseModel):
    shares: Optional[float] = Field(None, gt=0)
    buy_price: Optional[float] = Field(None, gt=0)
    buy_date: Optional[str] = None
    notes: Optional[str] = None


@app.get("/api/portfolio")
def portfolio(user_id: str = Depends(get_current_user)):
    """All portfolio positions with live P&L. Served from the background snapshot
    (refreshed every ~10 min) so a load never waits on cold per-ticker fetches."""
    return _portfolio_for(user_id)


@app.post("/api/portfolio")
def add_portfolio(req: AddPositionRequest, user_id: str = Depends(get_current_user)):
    ticker = req.ticker.upper()
    if db.count_portfolio(user_id) >= 100:
        raise HTTPException(status_code=429, detail="Free tier limit reached (100 stocks)")
    price_data = get_stock_price(ticker)
    market = _detect_market(ticker)
    # For tickers without exchange suffix, use price currency to infer market.
    # e.g. user types "INFY" (NYSE ADR, USD) vs "INFY.NS" (NSE India, INR).
    from data.markets import EU_CURRENCIES, KNOWN_CURRENCIES, detect_currency
    _price_ccy = (price_data.get("currency") or "").upper()
    if "." not in ticker:
        if _price_ccy == "INR":
            market = "IN"
        elif _price_ccy in EU_CURRENCIES:
            market = "EU"
    # Live price currency is authoritative; the suffix is the fallback.
    # (A Copenhagen ticker trades in DKK, not the SEK its neighbour .ST uses.)
    currency = _price_ccy if _price_ccy in KNOWN_CURRENCIES else detect_currency(ticker)
    db.upsert_stock(ticker, name=price_data.get("name"), market=market, currency=currency)
    db.add_position(ticker, req.shares, req.buy_price, req.buy_date, req.notes, user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "added", "ticker": ticker}


@app.put("/api/portfolio/{pos_id}")
def update_portfolio(pos_id: int, req: UpdatePositionRequest, user_id: str = Depends(get_current_user)):
    db.update_position(pos_id, req.shares, req.buy_price, req.buy_date, req.notes, user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "updated"}


@app.delete("/api/portfolio/all")
def clear_all_portfolio(user_id: str = Depends(get_current_user)):
    """Remove all portfolio positions and watchlist entries. Must be before /{pos_id}."""
    db.clear_all_data(user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "cleared"}


@app.delete("/api/portfolio/{pos_id}")
def delete_portfolio(pos_id: int, user_id: str = Depends(get_current_user)):
    db.delete_position(pos_id, user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "deleted"}


@app.get("/api/portfolio/classification-audit")
def classification_audit(ticker: str = None, limit: int = 50,
                         user_id: str = Depends(get_current_user)):
    """Return hysteresis classification change history.

    Optional ?ticker=SBIN.NS to filter to one stock.
    Optional ?limit=N (default 50).
    """
    entries = db.get_classification_audit(ticker=ticker, user_id=user_id, limit=limit)
    return {"audit": entries, "count": len(entries)}


# ── WATCHLIST ────────────────────────────────────────────────────────────────

class WatchlistRequest(BaseModel):
    ticker: str
    notes: Optional[str] = None


@app.get("/api/watchlist")
def watchlist(user_id: str = Depends(get_current_user)):
    return _watchlist_for(user_id)


@app.post("/api/watchlist")
def add_watchlist(req: WatchlistRequest, user_id: str = Depends(get_current_user)):
    ticker = req.ticker.upper()
    if db.count_watchlist(user_id) >= 100:
        raise HTTPException(status_code=429, detail="Free tier limit reached (100 watchlist items)")
    if db.ticker_in_watchlist(ticker, user_id=user_id):
        raise HTTPException(status_code=409, detail=f"{ticker} is already on your watchlist")
    price_data = get_stock_price(ticker)
    market = _detect_market(ticker)
    from data.markets import EU_CURRENCIES, KNOWN_CURRENCIES, detect_currency
    _price_ccy = (price_data.get("currency") or "").upper()
    if "." not in ticker:
        if _price_ccy == "INR":
            market = "IN"
        elif _price_ccy in EU_CURRENCIES:
            market = "EU"
    # Live price currency is authoritative; the suffix is the fallback.
    # (A Copenhagen ticker trades in DKK, not the SEK its neighbour .ST uses.)
    currency = _price_ccy if _price_ccy in KNOWN_CURRENCIES else detect_currency(ticker)
    db.upsert_stock(ticker, name=price_data.get("name"), market=market, currency=currency)
    db.add_to_watchlist(ticker, req.notes, user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "added", "ticker": ticker}


@app.delete("/api/watchlist/{ticker}")
def remove_watchlist(ticker: str, user_id: str = Depends(get_current_user)):
    db.remove_from_watchlist(ticker.upper(), user_id=user_id)
    _snapshot_invalidate(user_id)
    return {"status": "removed"}


# ── STOCK ────────────────────────────────────────────────────────────────────

@app.get("/api/stock/{ticker}")
def stock_full(ticker: str, _u: str = Depends(get_current_user)):
    """Full stock data: price + trust + signals + verdict."""
    ticker = ticker.upper()
    price_data = get_stock_price(ticker)
    fundamentals = get_fundamentals(ticker)
    trust = get_trust_score_with_fallback(ticker, price_data)
    trust_score_val = trust["total_score"] or 0  # None → 0 for downstream callers
    patterns = detect_all_patterns(ticker, trust_score_val, price_data, fundamentals)
    analyst = get_analyst_data(ticker)
    hist = get_stock_history(ticker)
    verdict = get_verdict(ticker, trust_score_val, patterns, price_data, fundamentals,
                          hist=hist, analyst_data=analyst)

    india_signals = {}
    if is_indian_stock(ticker):
        india_signals = get_india_signals(ticker)

    return {
        "ticker": ticker,
        "price_data": price_data,
        "fundamentals": fundamentals,
        "trust": trust,
        "patterns": patterns,
        "verdict": verdict,
        "analyst": analyst,
        "india_signals": india_signals,
    }


@app.get("/api/stock/{ticker}/trust")
def stock_trust(ticker: str, _u: str = Depends(get_current_user)):
    ticker = ticker.upper()
    price_data = get_stock_price(ticker)
    return get_trust_score_with_fallback(ticker, price_data)


@app.get("/api/stock/{ticker}/signals")
def stock_signals(ticker: str, _u: str = Depends(get_current_user)):
    return db.get_signals(ticker.upper())


@app.get("/api/stock/{ticker}/detail")
def stock_detail_full(ticker: str, _u: str = Depends(get_current_user)):
    """Fast detail — price, history, fundamentals, analyst, trust, news. No AI call."""
    ticker = ticker.upper()
    price_data = get_stock_price(ticker)
    fundamentals = get_fundamentals(ticker)
    trust = get_trust_score_with_fallback(ticker, price_data)
    analyst = get_analyst_data(ticker)
    history = get_stock_history(ticker)
    news = get_news(ticker, days=7)

    india_signals = {}
    if is_indian_stock(ticker):
        india_signals = get_india_signals(ticker)

    return {
        "ticker": ticker,
        "price_data": price_data,
        "fundamentals": fundamentals,
        "trust": trust,
        "analyst": analyst,
        "history": history,
        "india_signals": india_signals,
        "news": [{"headline": n.get("headline",""), "url": n.get("url",""), "source": n.get("source",""), "datetime": n.get("datetime",0)} for n in (news or [])[:8]],
    }


@app.get("/api/stock/{ticker}/verdict")
def stock_verdict(ticker: str, user_id: str = Depends(get_current_user)):
    ticker = ticker.upper()
    price_data = get_stock_price(ticker)
    fundamentals = get_fundamentals(ticker)
    trust = get_trust_score_with_fallback(ticker, price_data)
    trust_score_val = trust["total_score"] or 0
    patterns = detect_all_patterns(ticker, trust_score_val, price_data, fundamentals)
    analyst = get_analyst_data(ticker)
    hist = get_stock_history(ticker)
    return get_verdict(ticker, trust_score_val, patterns, price_data, fundamentals,
                       hist=hist, analyst_data=analyst)


# ── ALERTS ───────────────────────────────────────────────────────────────────

@app.get("/api/alerts")
def alerts(user_id: str = Depends(get_current_user)):
    return db.get_alerts(user_id=user_id)


@app.put("/api/alerts/{alert_id}/read")
def mark_read(alert_id: int, user_id: str = Depends(get_current_user)):
    db.mark_alert_read(alert_id, user_id=user_id)
    return {"status": "read"}


@app.delete("/api/alerts/{alert_id}")
def delete_alert(alert_id: int, user_id: str = Depends(get_current_user)):
    db.delete_alert(alert_id, user_id=user_id)
    return {"status": "deleted"}


@app.delete("/api/alerts")
def delete_all_alerts(user_id: str = Depends(get_current_user)):
    db.delete_all_alerts(user_id=user_id)
    return {"status": "cleared"}


# ── SMART PICKS ───────────────────────────────────────────────────────────────

# ── GICS SECTOR UNIVERSE (~325 stocks: US S&P500/Nasdaq100 + Europe + India) ──
# GICS standard sector names used throughout. No "Other" — every stock maps to
# one of the 11 official GICS sectors.
_SECTOR_MAP: dict[str, str] = {
    # ── Information Technology ─────────────────────────────────────────────────
    # US — mega-cap platforms + semis + software + hardware
    "MSFT":"Information Technology","AAPL":"Information Technology",
    "NVDA":"Information Technology","AVGO":"Information Technology",
    "AMD":"Information Technology","QCOM":"Information Technology",
    "TXN":"Information Technology","AMAT":"Information Technology",
    "KLAC":"Information Technology","LRCX":"Information Technology",
    "MRVL":"Information Technology","ON":"Information Technology",
    "CRWD":"Information Technology","AXON":"Information Technology",
    "NET":"Information Technology","DDOG":"Information Technology",
    "ZS":"Information Technology","SNOW":"Information Technology",
    "PLTR":"Information Technology","PANW":"Information Technology",
    "FTNT":"Information Technology","HUBS":"Information Technology",
    "NOW":"Information Technology","ADBE":"Information Technology",
    "CRM":"Information Technology","INTU":"Information Technology",
    "WDAY":"Information Technology","ANSS":"Information Technology",
    "CDNS":"Information Technology","SNPS":"Information Technology",
    "ACN":"Information Technology","CTSH":"Information Technology",
    "IBM":"Information Technology","CSCO":"Information Technology",
    "ORCL":"Information Technology","INTC":"Information Technology",
    "MU":"Information Technology","STX":"Information Technology",
    "WDC":"Information Technology","GLW":"Information Technology",
    "TEL":"Information Technology","APH":"Information Technology",
    "MNDY":"Information Technology","PTC":"Information Technology",
    "EPAM":"Information Technology","HPQ":"Information Technology",
    "DELL":"Information Technology","JNPR":"Information Technology",
    "FFIV":"Information Technology","NTAP":"Information Technology",
    # Europe
    "ASML.AS":"Information Technology","SAP.DE":"Information Technology",
    "CAP.PA":"Information Technology",
    # India
    "TCS.NS":"Information Technology","INFY.NS":"Information Technology",
    "HCLTECH.NS":"Information Technology","WIPRO.NS":"Information Technology",
    "TECHM.NS":"Information Technology","LTIM.NS":"Information Technology",
    "COFORGE.NS":"Information Technology","PERSISTENT.NS":"Information Technology",
    "OFSS.NS":"Information Technology","MPHASIS.NS":"Information Technology",

    # ── Health Care ─────────────────────────────────────────────────────────────
    # US — large pharma + managed care + devices + life science tools
    "LLY":"Health Care","ABBV":"Health Care","JNJ":"Health Care",
    "MRK":"Health Care","UNH":"Health Care","ISRG":"Health Care",
    "DXCM":"Health Care","ABT":"Health Care","TMO":"Health Care",
    "DHR":"Health Care","REGN":"Health Care","VRTX":"Health Care",
    "AMGN":"Health Care","GILD":"Health Care","BMY":"Health Care",
    "CI":"Health Care","CVS":"Health Care","HUM":"Health Care",
    "MDT":"Health Care","SYK":"Health Care","EW":"Health Care",
    "ZBH":"Health Care","BDX":"Health Care","IQV":"Health Care",
    "IDXX":"Health Care","RMD":"Health Care","BSX":"Health Care",
    "GEHC":"Health Care","HCA":"Health Care","LH":"Health Care",
    "HOLX":"Health Care","PODD":"Health Care","ALGN":"Health Care",
    "BAX":"Health Care","RVTY":"Health Care","MRNA":"Health Care",
    "BIIB":"Health Care","ILMN":"Health Care","A":"Health Care",
    # Europe
    "AZN.L":"Health Care","GSK.L":"Health Care","BAYN.DE":"Health Care",
    "NOVN.SW":"Health Care",
    # India
    "SUNPHARMA.NS":"Health Care","DRREDDY.NS":"Health Care",
    "CIPLA.NS":"Health Care","DIVISLAB.NS":"Health Care",
    "APOLLOHOSP.NS":"Health Care","MANKIND.NS":"Health Care",

    # ── Financials ──────────────────────────────────────────────────────────────
    # US — banks + payments + insurance + exchanges + asset managers
    "JPM":"Financials","V":"Financials","MA":"Financials",
    "BAC":"Financials","GS":"Financials","MS":"Financials",
    "BLK":"Financials","SPGI":"Financials","ICE":"Financials",
    "CME":"Financials","AXP":"Financials","COF":"Financials",
    "WFC":"Financials","C":"Financials","USB":"Financials",
    "PNC":"Financials","TFC":"Financials","SCHW":"Financials",
    "CB":"Financials","AON":"Financials","MMC":"Financials",
    "PGR":"Financials","TRV":"Financials","ALL":"Financials",
    "MET":"Financials","PRU":"Financials","MCO":"Financials",
    "MSCI":"Financials","FDS":"Financials","TROW":"Financials",
    "RJF":"Financials","WTW":"Financials","AFL":"Financials",
    "AIG":"Financials","DFS":"Financials","SYF":"Financials",
    # Europe
    "HSBA.L":"Financials","BNP.PA":"Financials","SAN.MC":"Financials",
    "ING.AS":"Financials","DBK.DE":"Financials","ISP.MI":"Financials",
    # India
    "HDFCBANK.NS":"Financials","ICICIBANK.NS":"Financials",
    "KOTAKBANK.NS":"Financials","AXISBANK.NS":"Financials",
    "SBIN.NS":"Financials","BAJFINANCE.NS":"Financials",
    "BAJAJFINSV.NS":"Financials","SHRIRAMFIN.NS":"Financials",
    "HDFCLIFE.NS":"Financials","SBILIFE.NS":"Financials",
    "INDUSINDBK.NS":"Financials","ICICIGI.NS":"Financials",

    # ── Consumer Discretionary ───────────────────────────────────────────────────
    # US — e-commerce + restaurants + retail + autos + homebuilders + travel
    "AMZN":"Consumer Discretionary","TSLA":"Consumer Discretionary",
    "NKE":"Consumer Discretionary","LULU":"Consumer Discretionary",
    "SBUX":"Consumer Discretionary","MCD":"Consumer Discretionary",
    "BKNG":"Consumer Discretionary","TJX":"Consumer Discretionary",
    "ROST":"Consumer Discretionary","DRI":"Consumer Discretionary",
    "CMG":"Consumer Discretionary","ORLY":"Consumer Discretionary",
    "AZO":"Consumer Discretionary","HD":"Consumer Discretionary",
    "LOW":"Consumer Discretionary","DHI":"Consumer Discretionary",
    "LEN":"Consumer Discretionary","PHM":"Consumer Discretionary",
    "NVR":"Consumer Discretionary","MAR":"Consumer Discretionary",
    "HLT":"Consumer Discretionary","ABNB":"Consumer Discretionary",
    "EXPE":"Consumer Discretionary","DECK":"Consumer Discretionary",
    "TPR":"Consumer Discretionary","RL":"Consumer Discretionary",
    "F":"Consumer Discretionary","GM":"Consumer Discretionary",
    "APTV":"Consumer Discretionary","BWA":"Consumer Discretionary",
    # Europe
    "MC.PA":"Consumer Discretionary","BMW.DE":"Consumer Discretionary",
    "MBG.DE":"Consumer Discretionary",
    # India
    "MARUTI.NS":"Consumer Discretionary","TATAMOTORS.NS":"Consumer Discretionary",
    "TITAN.NS":"Consumer Discretionary","TRENT.NS":"Consumer Discretionary",
    "EICHERMOT.NS":"Consumer Discretionary","HEROMOTOCO.NS":"Consumer Discretionary",
    "BAJAJ-AUTO.NS":"Consumer Discretionary",

    # ── Consumer Staples ─────────────────────────────────────────────────────────
    # US — personal care + food + beverage + tobacco + household
    "PG":"Consumer Staples","KO":"Consumer Staples","PEP":"Consumer Staples",
    "COST":"Consumer Staples","WMT":"Consumer Staples","MDLZ":"Consumer Staples",
    "CL":"Consumer Staples","EL":"Consumer Staples","CHD":"Consumer Staples",
    "GIS":"Consumer Staples","HSY":"Consumer Staples","KMB":"Consumer Staples",
    "CLX":"Consumer Staples","PM":"Consumer Staples","MO":"Consumer Staples",
    "SYY":"Consumer Staples","KR":"Consumer Staples","TSN":"Consumer Staples",
    "HRL":"Consumer Staples","K":"Consumer Staples","SJM":"Consumer Staples",
    "CAG":"Consumer Staples","CPB":"Consumer Staples","MKC":"Consumer Staples",
    # Europe
    "ULVR.L":"Consumer Staples","DANO.PA":"Consumer Staples",
    # India
    "HINDUNILVR.NS":"Consumer Staples","ITC.NS":"Consumer Staples",
    "NESTLEIND.NS":"Consumer Staples","BRITANNIA.NS":"Consumer Staples",
    "DABUR.NS":"Consumer Staples","MARICO.NS":"Consumer Staples",
    "TATACONSUM.NS":"Consumer Staples","COLPAL.NS":"Consumer Staples",
    "GODREJCP.NS":"Consumer Staples",

    # ── Industrials ─────────────────────────────────────────────────────────────
    # US — aerospace + defence + machinery + rail + waste + logistics
    "CAT":"Industrials","DE":"Industrials","HON":"Industrials",
    "RTX":"Industrials","LMT":"Industrials","GE":"Industrials",
    "UPS":"Industrials","FDX":"Industrials","ETN":"Industrials",
    "PH":"Industrials","ROK":"Industrials","FAST":"Industrials",
    "MMM":"Industrials","EMR":"Industrials","ITW":"Industrials",
    "DOV":"Industrials","GWW":"Industrials","CTAS":"Industrials",
    "WM":"Industrials","RSG":"Industrials","NSC":"Industrials",
    "UNP":"Industrials","CSX":"Industrials","DAL":"Industrials",
    "UAL":"Industrials","LUV":"Industrials","GNRC":"Industrials",
    "CARR":"Industrials","TT":"Industrials","ROP":"Industrials",
    "OTIS":"Industrials","JCI":"Industrials","IR":"Industrials",
    "HUBB":"Industrials","NOC":"Industrials","GD":"Industrials",
    "BA":"Industrials","HII":"Industrials","LDOS":"Industrials",
    "SAIC":"Industrials","CACI":"Industrials","EXPD":"Industrials",
    # Europe
    "SIE.DE":"Industrials","AIR.PA":"Industrials","RR.L":"Industrials",
    # India
    "LT.NS":"Industrials","POWERGRID.NS":"Industrials","NTPC.NS":"Industrials",
    "ADANIPORTS.NS":"Industrials","BEL.NS":"Industrials","HAL.NS":"Industrials",
    "COALINDIA.NS":"Industrials","ADANIENT.NS":"Industrials",

    # ── Energy ──────────────────────────────────────────────────────────────────
    # US — integrated + exploration + refining + midstream + services
    "XOM":"Energy","CVX":"Energy","COP":"Energy","EOG":"Energy",
    "SLB":"Energy","PSX":"Energy","MPC":"Energy","VLO":"Energy",
    "OKE":"Energy","WMB":"Energy","KMI":"Energy","DVN":"Energy",
    "HAL":"Energy","BKR":"Energy","HES":"Energy","APA":"Energy",
    "MRO":"Energy","FANG":"Energy","OXY":"Energy",
    # Europe
    "SHEL.L":"Energy","BP.L":"Energy","TTE.PA":"Energy","ENI.MI":"Energy",
    # India
    "RELIANCE.NS":"Energy","ONGC.NS":"Energy","BPCL.NS":"Energy",

    # ── Materials ────────────────────────────────────────────────────────────────
    # US — chemicals + metals + mining + construction materials
    "LIN":"Materials","APD":"Materials","SHW":"Materials","ECL":"Materials",
    "NEM":"Materials","FCX":"Materials","NUE":"Materials","ALB":"Materials",
    "DOW":"Materials","PPG":"Materials","CF":"Materials","MOS":"Materials",
    "VMC":"Materials","MLM":"Materials","STLD":"Materials","RS":"Materials",
    "IP":"Materials","PKG":"Materials","CE":"Materials","DD":"Materials",
    # Europe
    "RIO.L":"Materials","GLEN.L":"Materials","AAL.L":"Materials",
    "BASF.DE":"Materials",
    # India
    "TATASTEEL.NS":"Materials","JSWSTEEL.NS":"Materials",
    "HINDALCO.NS":"Materials","ULTRACEMCO.NS":"Materials",
    "GRASIM.NS":"Materials","ASIANPAINT.NS":"Materials",

    # ── Real Estate ─────────────────────────────────────────────────────────────
    # US — cell towers + industrial + data centres + retail + residential
    "AMT":"Real Estate","PLD":"Real Estate","EQIX":"Real Estate",
    "CCI":"Real Estate","SPG":"Real Estate","O":"Real Estate",
    "PSA":"Real Estate","EXR":"Real Estate","WELL":"Real Estate",
    "ARE":"Real Estate","BXP":"Real Estate","VICI":"Real Estate",
    "IRM":"Real Estate","EGP":"Real Estate","KIM":"Real Estate",

    # ── Utilities ────────────────────────────────────────────────────────────────
    # US — electric + gas + water
    "NEE":"Utilities","DUK":"Utilities","SO":"Utilities","D":"Utilities",
    "AEP":"Utilities","EXC":"Utilities","SRE":"Utilities","XEL":"Utilities",
    "WEC":"Utilities","AWK":"Utilities","PEG":"Utilities","ETR":"Utilities",
    "ES":"Utilities","CMS":"Utilities","LNT":"Utilities","EVRG":"Utilities",
    # Europe
    "ENEL.MI":"Utilities","RWE.DE":"Utilities",

    # ── Communication Services ────────────────────────────────────────────────────
    # US — internet platforms + streaming + telecom + media
    "GOOGL":"Communication Services","META":"Communication Services",
    "NFLX":"Communication Services","SPOT":"Communication Services",
    "DIS":"Communication Services","TMUS":"Communication Services",
    "TTD":"Communication Services","PINS":"Communication Services",
    "ROKU":"Communication Services","SNAP":"Communication Services",
    "T":"Communication Services","VZ":"Communication Services",
    "CHTR":"Communication Services","WBD":"Communication Services",
    "FOXA":"Communication Services","FOX":"Communication Services",
    "OMC":"Communication Services","IPG":"Communication Services",
    "LYV":"Communication Services","EA":"Communication Services",
    "ATVI":"Communication Services","MTCH":"Communication Services",
    # Europe
    "VOD.L":"Communication Services","DTE.DE":"Communication Services",
    "BT-A.L":"Communication Services","TEF.MC":"Communication Services",
    # India
    "BHARTIARTL.NS":"Communication Services",
}

_CURATED_UNIVERSE: list[str] = list(_SECTOR_MAP.keys())

# yfinance sector name → GICS standard name mapping.
# Used as fallback when a ticker is not in _SECTOR_MAP (e.g. user-added stocks).
_YF_TO_GICS: dict[str, str] = {
    "Technology":             "Information Technology",
    "Financial Services":     "Financials",
    "Financial":              "Financials",
    "Healthcare":             "Health Care",
    "Communication Services": "Communication Services",
    "Consumer Cyclical":      "Consumer Discretionary",
    "Consumer Defensive":     "Consumer Staples",
    "Basic Materials":        "Materials",
    "Industrials":            "Industrials",
    "Energy":                 "Energy",
    "Real Estate":            "Real Estate",
    "Utilities":              "Utilities",
    # GICS names passed through unchanged
    "Information Technology": "Information Technology",
    "Health Care":            "Health Care",
    "Financials":             "Financials",
    "Consumer Discretionary": "Consumer Discretionary",
    "Consumer Staples":       "Consumer Staples",
    "Materials":              "Materials",
}


def _get_sector(ticker: str, fundamentals: dict) -> str:
    """Resolve GICS sector for a ticker.
    Priority: hardcoded _SECTOR_MAP → yfinance info.sector → 'Diversified'.
    NEVER returns 'Other'.
    """
    s = _SECTOR_MAP.get(ticker)
    if s:
        return s
    yf_sector = fundamentals.get("sector") or ""
    return _YF_TO_GICS.get(yf_sector, yf_sector or "Diversified")

# Mapping from disqualify_reason keywords → plain English unblock condition
_UNBLOCK_CONDITIONS: dict[str, str] = {
    "reverse split":     "No reverse split for 12+ consecutive months",
    "going concern":     "Auditor removes going-concern warning from filings",
    "sec investigation": "SEC closes investigation or clears the company",
    # "board resign" matches both "board resignation" and "board resigned" — the
    # reasons actually stored say "Board resigned ...", which the longer key missed.
    "board resign":      "30-day post-resignation window expires with stable leadership",
    "cash runway":       "Cash runway extended beyond 6 months via fundraising or revenue",
    "ceo":               "Stable leadership confirmed for 90+ days",
    "promoter pledge":   "Promoter pledge drops below 50% and is declining",
    "guidance cut":      "Company posts two consecutive quarters of raised guidance",
    "fraud":             "Legal resolution reached and restated financials filed",
}

from data.cache import cache_get as _cache_get, cache_set as _cache_set, TTL_STRATEGY


def _unblock_condition_for(reason: str) -> str:
    """Plain-English "what would have to change" for a disqualification reason."""
    reason_lower = (reason or "").lower()
    for kw, condition in _UNBLOCK_CONDITIONS.items():
        if kw in reason_lower:
            return condition
    return "Disqualifying condition must be resolved and cleared from data sources"


# Auto-disqualified stocks found while scoring, so /api/picks/disqualified can be
# served from the last scan instead of re-scoring all ~480 tickers on every request.
_disq_registry: dict[str, dict] = {}
_disq_lock = threading.Lock()


def _record_disqualified(ticker: str, price_data: dict, trust: dict) -> None:
    reason = trust.get("disqualify_reason") or "Auto-disqualified by safety check."
    with _disq_lock:
        _disq_registry[ticker] = {
            "ticker": ticker,
            "name": price_data.get("name") or ticker,
            "trust_score": trust.get("total_score"),
            "reason": reason,
            "unblock_condition": _unblock_condition_for(reason),
        }


def _score_one_ticker(ticker: str) -> dict | None:
    """Evaluate one ticker and return a picks entry if it qualifies.
    Every candidate passes the Real Money Test via verify_pick before inclusion.
    """
    try:
        price_data = get_stock_price(ticker)
        if not price_data.get("price"):
            return None
        trust = get_trust_score_with_fallback(ticker, price_data)
        if trust["auto_disqualified"]:
            # Remember it — this is the only place the whole universe gets scored,
            # so it is where the Blocked list is cheaply built.
            _record_disqualified(ticker, price_data, trust)
            return None
        if trust["total_score"] is None:
            return None
        fundamentals = get_fundamentals(ticker)
        change_pct = float(price_data.get("change_pct", 0) or 0)
        trust_score_val = trust["total_score"]

        # Buy-the-dip: quality stock down on market fear (not company news)
        is_dip = (trust_score_val >= 60 and change_pct <= -4
                  and not trust.get("disqualify_reason"))

        # ── REAL MONEY TEST for picks ───────────────────────────────────────
        # verify_pick runs 6 gates (data quality, score threshold ≥60, no auto-disq,
        # market cap present, large-cap sanity floor, quality gate).
        # If it rejects, the stock does NOT appear in Smart Picks.
        approved, rejection_reason = verify_pick(ticker, trust, fundamentals)
        if not approved and not is_dip:
            return None
        # Dip picks still require real data
        if is_dip and trust.get("data_quality") == "unavailable":
            return None

        qualifies = approved or is_dip
        if not qualifies:
            return None

        # ── PRICE HISTORY (fetched first — used by verdict + dip days + conviction) ──
        consec_dip_days = 0
        week_change = 0.0
        hist = {}
        try:
            hist = get_stock_history(ticker)
            week_change = float(hist.get("1W") or 0)
            prices_list = hist.get("prices", [])
            closes = [p["price"] for p in prices_list if p.get("price")]
            if len(closes) >= 3:
                streak = 0
                for i in range(len(closes) - 1, 0, -1):
                    if closes[i] < closes[i - 1]:
                        streak += 1
                    else:
                        break
                consec_dip_days = streak
        except Exception:
            pass

        patterns = detect_all_patterns(ticker, trust_score_val, price_data, fundamentals)
        verdict = get_verdict(ticker, trust_score_val, patterns, price_data, fundamentals, hist=hist)

        # ── MULTI-LENS CONVICTION SCORE ───────────────────────────────────────
        # Computed here using already-fetched data — no extra API calls.
        conviction_lens: dict = {}
        try:
            conviction_lens = compute_conviction_score(
                ticker=ticker,
                trust=trust,
                fundamentals=fundamentals,
                hist=hist,
                price=float(price_data.get("price") or 0),
                patterns=patterns,
                sector=_get_sector(ticker, fundamentals),
            )
        except Exception:
            pass

        return {
            "ticker": ticker,
            "name": price_data.get("name", ticker),
            "price": price_data.get("price", 0),
            "change_pct": change_pct,
            "trust": trust,
            "verdict": verdict,
            "patterns": patterns,
            "is_dip": is_dip,
            "consec_dip_days": consec_dip_days,
            "week_change": week_change,
            "h6m_change": float(hist.get("6M") or 0),
            "h1y_change": float(hist.get("1Y") or 0),
            "sector": _get_sector(ticker, fundamentals),
            "verification": trust.get("verification"),
            "conviction_lens": conviction_lens,
        }
    except Exception:
        return None


# ── BACKGROUND PICKS SCAN ─────────────────────────────────────────────────────
# The scan takes 15-20 min on the free tier. It NEVER blocks an API request.
# Results are stored in smart_picks_cache table and read back instantly.

_scan_lock = threading.Lock()   # guards the flags below; held only for a moment
_scan_running = False
# A wedged worker used to pin _scan_running=True forever. That also made
# /api/picks/refresh answer "already_running", so the only cure was a container
# restart. These let a stalled scan be abandoned and replaced:
#   _scan_generation — bumped on every start. A scan whose generation is stale has
#                      been abandoned; it must not write progress or results, and
#                      must not clear the flag belonging to the scan that replaced it.
#   _scan_progress_at — monotonic clock of the last ticker actually scored.
_scan_generation = 0
_scan_progress_at = 0.0
_SCAN_STALL_SECS = 900   # 15 min without a single ticker completing = wedged

# Scan tunables. batch_timeout is a real bound now that the executor is no longer
# used as a context manager, so a batch cannot run longer than this.
_SCAN_BATCH_SIZE    = 30
_SCAN_BATCH_PAUSE   = 12    # seconds between batches — keeps Finnhub free tier happy
_SCAN_WORKERS       = 3
_SCAN_BATCH_TIMEOUT = 120   # 3 workers x 30 tickers; past 2 min something is hung


class _ScanAbandoned(Exception):
    """Raised inside a scan whose generation the watchdog has retired."""


def _scan_stalled_for() -> float:
    """Seconds since the running scan last scored a ticker (0.0 if not stalled)."""
    if not _scan_running or not _scan_progress_at:
        return 0.0
    idle = _time.monotonic() - _scan_progress_at
    return idle if idle > _SCAN_STALL_SECS else 0.0


def _clear_stalled_scan() -> bool:
    """Retire a wedged scan so a new one can start. Returns True if it did.

    Called from the status and refresh endpoints, so the app self-heals as soon as
    anyone looks at Smart Picks — _maybe_auto_scan() only runs at startup and its
    zombie check requires _scan_running to already be False, so neither could ever
    recover a scan that hung while the container stayed up.
    """
    global _scan_running, _scan_generation
    with _scan_lock:
        idle = _scan_stalled_for()
        if not idle:
            return False
        print(f"[PICKS BG] WATCHDOG: no ticker completed in {idle/60:.0f}m — "
              f"abandoning scan gen {_scan_generation}", flush=True)
        _scan_generation += 1    # retires the wedged thread
        _scan_running = False
        try:
            db.set_scan_status("idle")
        except Exception:
            pass
        return True


# Live price overlay for picks — updated in parallel on each /api/picks call.
# Scores and fundamentals stay in the scan cache (hours old is fine).
# Prices must be current — scan-time prices are misleading to users.
_picks_live_prices: dict = {}   # {ticker: {price, change_pct}}
_picks_live_ts: float = 0.0
_PICKS_PRICE_TTL = 90           # seconds — refresh live prices at most every 90s

# Dip scan in-memory cache — run_dip_scan() is expensive (18+ sequential
# fetches). Cache the result and refresh in background every 90s so
# /api/strategy and /api/dips return instantly from the cache.
_dip_scan_result: list = []
_dip_scan_ts: float    = 0.0
_DIP_SCAN_TTL          = 90    # seconds
_dip_unwind: list      = []    # correlated-selloff themes from the last scan
_dip_shocks: list      = []    # same-day sector shocks from the last scan

# ── Elite / Must-Own scan (sector-grouped high-conviction shortlist) ──────────
_elite_scan_result: list = []   # [{sector, count, avg_conviction, stocks:[...]}]
_elite_scan_ts: float    = 0.0
_ELITE_SCAN_TTL          = 300  # 5 min
_elite_diag: dict        = {}   # {candidates, qualified, running, error}


def _refresh_elite_scan() -> None:
    """Filter the picks universe against the Elite must-own checklist, grouped by sector."""
    global _elite_scan_result, _elite_scan_ts, _elite_diag
    _elite_diag = {"running": True, "candidates": None, "qualified": None, "error": None,
                   "top_fresh_scores": []}
    try:
        from intelligence.elite_filter import evaluate_elite, group_by_sector
        from data.fetcher import get_fundamentals, get_insider_data, get_analyst_data, get_stock_price
        from intelligence.trust_score import get_trust_score_with_fallback

        _pc = db.get_picks_cache()
        _all = _json.loads(_pc["all_picks_json"]) if _pc and _pc.get("all_picks_json") else []
        mains = [p for p in _all if not p.get("is_dip")]

        # Pre-filter on the CACHED trust with a lower bar to form a candidate pool,
        # then RECOMPUTE fresh trust below. The picks cache can be a day old — and
        # today's data fixes (MA200, short interest, analyst targets) raised many
        # scores — so filtering on cached scores alone would miss elite names.
        # Only stocks whose CACHED score is within reach of the 78 Elite bar
        # (today's fixes add at most ~+8). Sort by cached score, cap the pool, and
        # recompute fresh trust IN PARALLEL — recomputing 130+ sequentially never
        # finished. ~40 stocks × 10 workers completes in well under a minute.
        candidates = [
            p for p in mains
            if (p.get("trust", {}).get("total_score") or 0) >= 70
            and not p.get("trust", {}).get("auto_disqualified")
        ]
        candidates.sort(key=lambda p: -(p.get("trust", {}).get("total_score") or 0))
        candidates = candidates[:30]
        _elite_diag["candidates"] = len(candidates)

        # SEQUENTIAL — Railway's container has a hard thread cap, so spawning a
        # ThreadPoolExecutor here failed with "can't start new thread" (which left
        # the Elite list empty). This single background thread recomputes ~30
        # candidates in turn; fetches are cache-hits after the first pass.
        entries = []
        _fresh_scores = []
        for p in candidates:
            t = p["ticker"]
            try:
                pd = get_stock_price(t)
                fresh = get_trust_score_with_fallback(t, pd)   # current, post-fix score
                _fresh_scores.append((t, fresh.get("total_score")))
                pick = {
                    "ticker": t,
                    "name": p.get("name") or pd.get("name", t),
                    "sector": p.get("sector", "Other"),
                    "price": pd.get("price") or p.get("price") or 0,
                    "change_pct": pd.get("change_pct", p.get("change_pct")),
                    "trust": fresh,
                }
                e = evaluate_elite(pick, get_fundamentals(t), get_insider_data(t), get_analyst_data(t))
                if e:
                    entries.append(e)
            except Exception:
                continue

        _elite_scan_result = group_by_sector(entries)
        _elite_scan_ts = _time.monotonic()
        _persist_scan("elite_scan", _elite_scan_result)
        _fresh_scores.sort(key=lambda x: -(x[1] or 0))
        _elite_diag.update({"running": False, "qualified": len(entries),
                            "top_fresh_scores": _fresh_scores[:8]})
        print(f"[ELITE] {sum(len(s['stocks']) for s in _elite_scan_result)} must-own "
              f"across {len(_elite_scan_result)} sectors", flush=True)
    except Exception as exc:
        _elite_diag.update({"running": False, "error": str(exc)[:160]})
        print(f"[ELITE] refresh failed: {exc}", flush=True)


# ── Contracted-revenue (RPO ÷ market cap) screen ─────────────────────────────
_rpo_scan_result: dict = {"ranked": [], "unavailable": [], "na_count": 0,
                          "as_of": None, "universe": 0}
_rpo_scan_ts: float = 0.0
_rpo_diag: dict = {"running": False, "done": 0, "universe": 0, "error": None}
_RPO_SCAN_TTL = 6 * 3600   # 6h — RPO is filed quarterly, so it barely moves intraday
_rpo_lock = threading.Lock()


def _worker_marketcap(ticker: str):
    """Lightweight market cap + currency from the Yahoo price module (worker-routed) —
    far faster than get_fundamentals' full chain. Returns (mcap|None, currency|None)."""
    import requests
    from data.fetcher import _CF_WORKER_URL, _HEADERS
    url = (f"{_CF_WORKER_URL}/yahoo-qs/{ticker}?modules=price" if _CF_WORKER_URL
           else f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{ticker}?modules=price")
    try:
        r = requests.get(url, headers=_HEADERS, timeout=10)
        p = r.json()["quoteSummary"]["result"][0]["price"]
        mc = p.get("marketCap")
        mc = mc.get("raw") if isinstance(mc, dict) else mc
        return (float(mc) if mc else None, p.get("currency"))
    except Exception:
        return None, None


def _refresh_rpo_scan() -> None:
    """Screen the curated universe for contracted future revenue (RPO from SEC EDGAR)
    relative to market cap. US + SEC-filing ADRs only; Indian/ARR reported as
    unavailable. Trust + shared recommendation state attached, unchanged. ~6h TTL.

    EDGAR-first so it's cheap: skip Indian outright, probe EDGAR RPO for the rest, and
    only pull get_fundamentals (market cap) for tickers that actually have an RPO figure.
    Non-RPO tickers are classified from the pick's own sector — no extra fetch."""
    global _rpo_scan_result, _rpo_scan_ts, _rpo_diag
    if not _rpo_lock.acquire(blocking=False):
        return
    _rpo_diag = {"running": True, "done": 0, "universe": 0, "error": None}
    try:
        from intelligence.elite import contracted_revenue as cr
        from intelligence.recommendation import get_recommendation_state
        from data.fetcher import get_exchange_rates
        rates = get_exchange_rates()

        _pc = db.get_picks_cache()
        picks = _json.loads(_pc["all_picks_json"]) if _pc and _pc.get("all_picks_json") else []
        seen, universe = set(), []
        for p in picks:
            t = p.get("ticker")
            if t and t not in seen:
                seen.add(t)
                universe.append(p)
        _rpo_diag["universe"] = len(universe)

        def _rec_of(trust):
            try:
                r = get_recommendation_state({
                    "auto_disqualified": trust.get("auto_disqualified"),
                    "trust_score": trust.get("total_score"),
                    "grade": trust.get("grade"),
                    "verification": trust.get("verification"),
                    "display_score": trust.get("display_score", trust.get("total_score")),
                    "group": None})
                return r.get("rec"), r.get("health_label")
            except Exception:
                return None, None

        ranked, unavailable, na_count = [], [], 0
        for i, p in enumerate(universe):
            t = p["ticker"]
            trust = p.get("trust") or {}
            name = p.get("name") or t
            sector = p.get("sector")
            try:
                if is_indian_stock(t):
                    rpo = None
                else:
                    rpo = cr.fetch_rpo(t)   # EDGAR — the cheap probe

                if rpo:
                    # Only now spend the light lookups: authoritative sector/industry (for
                    # the correct variant label) + a fast market-cap fetch. Reuse the RPO.
                    from data.fetcher import get_asset_profile
                    ap = get_asset_profile(t) or {}
                    mc, ccy = _worker_marketcap(t)
                    row = cr.build_row(t, {"market_cap": mc, "currency": ccy or "USD",
                                           "sector": ap.get("sector") or sector,
                                           "industry": ap.get("industry")},
                                       rates, rpo=rpo)
                else:
                    variant, status, reason = cr.variant_and_applicability(
                        sector, "", False, is_indian_stock(t))
                    row = {"ticker": t, "sector": sector, "variant": variant,
                           "status": status, "reason": reason}
            except Exception:
                continue
            finally:
                _rpo_diag["done"] = i + 1

            row["name"] = name
            row["trust"] = trust.get("total_score")
            row["grade"] = trust.get("grade")
            row["rec"], row["health_label"] = _rec_of(trust)

            if row.get("status") == "ok" and row.get("ratio") is not None:
                ranked.append(row)
            elif row.get("status") == "na":
                na_count += 1
            else:
                unavailable.append(row)

        ranked.sort(key=lambda r: r["ratio"], reverse=True)
        unavailable.sort(key=lambda r: (r.get("trust") or 0), reverse=True)
        _rpo_scan_result = {
            "ranked": ranked, "unavailable": unavailable[:20], "na_count": na_count,
            "universe": len(universe), "as_of": datetime.utcnow().isoformat() + "Z",
        }
        _rpo_scan_ts = _time.monotonic()
        _rpo_diag.update({"running": False})
        # Persist so the list survives restarts (loaded on startup) — no more blank
        # window after a deploy; only genuinely refreshes on the 6h schedule.
        try:
            db.set_config("rpo_scan", _json.dumps(_rpo_scan_result))
        except Exception as exc:
            print(f"[RPO] persist failed: {exc}", flush=True)
        print(f"[RPO] {len(ranked)} ranked, {len(unavailable)} unavailable, "
              f"{na_count} N/A from {len(universe)} universe", flush=True)
    except Exception as exc:
        _rpo_diag.update({"running": False, "error": str(exc)[:160]})
        print(f"[RPO] refresh failed: {exc}", flush=True)
    finally:
        _rpo_lock.release()


def _persist_scan(key: str, data) -> None:
    """Save a scan result (any JSON-able value) to the DB so it survives restarts."""
    try:
        db.set_config(key, _json.dumps({"data": data,
                                        "as_of": datetime.utcnow().isoformat() + "Z"}))
    except Exception as exc:
        print(f"[persist] {key} failed: {exc}", flush=True)


def _load_scan(key: str):
    """Return (data, age_seconds) for a persisted scan, or (None, None)."""
    try:
        raw = db.get_config(key)
        if not raw:
            return None, None
        obj = _json.loads(raw)
        age = 0.0
        try:
            dt = datetime.fromisoformat((obj.get("as_of") or "").replace("Z", ""))
            age = max(0.0, (datetime.utcnow() - dt).total_seconds())
        except Exception:
            age = 0.0
        return obj.get("data"), age
    except Exception:
        return None, None


def _load_dip_elite_snapshots() -> None:
    """Load persisted dip + elite scans on startup so Dip Buys and Elite Must-Own show
    instantly after a restart (they still refresh on their normal TTLs in the background)."""
    global _dip_scan_result, _dip_scan_ts, _elite_scan_result, _elite_scan_ts
    dip, dage = _load_scan("dip_scan")
    if isinstance(dip, list):
        _dip_scan_result = dip
        _dip_scan_ts = _time.monotonic() - dage
        print(f"[DIP] loaded persisted snapshot — {len(dip)} candidates, age {dage/60:.0f}m", flush=True)
    elite, eage = _load_scan("elite_scan")
    if isinstance(elite, list):
        _elite_scan_result = elite
        _elite_scan_ts = _time.monotonic() - eage
        print(f"[ELITE] loaded persisted snapshot — {len(elite)} sectors, age {eage/60:.0f}m", flush=True)


def _load_rpo_snapshot() -> None:
    """Load the persisted RPO scan on startup so the tab is populated instantly after a
    restart. Sets the TTL anchor from the stored 'as_of' so it only re-scans when >6h old."""
    global _rpo_scan_result, _rpo_scan_ts
    try:
        raw = db.get_config("rpo_scan")
        if not raw:
            return
        res = _json.loads(raw)
        if not (res.get("ranked") or res.get("unavailable")):
            return
        age = 0.0
        try:
            dt = datetime.fromisoformat((res.get("as_of") or "").replace("Z", ""))
            age = max(0.0, (datetime.utcnow() - dt).total_seconds())
        except Exception:
            age = 0.0
        _rpo_scan_result = res
        _rpo_scan_ts = _time.monotonic() - age   # so the 6h TTL reflects real age
        print(f"[RPO] loaded persisted snapshot — {len(res.get('ranked') or [])} ranked, "
              f"age {age/3600:.1f}h", flush=True)
    except Exception as exc:
        print(f"[RPO] snapshot load failed: {exc}", flush=True)


def _enrich_shock_ticker_data(base_td: dict, membership: dict) -> dict:
    """Give the same-day shock detector visibility into ALL members of a theme —
    not just the top-100 picks. Winner-gated to bound fetches: fetch each theme's
    winner (cheap), then fetch the FULL roster only for themes where a member is
    already down >5% today. get_stock_price is 15-min cached, so repeat scans are
    mostly cache hits. Fetched members carry live change_pct (week_change unknown → 0)."""
    from data.fetcher import get_stock_price
    td = dict(base_td)

    def _members(theme):
        w = theme.get("early_winner")
        return ([w] if w else []) + list(theme.get("candidates") or [])

    def _fetch(t):
        if not t or t in td:
            return
        try:
            p = get_stock_price(t)
            if p and p.get("price"):
                td[t] = {"change_pct": float(p.get("change_pct") or 0),
                         "week_change": 0.0, "price": float(p.get("price") or 0)}
        except Exception:
            pass

    # Pass 1 — theme winners (cheap gate).
    for theme in membership.values():
        _fetch(theme.get("early_winner"))
    # Pass 2 — full roster only for themes already showing a >5%-down member today.
    for theme in membership.values():
        mem = _members(theme)
        if any(t in td and float(td[t].get("change_pct") or 0) <= -5.0 for t in mem):
            for t in mem:
                _fetch(t)
    return td


def _refresh_dip_scan() -> None:
    """Run the 28-filter dip scan in a background thread and update cache."""
    global _dip_scan_result, _dip_scan_ts
    try:
        _picks_cache = db.get_picks_cache()
        _all = _json.loads(_picks_cache["all_picks_json"]) if _picks_cache and _picks_cache.get("all_picks_json") else []
        _dips_only  = [p for p in _all if p.get("is_dip")]
        _mains_only = [p for p in _all if not p.get("is_dip")]
        universe    = _mains_only[:100] + _dips_only[:10]

        # Overlay live prices so the change_pct pre-filter uses today's move.
        # Primary: use the in-memory dict populated by /api/picks calls.
        # Fallback: if that dict is empty (e.g. fresh server start), fetch
        # live prices directly so the startup scan uses today's actual data.
        needs_direct_fetch = not any(
            _picks_live_prices.get(p["ticker"], {}).get("price") for p in universe
        )
        for pick in universe:
            lv = _picks_live_prices.get(pick["ticker"])
            if lv and lv.get("price"):
                pick["price"]      = lv["price"]
                pick["change_pct"] = lv["change_pct"]
            elif needs_direct_fetch:
                try:
                    fetched = get_stock_price(pick["ticker"])
                    fp = float(fetched.get("price") or 0)
                    if fp > 0:
                        pick["price"]      = fp
                        pick["change_pct"] = float(fetched.get("change_pct") or pick.get("change_pct") or 0)
                except Exception:
                    pass  # keep cached values on fetch error

        market_data = get_market_data()
        portfolio   = db.get_portfolio()   # raw DB rows — for sector diversity check
        watchlist   = db.get_watchlist()   # raw DB rows — for on_watchlist priority boost

        print(f"[DIP] Scanning {len(universe)} picks ({len(_mains_only)} mains, {len(_dips_only)} dips)", flush=True)

        # Log top-5 by week_change so Railway logs show which stocks are pulling back
        neg_week = [(p["ticker"], float(p.get("week_change") or 0), float(p.get("change_pct") or 0))
                    for p in universe if float(p.get("week_change") or 0) < -1.0]
        neg_week.sort(key=lambda x: x[1])
        if neg_week:
            print(f"[DIP] Weekly pullbacks in universe: {neg_week[:10]}", flush=True)
        else:
            print("[DIP] No weekly pullbacks >1% in universe — likely green market week", flush=True)

        candidates = run_dip_scan(
            picks_universe=universe,
            market_data=market_data,
            user_portfolio=[{"ticker": p["ticker"], "sector": ""} for p in portfolio],
            user_watchlist=[{"ticker": w["ticker"]} for w in watchlist],
            current_picks_tickers={p["ticker"] for p in _mains_only},
            top_n=15,
        )
        # ── Correlated-selloff (Unwind) detection — Tier 4b ───────────────────
        # Build a theme change-data map over the WHOLE universe (not just
        # qualifying dips) so a theme-wide selloff is visible even for members
        # that fell too hard to pass the dip filters.
        try:
            from intelligence.unwind_detector import detect_unwinds, apply_unwind_suppression
            _dip_by_ticker = {c["ticker"]: c for c in candidates}
            _ticker_data = {}
            for p in universe:
                t = p["ticker"]
                c = _dip_by_ticker.get(t, {})
                _ticker_data[t] = {
                    "change_pct":  float(p.get("change_pct") or 0),
                    "week_change": float(p.get("week_change") or c.get("week_change") or 0),
                    "d3":          c.get("3d_change"),
                    "price":       float(p.get("price") or c.get("price") or 0),
                    "ma50":        c.get("ma50"),
                    "ma200":       c.get("ma200"),
                    "next_earnings": c.get("days_to_earnings"),
                }
            _frozen = {c["ticker"]: {"rec": c.get("dip_rec", "WATCH"),
                                     "score": c.get("quality_score")} for c in candidates}
            _unwinds = detect_unwinds(_ticker_data, frozen=_frozen, deep=True)
            candidates = apply_unwind_suppression(candidates, _unwinds)
            _dip_unwind_result = _unwinds
            if _unwinds:
                print(f"[UNWIND] {len(_unwinds)} theme(s) in correlated selloff: "
                      f"{[u['theme_key'] for u in _unwinds]}", flush=True)
        except Exception as _exc:
            _dip_unwind_result = []
            print(f"[UNWIND] detection skipped: {_exc}", flush=True)

        # Same-day sector shocks run in their OWN background scan (_refresh_shock_scan,
        # 3-min TTL) so the roster fetches never slow this dip scan.

        global _dip_unwind
        _dip_unwind = _dip_unwind_result

        _dip_scan_result = candidates
        _dip_scan_ts = _time.monotonic()
        _persist_scan("dip_scan", _dip_scan_result)
        print(f"[DIP] Cache refreshed: {len(candidates)} candidates", flush=True)
    except Exception as exc:
        print(f"[DIP] Refresh failed: {exc}", flush=True)


_shock_scan_ts: float = 0.0
_SHOCK_SCAN_TTL       = 180   # 3 min — decoupled so it never slows the dip scan


def _refresh_shock_scan() -> None:
    """Same-day sector-shock detection on its OWN cadence. Builds theme change-data
    from the picks cache (live overlay), enriches theme rosters (winner-gated, 15-min
    cached fetches), and detects shocks. Kept off the dip-scan critical path so Dip
    Buys populates fast. Excludes themes already flagged by the multi-day unwind."""
    global _dip_shocks, _shock_scan_ts
    try:
        from intelligence.unwind_detector import detect_sector_shocks, _load_membership
        _pc = db.get_picks_cache()
        _all = _json.loads(_pc["all_picks_json"]) if _pc and _pc.get("all_picks_json") else []
        base = {}
        for p in _all:
            t = p.get("ticker")
            if not t:
                continue
            lv = _picks_live_prices.get(t)
            cp = lv["change_pct"] if (lv and lv.get("change_pct") is not None) else p.get("change_pct")
            base[t] = {"change_pct": float(cp or 0),
                       "week_change": float(p.get("week_change") or 0),
                       "price": float((lv.get("price") if lv else None) or p.get("price") or 0)}
        td = _enrich_shock_ticker_data(base, _load_membership())
        _unwind_keys = {u["theme_key"] for u in _dip_unwind}
        _dip_shocks = detect_sector_shocks(td, exclude_themes=_unwind_keys)
        _shock_scan_ts = _time.monotonic()
        if _dip_shocks:
            print(f"[SHOCK] {len(_dip_shocks)} same-day shock(s): "
                  f"{[s['theme_key'] for s in _dip_shocks]}", flush=True)
    except Exception as exc:
        print(f"[SHOCK] refresh failed: {exc}", flush=True)


# ── Pulse / Sector Rotation ───────────────────────────────────────────────────
_rotation_result: dict = {"state": "insufficient", "sessions_stored": 0,
                          "heatmap": [], "watch_main": [], "watch_earnings": [],
                          "ended_regimes": []}
_rotation_scan_ts: float = 0.0
_ROTATION_SCAN_TTL       = 300   # 5 min
_rotation_lock           = threading.Lock()


def _yf_price_module(ticker: str) -> dict:
    """Yahoo quoteSummary 'price' module via the CF worker (reaches Railway):
    marketState + pre/regular/post change (as fractions). {} on failure."""
    import requests
    from data.fetcher import _CF_WORKER_URL, _HEADERS
    url = (f"{_CF_WORKER_URL}/yahoo-qs/{ticker}?modules=price" if _CF_WORKER_URL
           else f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{ticker}?modules=price")
    try:
        r = requests.get(url, headers=_HEADERS, timeout=10)
        if r.status_code != 200:
            return {}
        p = r.json()["quoteSummary"]["result"][0]["price"]

        def num(k):
            v = p.get(k)
            return v.get("raw") if isinstance(v, dict) else v
        return {"marketState": p.get("marketState"),
                "regular": num("regularMarketChangePercent"),
                "pre": num("preMarketChangePercent"),
                "post": num("postMarketChangePercent")}
    except Exception:
        return {}


def _backfill_theme_history(mem: dict) -> None:
    """Seed theme_daily_history from ~10 real regular sessions using v8 daily bars
    (reachable directly from Railway). Runs once when the store is empty/sparse."""
    import requests
    from data.fetcher import _HEADERS
    from intelligence import rotation as rot
    tickers = sorted({t for th in mem.values() for t in rot._members(th)})
    bars = {}   # ticker → {date: daily_pct}
    for t in tickers:
        try:
            r = requests.get(
                f"https://query1.finance.yahoo.com/v8/finance/chart/{t}"
                f"?range=1mo&interval=1d", headers=_HEADERS, timeout=10)
            if r.status_code != 200:
                continue
            res = r.json()["chart"]["result"][0]
            ts = res["timestamp"]
            closes = res["indicators"]["quote"][0]["close"]
            series = [(datetime.utcfromtimestamp(ts[i]).date().isoformat(), closes[i])
                      for i in range(len(ts)) if closes[i] is not None]
            pmap = {}
            for i in range(1, len(series)):
                prev = series[i - 1][1]
                if prev:
                    pmap[series[i][0]] = (series[i][1] - prev) / prev * 100
            bars[t] = pmap
        except Exception:
            continue
    alldates = sorted({d for pm in bars.values() for d in pm})[-10:]
    for d in alldates:
        tp = {t: pm[d] for t, pm in bars.items() if d in pm}
        for row in rot.compute_session_log(tp, mem):
            db.upsert_theme_day(row["theme"], d, "close",
                                row["avg_pct"], row["breadth"], row["member_count"])
    print(f"[PULSE] backfilled {len(alldates)} sessions from daily bars", flush=True)


def _daily_changes(ticker: str, sessions: int = 10):
    """Last `sessions` daily close-to-close % moves (chronological, oldest→newest)
    from v8 daily bars. None if fewer than sessions+1 real closes — never partial."""
    import requests
    from data.fetcher import _HEADERS
    try:
        r = requests.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{ticker}"
            f"?range=1mo&interval=1d", headers=_HEADERS, timeout=10)
        if r.status_code != 200:
            return None
        res = r.json()["chart"]["result"][0]
        closes = [c for c in res["indicators"]["quote"][0]["close"] if c is not None]
        if len(closes) < sessions + 1:
            return None
        closes = closes[-(sessions + 1):]
        return [(closes[i] - closes[i - 1]) / closes[i - 1] * 100
                for i in range(1, len(closes))]
    except Exception:
        return None


# Part 3 — stock-pair gates
_PAIR_TRUST_MIN   = 60
_PAIR_MCAP_MIN    = 1e9
_PAIR_MIN_OPP     = 6      # <6 opposite days over 10 → coincidence, not a seesaw
_PAIR_SESSIONS    = 10


def _compute_stock_pairs(detection: dict, ticker_pct: dict, mem: dict) -> list:
    """The clearest OUT-red ↔ IN-green stock pairs today, ranked by how often they
    closed opposite over the last 10 sessions. Illustrates the theme rotation with
    familiar tickers — NOT a trade. Only runs when a rotation is active."""
    from intelligence import rotation as rot

    def candidates(theme_keys, want_green):
        seen, out = set(), []
        for k in theme_keys:
            for t in rot._members(mem.get(k, {})):
                if t in seen:
                    continue
                seen.add(t)
                tp = ticker_pct.get(t)
                if tp is None or (want_green and tp <= 0) or (not want_green and tp >= 0):
                    continue
                try:
                    pd = get_stock_price(t)
                    trust = get_trust_score_with_fallback(t, pd)
                    fund = get_fundamentals(t)
                except Exception:
                    continue
                if (trust.get("total_score") or 0) < _PAIR_TRUST_MIN:
                    continue
                if trust.get("suppressed") or trust.get("auto_disqualified"):
                    continue
                if (fund.get("market_cap") or 0) < _PAIR_MCAP_MIN:
                    continue
                out.append({"ticker": t, "today": tp, "theme": k,
                            "name": pd.get("name") or fund.get("name") or t})
        return out

    outs = candidates([t["theme"] for t in detection["out"]["themes"]], False)
    ins = candidates([t["theme"] for t in detection["in"]["themes"]], True)
    if not outs or not ins:
        return []

    dc = {}   # ticker → last-10 daily changes (shared history; both need ≥10)
    for c in outs + ins:
        if c["ticker"] not in dc:
            dc[c["ticker"]] = _daily_changes(c["ticker"], _PAIR_SESSIONS)

    scored = []
    for o in outs:
        oc = dc.get(o["ticker"])
        if not oc:
            continue
        for n in ins:
            ic = dc.get(n["ticker"])
            if not ic:
                continue
            opp = sum(1 for a, b in zip(oc, ic)
                      if a != 0 and b != 0 and (a > 0) != (b > 0))
            if opp < _PAIR_MIN_OPP:
                continue
            scored.append({
                "out_ticker": o["ticker"], "out_name": o["name"],
                "out_today": round(o["today"], 1), "out_theme": o["theme"],
                "in_ticker": n["ticker"], "in_name": n["name"],
                "in_today": round(n["today"], 1), "in_theme": n["theme"],
                "opposite_days": opp,
                "magnitude": round(abs(o["today"]) + abs(n["today"]), 1)})
    scored.sort(key=lambda x: (-x["opposite_days"], -x["magnitude"]))

    # Top 3 — no ticker reused; first pass prefers distinct theme combos.
    used, combos, picks = set(), set(), []
    for s in scored:
        if s["out_ticker"] in used or s["in_ticker"] in used:
            continue
        if (s["out_theme"], s["in_theme"]) in combos:
            continue
        used |= {s["out_ticker"], s["in_ticker"]}
        combos.add((s["out_theme"], s["in_theme"]))
        picks.append(s)
        if len(picks) >= 3:
            break
    if len(picks) < 3:   # fill remaining slots, still unique tickers
        for s in scored:
            if len(picks) >= 3:
                break
            if s["out_ticker"] in used or s["in_ticker"] in used:
                continue
            used |= {s["out_ticker"], s["in_ticker"]}
            picks.append(s)
    return picks


def _refresh_rotation_scan() -> None:
    """Log this session's per-theme moves, detect a rotation regime, and build the
    IN-theme quality watch list. Full universe, ~5-min TTL, off the request path."""
    global _rotation_result, _rotation_scan_ts
    if not _rotation_lock.acquire(blocking=False):
        return
    try:
        from intelligence.unwind_detector import _load_membership
        from intelligence import rotation as rot
        mem = _load_membership()

        if db.count_theme_history_dates() < 3:
            _backfill_theme_history(mem)

        # Dominant session from a liquid probe.
        probe = _yf_price_module("SPY") or _yf_price_module("AAPL")
        ms = (probe.get("marketState") or "REGULAR").upper()
        session_type = {"PRE": "pre", "REGULAR": "regular",
                        "POST": "post", "POSTPOST": "post"}.get(ms, "close")
        want_pre = session_type == "pre"

        tickers = sorted({t for th in mem.values() for t in rot._members(th)})
        ticker_pct = {}
        pre_have = pre_want = 0
        for t in tickers:
            pm = _yf_price_module(t)
            reg, pre, post = pm.get("regular"), pm.get("pre"), pm.get("post")
            val = None
            if want_pre:
                pre_want += 1
                if pre is not None:
                    val, _c = pre * 100, pre_have
                    pre_have += 1
                elif reg is not None:
                    val = reg * 100           # per-ticker fallback
            elif session_type == "post":
                v = post if post is not None else reg
                val = v * 100 if v is not None else None
            else:
                val = reg * 100 if reg is not None else None
            if val is not None:
                ticker_pct[t] = round(val, 2)

        # Fallback affects only the DISPLAY label — the row is still stored under its
        # true session_type so it never shadows a later, fresher row (collapse ranks
        # by updated_at, not session_type).
        fallback = bool(want_pre and pre_want and (pre_have / pre_want) < 0.40)
        session_label = {"pre": "PREMARKET", "regular": "LIVE",
                         "post": "AFTER-HOURS", "close": "CLOSE"}.get(session_type, "CLOSE")
        if fallback:
            session_label = "CLOSE"   # premarket too thin — showing last regular close

        today = datetime.utcnow().date().isoformat()
        log = rot.compute_session_log(ticker_pct, mem)
        for row in log:
            db.upsert_theme_day(row["theme"], today, session_type,
                                row["avg_pct"], row["breadth"], row["member_count"])
        # Single shared price source for every % on the tab (heatmap + banner + watch).
        log_map = {r["theme"]: r for r in log}

        history = db.get_theme_history(days=20)
        detection = rot.detect_rotation(history, mem)
        history_regimes = rot.ended_regimes(history, mem, limit=5)

        # Reconcile the banner's OUT/IN theme %s to TODAY's shared source (log_map) so
        # they can never contradict the heatmap. The regime's persistence/cumulative
        # figures stay as computed; today's per-theme move comes from the heatmap source.
        if detection.get("state") == "active":
            for side in ("out", "in"):
                sd = detection.get(side) or {}
                fresh = []
                for th in sd.get("themes", []):
                    lm = log_map.get(th["theme"])
                    fresh.append({**th,
                                  "today_pct": round(lm["avg_pct"], 2) if lm else th.get("avg_pct"),
                                  "breadth": round(lm["breadth"], 3) if lm else th.get("breadth")})
                vals = [x["today_pct"] for x in fresh if x.get("today_pct") is not None]
                sd["themes"] = fresh
                sd["today_avg"] = round(sum(vals) / len(vals), 2) if vals else None
            _oa = (detection["out"].get("today_avg") or 0)
            _ia = (detection["in"].get("today_avg") or 0)
            detection["today_gap"] = round(_ia - _oa, 2)   # today's gap between sides

        watch_main, watch_earn = [], []
        if detection.get("state") == "active":
            in_keys = [t["theme"] for t in detection["in"]["themes"]]
            seen = set()
            for thkey in in_keys:
                for t in rot._members(mem.get(thkey, {})):
                    if t in seen:
                        continue
                    seen.add(t)
                    try:
                        pd = get_stock_price(t)
                        trust = get_trust_score_with_fallback(t, pd)
                        fund = get_fundamentals(t)
                        hist = get_stock_history(t) or {}
                        ma50 = hist.get("ma_50d") or fund.get("ma_50d")
                        g = rot.watch_gate(trust, fund.get("next_earnings_date"),
                                           pd.get("price"), ma50)
                    except Exception:
                        continue
                    row = {"ticker": t,
                           "name": pd.get("name") or fund.get("name") or t,
                           "trust": trust.get("total_score"),
                           # TODAY's move from the single shared source only — never a
                           # fallback that could be a cumulative figure (the MSFT +16.9%
                           # bug). None → the UI shows "—" for today.
                           "change_pct": ticker_pct.get(t),
                           "theme": mem.get(thkey, {}).get("name", thkey)}
                    if g["status"] == "main":
                        row.update({"extended": g["extended"],
                                    "earnings_unverified": g["earnings_unverified"]})
                        watch_main.append(row)
                    elif g["status"] == "earnings_soon":
                        row.update({"earnings_days": g["earnings_days"],
                                    "earnings_label": g["earnings_label"]})
                        watch_earn.append(row)
            watch_main.sort(key=lambda x: -(x["trust"] or 0))
            watch_main = watch_main[:4]
            watch_earn.sort(key=lambda x: x["earnings_days"])

        # Part 3 — clearest opposite stock pairs (active only).
        stock_pairs = []
        if detection.get("state") == "active":
            try:
                stock_pairs = _compute_stock_pairs(detection, ticker_pct, mem)
            except Exception as exc:
                print(f"[PULSE] pairs failed: {exc}", flush=True)

        _rotation_result = {
            "state": detection.get("state"),
            "detection": detection,
            "stock_pairs": stock_pairs,
            "session_label": session_label,
            "session_type": session_type,
            "as_of": datetime.utcnow().isoformat() + "Z",
            "data_fallback": bool(fallback),
            "premarket_coverage": round(pre_have / pre_want, 2) if pre_want else None,
            "heatmap": log,
            "watch_main": watch_main,
            "watch_earnings": watch_earn,
            "ended_regimes": history_regimes,
            "sessions_stored": db.count_theme_history_dates(),
        }
        _rotation_scan_ts = _time.monotonic()
        print(f"[PULSE] {session_label} state={detection.get('state')} "
              f"themes={len(log)} watch={len(watch_main)}", flush=True)
    except Exception as exc:
        print(f"[PULSE] refresh failed: {exc}", flush=True)
    finally:
        _rotation_lock.release()


def _run_picks_scan_background():
    """Full curated-universe scan — runs in a daemon thread, saves to DB when done."""
    global _scan_running, _scan_generation, _scan_progress_at
    with _scan_lock:
        if _scan_running:
            print("[PICKS] Scan already running — skipping duplicate start", flush=True)
            return
        _scan_generation += 1
        my_gen = _scan_generation
        _scan_running = True
        _scan_progress_at = _time.monotonic()

    # Start the Blocked list over, so a stock that is no longer disqualified drops
    # off it. /api/picks/disqualified keeps serving the persisted previous scan
    # until this one saves, so the list never goes blank mid-scan.
    with _disq_lock:
        _disq_registry.clear()

    try:
        db.set_scan_status("running", started_at=datetime.utcnow().isoformat())
        print("[PICKS BG] Background scan started", flush=True)

        portfolio = db.get_portfolio()
        watchlist = db.get_watchlist()
        user_universe = db.get_picks_universe()
        # Build ticker list with priority ordering:
        #   1. Portfolio stocks (user-owned — must always score accurately)
        #   2. Watchlist stocks (user-tracked — should score accurately)
        #   3. Custom universe additions
        #   4. Curated universe — sector-stratified: top-15 per sector in round 1,
        #      remaining stocks in round 2. Ensures all 11 GICS sectors have early
        #      representation before rate limits affect later batches.
        priority = (
            [p["ticker"] for p in portfolio]
            + [w["ticker"] for w in watchlist]
            + list(user_universe)
        )
        seen = set(priority)
        curated_tail = [t for t in _CURATED_UNIVERSE if t not in seen]

        # Sector-stratified ordering: take top 15 from each sector first (round 1)
        # so every sector gets early representation before rate limits kick in.
        # Without this, IT's 52 stocks consume the first 13 batches and late sectors
        # (Real Estate, Materials, Communication Services) almost always time out.
        # Round 2 covers the remaining stocks in original curated (sector) order.
        from collections import defaultdict as _dd
        _TOP_PER_SECTOR = 15
        _sector_groups: dict = _dd(list)
        for _t in curated_tail:
            _sector_groups[_SECTOR_MAP.get(_t, "Other")].append(_t)
        _round1: list = []
        _round2: list = []
        for _sector_tickers in _sector_groups.values():
            _round1.extend(_sector_tickers[:_TOP_PER_SECTOR])
            _round2.extend(_sector_tickers[_TOP_PER_SECTOR:])

        all_tickers = list(dict.fromkeys(priority)) + _round1 + _round2
        portfolio_tickers = {p["ticker"] for p in portfolio}

        from concurrent.futures import (ThreadPoolExecutor, wait as _wait,
                                        FIRST_COMPLETED as _FIRST_COMPLETED)
        from data.cache import flush_disk_cache

        result = []
        batch_size    = _SCAN_BATCH_SIZE
        batch_pause   = _SCAN_BATCH_PAUSE
        workers       = _SCAN_WORKERS
        batch_timeout = _SCAN_BATCH_TIMEOUT
        batches = [all_tickers[i:i + batch_size] for i in range(0, len(all_tickers), batch_size)]
        total_tickers = len(all_tickers)
        tickers_done = 0
        _n_priority = len(list(dict.fromkeys(priority)))
        print(
            f"[PICKS BG] {total_tickers} tickers: "
            f"{_n_priority} priority + {len(_round1)} round1 (sector top-15) "
            f"+ {len(_round2)} round2, in {len(batches)} batches",
            flush=True,
        )
        def _progress(done_n: int) -> None:
            """Record progress, and bail out if the watchdog has retired this scan."""
            global _scan_progress_at
            if _scan_generation != my_gen:
                raise _ScanAbandoned()
            _scan_progress_at = _time.monotonic()
            db.update_scan_progress(done_n, total_tickers)

        # Initialise progress counters so frontend can show X of Y immediately
        _progress(0)

        for batch_num, batch in enumerate(batches):
            if batch_num > 0:
                _time.sleep(batch_pause)
            # NOT `with ThreadPoolExecutor(...)`: the context manager calls
            # shutdown(wait=True) on exit, which blocks until every RUNNING future
            # returns. That made batch_timeout bound nothing — one stalled yfinance
            # call (it holds the global _YF_LIB_LOCK) froze the whole scan, and with
            # it the progress counter, which is why it sat at "60 of 481" until the
            # container restarted. shutdown(wait=False) abandons stragglers instead.
            ex = ThreadPoolExecutor(max_workers=workers)
            try:
                futures = {ex.submit(_score_one_ticker, t): t for t in batch}
                # Drain as they finish so progress advances per TICKER, not per
                # 30-ticker batch — the counter used to jump 0 → 30 → 60 and then
                # look frozen for minutes even on a healthy scan.
                deadline = _time.monotonic() + batch_timeout
                remaining = set(futures)
                while remaining:
                    left = deadline - _time.monotonic()
                    if left <= 0:
                        break
                    finished, remaining = _wait(remaining, timeout=min(left, 5),
                                                return_when=_FIRST_COMPLETED)
                    for future in finished:
                        try:
                            entry = future.result(timeout=1)
                            if entry:
                                result.append(entry)
                        except Exception:
                            pass
                    if finished:
                        tickers_done += len(finished)
                        _progress(tickers_done)
                if remaining:
                    # cancel() only stops futures that never started; the ones already
                    # running are abandoned and finish into the void. Either way they
                    # were NOT scored, so they are not counted towards tickers_done —
                    # the old code counted them, over-reporting progress.
                    n_cancelled = sum(1 for f in remaining if f.cancel())
                    print(f"[PICKS BG] Batch {batch_num+1}: {len(remaining)} unfinished "
                          f"({n_cancelled} never started, "
                          f"{len(remaining) - n_cancelled} abandoned mid-flight)", flush=True)
            finally:
                ex.shutdown(wait=False)

        flush_disk_cache()

        # A scan the watchdog retired must not publish its half-finished universe
        # over the results of the scan that replaced it.
        if _scan_generation != my_gen:
            raise _ScanAbandoned()

        # Exclude owned stocks; sort by trust score descending
        all_picks = [r for r in result if r["ticker"] not in portfolio_tickers]
        all_picks.sort(key=lambda x: (-(x["trust"]["total_score"] or 0), x["ticker"]))

        # Build per-sector top-10 (using ALL qualified picks, not just global top-15)
        sector_data: dict = {}
        for pick in all_picks:
            sector = pick.get("sector") or "Diversified"
            if sector not in sector_data:
                sector_data[sector] = []
            if len(sector_data[sector]) < 10:
                sector_data[sector].append(pick)

        # GUARD: a data-source throttle can cause mass fetch failures, yielding a tiny
        # universe. Never let such a degraded run overwrite a healthy cache — keep the
        # good one and just clear the 'running' flag. (Only guards when the OLD cache was
        # healthy, so a first/legitimately-small scan still saves.)
        try:
            _ex = db.get_picks_cache()
            _old_n = len(_json.loads(_ex["all_picks_json"])) if _ex and _ex.get("all_picks_json") else 0
        except Exception:
            _old_n = 0
        if _old_n >= 100 and len(all_picks) < 0.5 * _old_n:
            print(f"[PICKS BG] GUARD: new={len(all_picks)} << existing={_old_n} — likely a "
                  f"throttled run; keeping the existing cache, NOT overwriting.", flush=True)
            if _scan_generation != my_gen:
                raise _ScanAbandoned()
            # Say so on Smart Picks — otherwise the picks freeze with no visible sign.
            db.set_scan_note(
                f"Last scan incomplete ({len(all_picks)} of ~{_old_n} stocks scored, "
                f"likely a data-source slowdown) — showing the previous results."
            )
            db.set_scan_status("complete")
            return

        with _disq_lock:
            disq_snapshot = sorted(_disq_registry.values(),
                                   key=lambda d: (d.get("trust_score") or 0))
        db.save_picks_cache(
            all_picks_json=_json.dumps(all_picks),
            sector_json=_json.dumps(sector_data),
            tickers_scanned=len(all_tickers),
            tickers_ok=len(result),
            disq_json=_json.dumps(disq_snapshot),
        )
        print(f"[PICKS BG] Done — {len(all_picks)} picks saved to DB", flush=True)
        # Refresh every dependent scan with the fresh universe so Strategy, Elite,
        # Contracted (RPO) and Frameworks all reflect the new picks immediately.
        for _fn in (_refresh_dip_scan, _refresh_elite_scan, _refresh_rpo_scan,
                    _refresh_frameworks_scan):
            threading.Thread(target=_fn, daemon=True).start()

    except _ScanAbandoned:
        # The watchdog retired this scan and a replacement may already be running.
        # Touch no shared state on the way out — least of all the status row.
        print(f"[PICKS BG] gen {my_gen} abandoned — exiting without writing", flush=True)
    except Exception as e:
        print(f"[PICKS BG] Error: {e}", flush=True)
        if _scan_generation == my_gen:
            db.set_scan_status("error")
    finally:
        # Only clear the flag if it is still OURS. A retired scan that cleared it
        # here would hand a green light to a second concurrent scan.
        with _scan_lock:
            if _scan_generation == my_gen:
                _scan_running = False


def _maybe_auto_scan():
    """Trigger background scan if cache is empty, stale (>23h), or zombie."""
    try:
        cache = db.get_picks_cache()

        # Zombie scan: DB says "running" but no in-process thread is alive.
        # This happens when Railway kills the container mid-scan — the lock is
        # recreated fresh on restart so _scan_running is False, but the DB still
        # records "running". Detect by checking elapsed time > 30 minutes.
        if (cache and cache.get("scan_status") == "running" and not _scan_running):
            try:
                start_str = cache.get("scan_started_at") or ""
                if start_str:
                    start = datetime.fromisoformat(start_str)
                    age_min = (datetime.utcnow() - start).total_seconds() / 60
                    if age_min > 30:
                        print(f"[PICKS] Zombie scan ({age_min:.0f}m old) — resetting to idle", flush=True)
                        db.set_scan_status("idle")
                        cache = db.get_picks_cache()  # re-read after reset
            except Exception:
                pass

        stale = True
        if cache and cache.get("updated_at") and cache.get("scan_status") == "complete":
            try:
                dt = datetime.fromisoformat(cache["updated_at"])
                age_hours = (datetime.utcnow() - dt).total_seconds() / 3600
                stale = age_hours > 23
            except Exception:
                stale = True
        if stale and not _scan_running:
            # DELAY the heavy 468-ticker scan so the light warms (portfolio snapshot,
            # dip, elite, market) finish first and the app is usable within seconds —
            # otherwise this scan saturates the single backend and every request slows.
            print("[PICKS] Cache stale/empty — scheduling background scan (delayed 2m so the app warms first)", flush=True)

            def _delayed_picks_scan():
                import time as _t
                _t.sleep(120)
                _run_picks_scan_background()
            threading.Thread(target=_delayed_picks_scan, daemon=True).start()
    except Exception as e:
        print(f"[PICKS] Auto-scan trigger failed: {e}", flush=True)


_DAILY_SCAN_CHECK_SECS = 3600   # look once an hour
_PICKS_STALE_HOURS     = 23     # same rule as the startup check above
_SCAN_RETRY_HOURS      = 6      # after any attempt, wait this long before another


def _hours_since(iso: str | None) -> float | None:
    try:
        return (datetime.utcnow() - datetime.fromisoformat(iso)).total_seconds() / 3600
    except Exception:
        return None


def _daily_picks_scheduler():
    """Keep Smart Picks no more than a day old while the server stays up.

    _maybe_auto_scan() only runs at startup, so a server that ran for weeks without
    a deploy served weeks-old picks. This checks hourly and starts a scan when the
    picks are > 23h old. Weekends are skipped (all three markets are closed).
    The retry window stops a scan whose results the degraded-run GUARD rejected
    (which leaves updated_at old) from re-scanning every hour all day.
    """
    import time as _t
    while True:
        _t.sleep(_DAILY_SCAN_CHECK_SECS)
        try:
            if datetime.utcnow().weekday() >= 5:     # Sat/Sun UTC
                continue
            _clear_stalled_scan()
            if _scan_running:
                continue
            cache = db.get_picks_cache() or {}
            age = _hours_since(cache.get("updated_at"))
            if age is not None and age <= _PICKS_STALE_HOURS:
                continue
            since_attempt = _hours_since(cache.get("scan_started_at"))
            if since_attempt is not None and since_attempt < _SCAN_RETRY_HOURS:
                continue
            print(f"[PICKS] Daily check: picks {age if age is None else round(age)}h old "
                  f"— starting scan", flush=True)
            threading.Thread(target=_run_picks_scan_background, daemon=True).start()
        except Exception as e:
            print(f"[PICKS] Daily check failed: {e}", flush=True)


@app.get("/api/picks")
def picks(_u: str = Depends(get_current_user)):
    """Return pre-computed smart picks from DB cache — always instant (<100ms).
    The heavy scan runs in background; see POST /api/picks/refresh to trigger manually.
    """
    cache = db.get_picks_cache()
    if not cache or not cache.get("all_picks_json") or cache["all_picks_json"] == "[]":
        status_info = db.get_scan_status()
        return {
            "picks": [],
            "sector_picks": {},
            "updated_at": None,
            "scan_status": status_info.get("scan_status", "idle"),
            "tickers_scanned": 0,
            "tickers_ok": 0,
        }

    all_picks = _json.loads(cache["all_picks_json"])
    sector_picks = _json.loads(cache["sector_json"])

    # Sort main picks by conviction score (new multi-lens score) then trust score.
    # Cap main picks at 50 — quality over quantity.
    # Dip picks stay at 10 (separate category, not ranked by conviction).
    dips = [p for p in all_picks if p.get("is_dip")]
    mains = [p for p in all_picks if not p.get("is_dip")]
    mains.sort(key=lambda p: (
        -(p.get("conviction_lens") or {}).get("conviction_score", 0),
        -((p.get("trust") or {}).get("total_score") or 0),
    ))
    top_picks = mains[:50] + dips[:10]

    # ── LIVE PRICE OVERLAY ───────────────────────────────────────────────────
    # ── LIVE PRICE OVERLAY ───────────────────────────────────────────────────
    # The scan cache (scores, fundamentals) can be hours/days old — fine.
    # But price and daily-change shown to the user must be current.
    #
    # Strategy: non-blocking background refresh.
    #   • If _picks_live_prices is non-empty → return immediately using those
    #     prices (from a previous refresh), then kick off a background refresh
    #     if the TTL has expired.
    #   • If _picks_live_prices is completely empty (first server start ever) →
    #     do one blocking fetch so the very first load isn't all-zeros.
    #     This is rare (only on cold start with no prior data).
    #
    # Either way, the endpoint returns in <50ms on repeat calls.
    global _picks_live_prices, _picks_live_ts
    now = _time.monotonic()
    ttl_expired = (now - _picks_live_ts) > _PICKS_PRICE_TTL

    def _refresh_live_prices(tickers):
        """Fetch live prices for all pick tickers in parallel. Runs in background."""
        from concurrent.futures import ThreadPoolExecutor, as_completed as _asc
        new_prices: dict = {}
        with ThreadPoolExecutor(max_workers=min(20, len(tickers))) as ex:
            futs = {ex.submit(get_stock_price, t): t for t in tickers}
            for fut in _asc(futs):
                t = futs[fut]
                try:
                    pd = fut.result()
                    if pd and pd.get("price"):
                        new_prices[t] = {
                            "price":      pd["price"],
                            "change_pct": float(pd.get("change_pct") or 0),
                        }
                except Exception:
                    pass
        if new_prices:
            global _picks_live_prices, _picks_live_ts
            _picks_live_prices = new_prices
            _picks_live_ts = _time.monotonic()

    all_tickers = list({p["ticker"] for p in top_picks})

    if not _picks_live_prices:
        # Cold start: block once so the first response has real prices
        _refresh_live_prices(all_tickers)
    elif ttl_expired:
        # TTL expired: return stale prices now, refresh in background
        threading.Thread(target=_refresh_live_prices, args=(all_tickers,), daemon=True).start()

    # Apply live prices (may still be scan-cache prices on the very first cold start
    # if the blocking refresh above failed for every ticker — extremely rare)
    def _apply_live(pick_list):
        for p in pick_list:
            live = _picks_live_prices.get(p["ticker"])
            if live and live.get("price"):
                live_chg = float(live.get("change_pct") or 0)
                p["price"]      = live["price"]
                p["change_pct"] = live_chg

                # ── Verdict prose drift check ──────────────────────────────
                # The compact row now shows live_chg (current market price).
                # The verdict text was written by Claude at scan time and may
                # mention a different daily % figure. If the daily move has
                # shifted more than 0.5pp since generation, null out only the
                # prose text fields so the two numbers cannot contradict.
                # Recommendation, confidence_pct, and time_horizon are
                # structural fields — they stay because they don't embed a
                # specific daily % figure.
                v = p.get("verdict") or {}
                at_gen = v.get("_change_pct_at_generation")
                if at_gen is not None and abs(live_chg - float(at_gen)) > 0.5:
                    p["verdict"] = {
                        **v,
                        "verdict":               None,
                        "key_risk":              None,
                        "stop_loss_explanation": None,
                        "_drift_suppressed":     True,
                    }

    _apply_live(top_picks)
    for sector_list in sector_picks.values():
        _apply_live(sector_list)

    return {
        "picks":           top_picks,
        "sector_picks":    sector_picks,
        "updated_at":      cache.get("updated_at"),
        "scan_status":     cache.get("scan_status", "complete"),
        "tickers_scanned": cache.get("tickers_scanned", 0),
        "tickers_ok":      cache.get("tickers_ok", 0),
        "scan_note":       cache.get("last_scan_note"),
    }


@app.post("/api/picks/refresh")
def refresh_picks(_u: str = Depends(get_current_user)):
    """Trigger a background re-scan of the full universe. Non-blocking — returns immediately."""
    _clear_stalled_scan()   # a wedged scan must not block a manual retry forever
    if _scan_running:
        return {"status": "already_running", "message": "Scan already in progress"}
    threading.Thread(target=_run_picks_scan_background, daemon=True).start()
    return {"status": "scan_started", "message": "Background scan started"}


@app.get("/api/picks/status")
def picks_scan_status(_u: str = Depends(get_current_user)):
    """Return current scan status (idle | running | complete | error) + metadata."""
    # The frontend polls this every 15s while Smart Picks is open, so a wedged scan
    # is noticed and retired within a poll of crossing the stall threshold.
    _clear_stalled_scan()
    status = db.get_scan_status()
    return {
        "scan_status": status.get("scan_status", "idle"),
        "scan_started_at": status.get("scan_started_at"),
        "scan_completed_at": status.get("scan_completed_at"),
        "tickers_scanned": status.get("tickers_scanned", 0),
        "tickers_ok": status.get("tickers_ok", 0),
        "progress_current": status.get("progress_current", 0),
        "progress_total": status.get("progress_total", 0),
        "updated_at": status.get("updated_at"),
        "is_running": _scan_running,
    }


@app.get("/api/picks/sector/{sector}")
def picks_by_sector(sector: str, _u: str = Depends(get_current_user)):
    """Return top-10 picks for a specific GICS sector from cache."""
    cache = db.get_picks_cache()
    if not cache or not cache.get("sector_json") or cache["sector_json"] == "{}":
        return {"picks": [], "sector": sector, "scan_status": "idle"}
    sector_data = _json.loads(cache["sector_json"])
    sector_picks = sector_data.get(sector, [])
    return {
        "picks": sector_picks,
        "sector": sector,
        "count": len(sector_picks),
        "updated_at": cache.get("updated_at"),
    }


@app.get("/api/picks/disqualified")
def picks_disqualified(_u: str = Depends(get_current_user)):
    """Auto-disqualified stocks, served from the last universe scan.

    This used to re-score all ~480 tickers sequentially on every request — minutes
    of work, and it ran on EVERY app load (App.jsx calls getDisqualified on mount).
    The Yahoo 429s it provoked were competing with the background picks scan for the
    same rate limit, so opening the app actively slowed the scan down.

    The scan is the only pass that scores the whole universe, so it now records what
    it disqualifies (_record_disqualified) and this just reads that back:
      • disq_json  — the last completed scan, durable across restarts
      • _disq_registry — this process's live finds, so a scan in flight shows up
    The union keeps the previous scan's list visible while a new one is running.
    """
    merged: dict[str, dict] = {}
    try:
        cache = db.get_picks_cache()
        for rec in _json.loads((cache or {}).get("disq_json") or "[]"):
            merged[rec["ticker"]] = rec
    except Exception:
        pass
    with _disq_lock:
        merged.update(_disq_registry)

    if not merged:
        # Nothing scanned yet (fresh deploy, or the first scan is still running).
        # Score the user's OWN stocks only — a couple of dozen, nearly all already
        # in the price/trust cache — so the stocks they actually hold show up now
        # instead of after a 20-minute scan. Never the full universe: that is the
        # request-time rescan this endpoint was built to stop doing.
        try:
            own = list(dict.fromkeys(
                [p["ticker"] for p in db.get_portfolio()]
                + [w["ticker"] for w in db.get_watchlist()]
            ))[:40]
            for ticker in own:
                price_data = get_stock_price(ticker)
                trust = get_trust_score_with_fallback(ticker, price_data)
                if trust.get("auto_disqualified"):
                    _record_disqualified(ticker, price_data, trust)
                    merged[ticker] = _disq_registry[ticker]
        except Exception as e:
            print(f"[picks] disqualified fallback failed: {e}", flush=True)

    return sorted(merged.values(), key=lambda d: (d.get("trust_score") or 0))


# ── PICKS UNIVERSE (user-curated) ─────────────────────────────────────────────

class PicksUniverseRequest(BaseModel):
    ticker: str


@app.get("/api/picks/universe")
def get_picks_universe(_u: str = Depends(get_current_user)):
    return db.get_picks_universe()


@app.post("/api/picks/universe")
def add_picks_universe(req: PicksUniverseRequest, _owner: str = Depends(require_owner)):
    ticker = req.ticker.upper()
    price_data = get_stock_price(ticker)
    market = _detect_market(ticker)
    from data.markets import KNOWN_CURRENCIES, detect_currency
    _price_ccy = (price_data.get("currency") or "").upper()
    currency = _price_ccy if _price_ccy in KNOWN_CURRENCIES else detect_currency(ticker)
    db.upsert_stock(ticker, name=price_data.get("name"), market=market, currency=currency)
    db.add_picks_universe(ticker)
    from data.cache import cache_set as cs
    cs("picks:result", None)  # Invalidate picks cache
    return {"status": "added", "ticker": ticker}


@app.delete("/api/picks/universe/{ticker}")
def remove_picks_universe(ticker: str, _owner: str = Depends(require_owner)):
    db.remove_picks_universe(ticker.upper())
    from data.cache import cache_set as cs
    cs("picks:result", None)  # Invalidate picks cache
    return {"status": "removed"}


# ── PRICE ALERTS ─────────────────────────────────────────────────────────────

class PriceAlertRequest(BaseModel):
    ticker: str
    alert_type: str          # "price_below","price_above","entry_zone","trust_drop","auto_disq"
    threshold: Optional[float] = None
    entry_low: Optional[float] = None
    entry_high: Optional[float] = None
    alert_name: Optional[str] = None


class PriceAlertToggle(BaseModel):
    is_active: bool


@app.get("/api/price-alerts")
def get_price_alerts_endpoint(ticker: Optional[str] = None, user_id: str = Depends(get_current_user)):
    return db.get_price_alerts(ticker=ticker, user_id=user_id)


@app.post("/api/price-alerts")
def create_price_alert_endpoint(req: PriceAlertRequest, user_id: str = Depends(get_current_user)):
    alert_id = db.create_price_alert(
        ticker=req.ticker.upper(),
        alert_type=req.alert_type,
        threshold=req.threshold,
        entry_low=req.entry_low,
        entry_high=req.entry_high,
        alert_name=req.alert_name,
        user_id=user_id,
    )
    return {"status": "created", "id": alert_id}


@app.delete("/api/price-alerts/{alert_id}")
def delete_price_alert_endpoint(alert_id: int, user_id: str = Depends(get_current_user)):
    db.delete_price_alert(alert_id, user_id=user_id)
    return {"status": "deleted"}


@app.put("/api/price-alerts/{alert_id}")
def toggle_price_alert_endpoint(alert_id: int, req: PriceAlertToggle, user_id: str = Depends(get_current_user)):
    db.toggle_price_alert(alert_id, req.is_active, user_id=user_id)
    return {"status": "updated"}


def _check_price_alerts(ticker: str, current_price: float,
                        trust_score, auto_disq: bool) -> None:
    """Check active price alerts for a ticker and fire in-app notifications when triggered.
    Called after every price/trust refresh in tracker.py.
    Every alert only fires if the associated stock's display_score is not suppressed —
    we won't alert on data we don't trust (Real Money Test).
    """
    try:
        alerts = db.get_price_alerts(ticker=ticker)
        for a in alerts:
            if not a.get("is_active"):
                continue
            atype = a.get("alert_type", "")
            price = float(current_price or 0)
            triggered = False
            msg = ""

            if atype == "price_below":
                threshold = float(a.get("threshold") or 0)
                if threshold > 0 and price <= threshold and price > 0:
                    triggered = True
                    msg = f"{ticker} hit your price alert: ${price:.2f} (target: below ${threshold:.2f})"

            elif atype == "price_above":
                threshold = float(a.get("threshold") or 0)
                if threshold > 0 and price >= threshold and price > 0:
                    triggered = True
                    msg = f"{ticker} hit your price alert: ${price:.2f} (target: above ${threshold:.2f})"

            elif atype == "entry_zone":
                lo = float(a.get("entry_low") or 0)
                hi = float(a.get("entry_high") or 0)
                if lo > 0 and hi > 0 and lo <= price <= hi:
                    triggered = True
                    msg = f"{ticker} entered your entry zone ${lo:.2f}–${hi:.2f} — currently ${price:.2f}"

            elif atype == "trust_drop":
                threshold = float(a.get("threshold") or 50)
                score = int(trust_score or 0)
                if score > 0 and score <= threshold:
                    triggered = True
                    msg = f"{ticker} trust score dropped to {score}/100 — below your alert threshold of {int(threshold)}"

            elif atype == "auto_disq":
                if auto_disq:
                    triggered = True
                    msg = f"{ticker} has been auto-disqualified — review position immediately"

            if triggered:
                db.mark_price_alert_triggered(a["id"])
                db.create_alert(ticker, "price_alert", msg)
    except Exception:
        pass  # Never crash portfolio/watchlist load due to alert check failure


# ── ACCURACY ──────────────────────────────────────────────────────────────────

@app.get("/api/accuracy")
def accuracy(_u: str = Depends(get_current_user)):
    return db.get_signal_accuracy(days=90)


# ── VERIFICATION AUDIT LOG ─────────────────────────────────────────────────────

@app.get("/api/verification/log")
def verification_log(limit: int = 100, _u: str = Depends(get_current_user)):
    """
    Returns the most-recent verification decisions (newest first).
    Each entry shows which checks passed/failed and why an output was
    suppressed or downgraded.  Use this to audit the Real Money Test.
    """
    return get_verification_log(limit=min(limit, 500))


@app.get("/api/verification/summary")
def verification_summary(_u: str = Depends(get_current_user)):
    """Aggregate stats on verification decisions since last restart."""
    log = get_verification_log(limit=500)
    total      = len(log)
    suppressed = sum(1 for e in log if e.get("confidence") == "SUPPRESSED")
    medium     = sum(1 for e in log if e.get("confidence") == "MEDIUM")
    high       = sum(1 for e in log if e.get("confidence") == "HIGH")
    by_type: dict = {}
    for e in log:
        t = e.get("output_type", "unknown")
        by_type[t] = by_type.get(t, 0) + 1
    return {
        "total_decisions": total,
        "high": high,
        "medium": medium,
        "suppressed": suppressed,
        "suppression_rate_pct": round(suppressed / total * 100, 1) if total else 0,
        "by_output_type": by_type,
        # Why suppression happened, not just how often. T2 (verdict cites no
        # figure) is the rule an AI model swap moves most, so its rate is the
        # regression signal to watch after changing provider or prompt.
        "by_suppression_reason": _by_reason(log),
        "ai_text": _ai_text_pass_rate(log),
    }


def _by_reason(log: list) -> dict:
    """Counts grouped by reason CODE, not by message.

    Reasons embed specifics ("P2_score_below_threshold: score=56 (need >=60)"),
    so keying on the raw string yields one bucket per stock and aggregates
    nothing. Split on the first colon to recover the code. Full messages remain
    available on /api/verification/log.
    """
    out: dict = {}
    for e in log:
        r = e.get("suppression_reason")
        if not r:
            continue
        code = str(r).split(":", 1)[0].strip()
        out[code] = out.get(code, 0) + 1
    return dict(sorted(out.items(), key=lambda kv: -kv[1]))


def _ai_text_pass_rate(log: list) -> dict:
    """Pass rate for AI-written text (verdict / full_analysis / strategy).

    This is the number that used to require hand-sampling a few tickers locally:
    approvals were never logged, so the rate had no denominator. It is now
    derived from real traffic since the last restart — check it after any model
    or prompt change instead of re-running a local sample.
    """
    rows = [e for e in log if e.get("output_type") in
            ("verdict", "full_analysis", "strategy", "watchlist_signal")]
    total = len(rows)
    if not total:
        return {"total": 0, "note": "no AI text verified since restart"}
    suppressed = sum(1 for e in rows if e.get("confidence") == "SUPPRESSED")
    no_figure  = sum(1 for e in rows
                     if e.get("suppression_reason") == "T2_no_numbers_no_specifics")
    return {
        "total": total,
        "passed": total - suppressed,
        "suppressed": suppressed,
        "pass_rate_pct": round((total - suppressed) / total * 100, 1),
        "t2_no_figure": no_figure,
        "t2_failure_rate_pct": round(no_figure / total * 100, 1),
    }


# ── STRATEGY ─────────────────────────────────────────────────────────────────

@app.get("/api/strategy")
def strategy(user_id: str = Depends(get_current_user)):
    """Strategy situations — returns metadata instantly (NO AI calls).
    Playbooks are fetched on-demand via /api/strategy/{ticker}/playbook.
    This endpoint typically returns in <500ms.
    """
    market_data = get_market_data()
    portfolio_data = _portfolio_for(user_id)
    watchlist_data = _watchlist_for(user_id)

    my_stocks = []
    for pos in portfolio_data.get("positions", []):
        sit = _detect_situation(pos, market_data)
        my_stocks.append({
            "ticker": pos["ticker"],
            "flag": _get_flag(pos.get("market", "US")),
            "situation_type": sit["situation_type"],
            "label": sit["label"],
            "icon": sit["icon"],
            "action": sit["action"],
            "color": sit["color"],
            "summary": sit["summary"],
            "priority": sit["priority"],
            "playbook": None,
            # Full context — used by playbook endpoint + frontend display
            "name": pos.get("name", pos["ticker"]),
            "current_price": pos.get("current_price", 0),
            "change_pct": pos.get("change_pct", 0),
            "pnl_pct": pos.get("pnl_pct", 0),
            "pnl_sek": pos.get("pnl_sek", 0),
            "shares": pos.get("shares"),
            "buy_price": pos.get("buy_price"),
            "trust_score": pos.get("trust_score", 50),
            "display_score": pos.get("display_score"),
            "display_grade": pos.get("display_grade", ""),
            "grade": pos.get("grade", ""),
            "is_speculative": pos.get("is_speculative", False),
            "auto_disqualified": pos.get("auto_disqualified", False),
            "disqualify_reason": pos.get("disqualify_reason"),
            "analyst_buy": pos.get("analyst_buy", 0),
            "analyst_hold": pos.get("analyst_hold", 0),
            "analyst_sell": pos.get("analyst_sell", 0),
            "situation_label": pos.get("situation_label"),
            "situation_note": pos.get("situation_note"),
        })

    wl_situations = []
    for item in watchlist_data:
        sit = _detect_wl_situation(item, market_data)
        wl_situations.append({
            "ticker": item["ticker"],
            "flag": _get_flag(item.get("market", "US")),
            "situation_type": sit["situation_type"],
            "label": sit["label"],
            "icon": sit["icon"],
            "action": sit["action"],
            "color": sit["color"],
            "summary": sit["summary"],
            "priority": sit["priority"],
            "playbook": None,
            "name": item.get("name", item["ticker"]),
            "current_price": item.get("current_price", 0),
            "change_pct": item.get("change_pct", 0),
            "trust_score": item.get("trust_score", 50),
            "display_score": item.get("display_score"),
            "display_grade": item.get("display_grade", ""),
            "grade": item.get("grade", ""),
            "is_speculative": item.get("is_speculative", False),
            "analyst_buy": item.get("analyst_buy", 0),
            "analyst_hold": item.get("analyst_hold", 0),
            "analyst_sell": item.get("analyst_sell", 0),
            "situation_label": item.get("situation_label"),
            "situation_note": item.get("situation_note"),
        })

    my_stocks.sort(key=lambda x: x["priority"])
    wl_situations.sort(key=lambda x: x["priority"])

    # Populate smart_picks from DB-backed picks cache — survives Railway restarts.
    _picks_cache = db.get_picks_cache()
    _all = _json.loads(_picks_cache["all_picks_json"]) if _picks_cache and _picks_cache.get("all_picks_json") else []
    _dips = [p for p in _all if p.get("is_dip")]
    _mains = [p for p in _all if not p.get("is_dip")]
    cached_picks = _mains[:100] + _dips[:10]  # Same cap as /api/picks

    # Use the same live price overlay populated by /api/picks (90s TTL).
    # If /api/picks was called recently _picks_live_prices is already warm.
    for pick in cached_picks:
        _lv = _picks_live_prices.get(pick["ticker"])
        if _lv and _lv.get("price"):
            pick["price"]      = _lv["price"]
            pick["change_pct"] = _lv["change_pct"]

    # ── Smart Picks strategy — single-source-of-truth thresholds ──────────
    # Entry threshold: trust ≥ 75 (Strong grade).  Stocks 70-74 are worth
    # watching but NOT "Ready to Buy".  A daily drop > 8% is a safety
    # override regardless of score — wait for stabilisation.
    # This matches the same ≥75 threshold used by _detect_wl_situation and
    # verify_watchlist_signal so all three UI surfaces stay consistent.
    smart_picks_strat = []
    for pick in cached_picks:
        t = pick.get("trust", {})
        score = t.get("total_score") or 0
        grade = t.get("grade", "")
        auto_disq = t.get("auto_disqualified", False)
        change_pct = float(pick.get("change_pct") or 0)

        # Auto-disqualified stocks are never entry candidates
        if auto_disq:
            continue

        # Stocks below trust 70 are not in the smart picks universe
        if score < 70:
            continue

        # Safety override: catastrophic drop today (>8%) — not an entry
        if change_pct <= -8.0:
            situation_type = "watching"
            label = "Watch — Major Drop"
            icon = "⚠️"
            action = "WAIT"
            color = "var(--amber)"
            summary = (f"{grade} · {score}/100 — Down {abs(change_pct):.1f}% today. "
                       "Wait for price to stabilise before entering.")
            priority = 3

        elif score >= 75:
            # Meets entry threshold → truly ready
            situation_type = "ready_to_buy"
            label = "Ready to Buy"
            icon = "🟢"
            action = "BUY" if score >= 80 else "WATCH"
            color = "var(--emerald)"
            summary = f"{grade} · {score}/100 — fundamentals meet the ≥75 entry threshold."
            priority = 2

        else:
            # trust 70-74: good stock, close to but not yet at the entry threshold.
            # Surface HOW close (gap to 75) so 74 reads differently from 70.
            gap = 75 - score
            situation_type = "watching"
            label = "Still Watching"
            icon = "👁"
            action = "WAIT"
            color = "var(--indigo)"
            summary = (f"{grade} · {score}/100 — close, only {gap} point"
                       f"{'s' if gap != 1 else ''} below the 75 entry threshold. "
                       "Continue monitoring.")
            priority = 3

        smart_picks_strat.append({
            "ticker": pick["ticker"],
            "flag": _get_flag(_detect_market(pick["ticker"])),
            "situation_type": situation_type,
            "label": label,
            "icon": icon,
            "action": action,
            "color": color,
            "summary": summary,
            "priority": priority,
            "playbook": None,
            "name": pick.get("name", pick["ticker"]),
            "current_price": pick.get("price", 0),
            "change_pct": change_pct,
            "trust_score": score,
            "grade": grade,
            "business_score": t.get("business_score", 0),
            "smart_money_score": t.get("smart_money_score", 0),
            "momentum_score": t.get("momentum_score", 0),
            "is_speculative": t.get("is_speculative", False),
            "analyst_buy": t.get("analyst_buy", 0),
            "analyst_hold": t.get("analyst_hold", 0),
            "analyst_sell": t.get("analyst_sell", 0),
            "situation_label": t.get("situation_label"),
            "situation_note": t.get("situation_note"),
            "sector": pick.get("sector", ""),
            # Price trend context — shows 6M/1Y return so the user can see
            # whether the stock is in a long-term uptrend or correction.
            # The trust score measures business quality, not price trend.
            # These fields let the UI surface that distinction honestly.
            "h6m_change": float(pick.get("h6m_change") or 0),
            "h1y_change": float(pick.get("h1y_change") or 0),
        })

    # ── DIP BUYS — serve from background cache (refreshed every 90s)
    # run_dip_scan() is slow (18+ sequential fetches); never run it on the
    # hot path. _refresh_dip_scan() runs in background and updates the cache.
    if _time.monotonic() - _dip_scan_ts > _DIP_SCAN_TTL:
        threading.Thread(target=_refresh_dip_scan, daemon=True).start()
    if _time.monotonic() - _shock_scan_ts > _SHOCK_SCAN_TTL:
        threading.Thread(target=_refresh_shock_scan, daemon=True).start()
    # Warm the Pulse rotation scan when Strategy opens (served via /api/rotation).
    if _time.monotonic() - _rotation_scan_ts > _ROTATION_SCAN_TTL:
        threading.Thread(target=_refresh_rotation_scan, daemon=True).start()
    dip_candidates = list(_dip_scan_result)  # snapshot

    dip_buys = []
    for d in dip_candidates:
        # Honour the single-source-of-truth dip verdict: a -8% daily drop or a
        # correlated-selloff (unwind) forces WATCH — never BUY — on this surface.
        _capped = d.get("safety_capped") or d.get("unwind")
        _action = "WATCH" if _capped else d.get("dip_rec", "BUY")
        _color  = "var(--rose)" if d.get("unwind") else ("var(--amber)" if _capped else "var(--amber)")
        _summary = d.get("safety_note") or d.get("evidence", "")
        dip_buys.append({
            "ticker": d["ticker"],
            "flag": d.get("flag", "🇺🇸"),
            "situation_type": "dip_buy",
            "label": ("Suspended — Unwind" if d.get("unwind")
                      else "Watch — Major Drop" if _capped
                      else d.get("label", "Quality Pullback")),
            "icon": ("⚠️" if _capped else d.get("icon", "📉")),
            "action": _action,
            "color": _color,
            "summary": _summary,
            # Part 1/2 + Tier 4b passthrough
            "dip_rec": d.get("dip_rec", "BUY"),
            "dip_pct": d.get("dip_pct"),
            "dip_window": d.get("dip_window"),
            "safety_capped": bool(d.get("safety_capped")),
            "safety_note": d.get("safety_note"),
            "unwind": bool(d.get("unwind")),
            "unwind_theme": d.get("unwind_theme"),
            "unwind_theme_name": d.get("unwind_theme_name"),
            "scores_frozen": bool(d.get("scores_frozen")),
            "frozen_score": d.get("frozen_score"),
            "priority": 0 if d.get("on_watchlist") or d.get("is_smart_pick") else 1,
            "playbook": None,
            "name": d.get("name", d["ticker"]),
            "current_price": d.get("price", 0),
            "change_pct": d.get("change_pct", 0),
            "trust_score": d.get("trust_score", 0),
            "grade": d.get("grade", ""),
            "dip_tier": d.get("dip_tier", ""),
            "quality_score": d.get("quality_score", 0),
            "filter_results": d.get("filter_results", {}),
            "filters_passed": d.get("filters_passed", 0),
            "filters_unknown": d.get("filters_unknown", 0),
            "evidence": d.get("evidence", ""),
            "week_change": d.get("week_change", 0),
            "ma200": d.get("ma200"),
            "ma50": d.get("ma50"),
            "rsi": d.get("rsi"),
            "pct_above_ma200": d.get("pct_above_ma200"),
            "analyst_target": d.get("analyst_target"),
            "analyst_buy_pct": d.get("analyst_buy_pct"),
            "analyst_count": d.get("analyst_count"),
            "conv_ratio": d.get("conv_ratio"),
            "days_to_earnings": d.get("days_to_earnings"),
            "sector": d.get("sector", ""),
            "on_watchlist": d.get("on_watchlist", False),
            "is_smart_pick": d.get("is_smart_pick", False),
            "scanned_at": d.get("scanned_at", ""),
        })

    # Sort: watchlist/smart-pick overlap first, then by quality score desc
    dip_buys.sort(key=lambda x: (x["priority"], -x.get("quality_score", 0)))

    total = len(my_stocks) + len(wl_situations) + len(smart_picks_strat) + len(dip_buys)

    return {
        "total_situations": total,
        "my_stocks": my_stocks,
        "watchlist": wl_situations,
        "smart_picks": smart_picks_strat,
        "dip_buys": dip_buys,
        # Tier 4b — one Unwind banner per theme in a correlated selloff.
        "unwind_themes": list(_dip_unwind),
        "sector_shocks": list(_dip_shocks),
    }


@app.get("/api/rotation")
def rotation(user_id: str = Depends(get_current_user)):
    """Pulse — Sector Rotation. Served from the background rotation scan cache;
    lazily refreshed (5-min TTL) so it never blocks the request."""
    if _time.monotonic() - _rotation_scan_ts > _ROTATION_SCAN_TTL:
        threading.Thread(target=_refresh_rotation_scan, daemon=True).start()
    return dict(_rotation_result)


class PlaybookRequest(BaseModel):
    situation_type: str
    # Stock data snapshot to give AI context
    current_price: Optional[float] = None
    change_pct: Optional[float] = None
    trust_score: Optional[int] = None
    grade: Optional[str] = None
    business_score: Optional[int] = None
    smart_money_score: Optional[int] = None
    momentum_score: Optional[int] = None
    pnl_pct: Optional[float] = None
    pnl_sek: Optional[float] = None
    shares: Optional[float] = None
    buy_price: Optional[float] = None
    name: Optional[str] = None
    is_speculative: Optional[bool] = False


@app.post("/api/strategy/{ticker}/playbook")
def strategy_playbook(ticker: str, req: PlaybookRequest, _u: str = Depends(get_current_user)):
    """Generate AI playbook for a specific stock situation — on-demand, cached 2hrs.
    Called when user taps a Strategy card. Enriches AI with news, analyst,
    insider data, and fundamentals.
    """
    ticker = ticker.upper()
    market_data = get_market_data()

    # All data fetched from cache (already populated by portfolio/watchlist load)
    fundamentals = get_fundamentals(ticker)
    analyst = get_analyst_data(ticker)
    insider = get_insider_data(ticker)
    news = get_news(ticker, days=7)

    # Build stock_data dict from request + cached data
    stock_data = {
        "ticker": ticker,
        "name": req.name or ticker,
        "current_price": req.current_price or 0,
        "change_pct": req.change_pct or 0,
        "trust_score": req.trust_score or 50,
        "grade": req.grade or "Moderate",
        "business_score": req.business_score or 0,
        "smart_money_score": req.smart_money_score or 0,
        "momentum_score": req.momentum_score or 0,
        "pnl_pct": req.pnl_pct,
        "pnl_sek": req.pnl_sek,
        "shares": req.shares,
        "buy_price": req.buy_price,
        "is_speculative": req.is_speculative or False,
    }

    playbook = generate_strategy_playbook(
        situation_type=req.situation_type,
        ticker=ticker,
        stock_data=stock_data,
        market_data=market_data,
        fundamentals=fundamentals,
        analyst=analyst,
        insider=insider,
        news=news,
    )
    return {"ticker": ticker, "playbook": playbook}


# ── DIP BUYS (standalone) ────────────────────────────────────────────────────

@app.get("/api/dips")
def get_dips(user_id: str = Depends(get_current_user)):
    """Standalone Quality Pullback endpoint — top 15 dip-buy setups from
    the 28-filter stack. Data sourced from picks cache (no extra API calls).
    Returns full filter_results so the frontend can display evidence per filter.
    """
    market_data = get_market_data()
    portfolio_data = _portfolio_for(user_id)
    watchlist_data = _watchlist_for(user_id)

    _picks_cache = db.get_picks_cache()
    _all_picks = _json.loads(_picks_cache["all_picks_json"]) if _picks_cache and _picks_cache.get("all_picks_json") else []
    _mains_only = [p for p in _all_picks if not p.get("is_dip")]
    cached = _mains_only[:100]
    for pick in cached:
        _lv = _picks_live_prices.get(pick["ticker"])
        if _lv and _lv.get("price"):
            pick["price"]      = _lv["price"]
            pick["change_pct"] = _lv["change_pct"]

    # Serve from background cache — same as /api/strategy
    if _time.monotonic() - _dip_scan_ts > _DIP_SCAN_TTL:
        threading.Thread(target=_refresh_dip_scan, daemon=True).start()
    if _time.monotonic() - _shock_scan_ts > _SHOCK_SCAN_TTL:
        threading.Thread(target=_refresh_shock_scan, daemon=True).start()
    dip_candidates = list(_dip_scan_result)

    _PRIVATE = {"_watchlist_boost", "_pick_boost", "sector_concentrated"}
    clean_dips = [{k: v for k, v in d.items() if k not in _PRIVATE} for d in dip_candidates]

    return {
        "dips": clean_dips,
        "total": len(clean_dips),
        "universe_size": len(cached),
        "scanned_at": clean_dips[0].get("scanned_at", "") if clean_dips else "",
        # Tier 4b — themes in a correlated selloff. Frontend renders one Unwind
        # banner per theme and forces WATCH on the affected stocks.
        "unwind_themes": list(_dip_unwind),
        "sector_shocks": list(_dip_shocks),
    }


@app.get("/api/elite")
def get_elite(user_id: str = Depends(get_current_user)):
    """Elite / Must-Own — highest-conviction stocks (excellent across every
    dimension), grouped by sector. Served from a 5-min background cache."""
    if _time.monotonic() - _elite_scan_ts > _ELITE_SCAN_TTL:
        threading.Thread(target=_refresh_elite_scan, daemon=True).start()
    sectors = list(_elite_scan_result)
    return {
        "sectors": sectors,
        "total": sum(len(s["stocks"]) for s in sectors),
        "sector_count": len(sectors),
        "scanned_at": _elite_scan_result[0]["stocks"][0].get("scanned_at", "")
                       if sectors and sectors[0].get("stocks") else "",
    }


@app.get("/api/contracted-revenue")
def contracted_revenue(user_id: str = Depends(get_current_user)):
    """Screen: contracted future revenue (RPO from SEC EDGAR) ÷ market cap, ranked
    descending. A screening metric — NOT a return forecast. US + SEC-filing ADRs only;
    Indian order book / ARR shown as not-available. Served from a ~6h background cache."""
    if _time.monotonic() - _rpo_scan_ts > _RPO_SCAN_TTL:
        threading.Thread(target=_refresh_rpo_scan, daemon=True).start()
    return dict(_rpo_scan_result)


# ── INVESTMENT FRAMEWORKS (GARP · F-Score · Rule of 40 · Altman Z) ────────────
# Analysis LENSES only — additive, never feed the recommendation engine.
_frameworks_scan: dict = {}
_frameworks_ts: float  = 0.0
_FRAMEWORKS_TTL        = 6 * 3600   # statement data is slow; refresh every 6h


def _refresh_frameworks_scan() -> None:
    """Compute all four frameworks across the top picks universe → ranked lists."""
    global _frameworks_scan, _frameworks_ts
    try:
        from intelligence.frameworks import compute_frameworks

        _pc = db.get_picks_cache()
        _all = _json.loads(_pc["all_picks_json"]) if _pc and _pc.get("all_picks_json") else []
        mains = [p for p in _all if not p.get("is_dip")]
        mains.sort(key=lambda p: -(p.get("trust", {}).get("total_score") or 0))
        universe = mains[:40]

        garp, fscore, r40, distress = [], [], [], []
        for p in universe:
            t = p["ticker"]
            try:
                fw = compute_frameworks(t)
            except Exception:
                continue
            trust = p.get("trust", {}) or {}
            base = {"ticker": t, "name": p.get("name", t),
                    "sector": fw.get("sector") or p.get("sector"),
                    "region": _detect_market(t),
                    "trust": trust.get("total_score"), "grade": trust.get("grade")}
            by = {f["key"]: f for f in fw.get("frameworks", [])}
            g = by.get("garp", {})
            if g.get("status") == "ok":
                garp.append({**base, "value": g["value"], "label": g["label"], "verdict": g.get("verdict")})
            fs = by.get("f_score", {})
            if fs.get("status") == "ok":
                fscore.append({**base, "value": fs["value"], "label": fs["label"], "verdict": fs.get("verdict")})
            ro = by.get("rule_of_40", {})
            if ro.get("status") == "ok":
                r40.append({**base, "value": ro["value"], "label": ro["label"], "verdict": ro.get("verdict")})
            az = by.get("altman_z", {})
            if az.get("status") == "ok" and az.get("verdict") == "DISTRESS":
                distress.append({**base, "value": az["value"], "label": az["label"]})

        garp.sort(key=lambda x: x["value"])          # PEG ascending (cheapest first)
        fscore.sort(key=lambda x: -x["value"])       # highest F-Score first
        r40.sort(key=lambda x: -x["value"])          # highest Rule-of-40 score first
        distress.sort(key=lambda x: x["value"])      # lowest (riskiest) Z first

        _frameworks_scan = {
            "garp": garp, "f_score": fscore, "rule_of_40": r40, "altman_distress": distress,
            "counts": {"garp": len(garp), "f_score": len(fscore),
                       "rule_of_40": len(r40), "altman_distress": len(distress)},
            "as_of": datetime.utcnow().isoformat() + "Z",
        }
        _frameworks_ts = _time.monotonic()
        try:
            db.set_config("frameworks_scan", _json.dumps(_frameworks_scan))
        except Exception as exc:
            print(f"[FRAMEWORKS] persist failed: {exc}", flush=True)
        print(f"[FRAMEWORKS] garp={len(garp)} fscore={len(fscore)} r40={len(r40)} "
              f"distress={len(distress)}", flush=True)
    except Exception as exc:
        print(f"[FRAMEWORKS] refresh failed: {exc}", flush=True)


def _load_frameworks_snapshot() -> None:
    """Load the persisted frameworks scan on startup so the tab is populated instantly
    after a restart; anchor the 6h TTL to the stored 'as_of' age."""
    global _frameworks_scan, _frameworks_ts
    try:
        raw = db.get_config("frameworks_scan")
        if not raw:
            return
        res = _json.loads(raw)
        if not res.get("counts"):
            return
        age = 0.0
        try:
            dt = datetime.fromisoformat((res.get("as_of") or "").replace("Z", ""))
            age = max(0.0, (datetime.utcnow() - dt).total_seconds())
        except Exception:
            age = 0.0
        _frameworks_scan = res
        _frameworks_ts = _time.monotonic() - age
        print(f"[FRAMEWORKS] loaded persisted snapshot — counts={res.get('counts')}, "
              f"age {age/3600:.1f}h", flush=True)
    except Exception as exc:
        print(f"[FRAMEWORKS] snapshot load failed: {exc}", flush=True)


@app.get("/api/frameworks")
def frameworks_all(user_id: str = Depends(get_current_user)):
    """Ranked framework lists for the Strategy → Frameworks tab (6h cache)."""
    if _time.monotonic() - _frameworks_ts > _FRAMEWORKS_TTL:
        threading.Thread(target=_refresh_frameworks_scan, daemon=True).start()
    return {**_frameworks_scan, "ready": bool(_frameworks_scan)}


@app.get("/api/frameworks/{ticker}")
def frameworks_one(ticker: str, user_id: str = Depends(get_current_user)):
    """All four frameworks for one stock (stock-detail Frameworks section)."""
    from intelligence.frameworks import compute_frameworks
    return compute_frameworks(ticker.upper())


# ── ANALOGS ──────────────────────────────────────────────────────────────────

_analogs_cache: dict = {}
_analogs_ts: float = 0.0
_ANALOGS_TTL = 3600   # refresh every hour


def _refresh_analogs() -> None:
    """Run the analog scoring engine in a background thread and update cache."""
    global _analogs_cache, _analogs_ts
    try:
        from intelligence.analogs import build_analogs_response
        result = build_analogs_response()
        _analogs_cache.clear()
        _analogs_cache.update(result)
        _analogs_ts = _time.monotonic()
        print(f"[ANALOGS] Cache refreshed: {result.get('total_candidates',0)} candidates across {len(result.get('themes',[]))} themes", flush=True)
    except Exception as exc:
        print(f"[ANALOGS] Refresh failed: {exc}", flush=True)


@app.get("/api/analogs")
def get_analogs(user_id: str = Depends(get_current_user)):
    """Structural analogs: stocks sharing the setup of current theme winners.

    Heavy endpoint (fetches 100-200 tickers). Cached for 1 hour.
    First call after startup runs synchronously; subsequent calls use cache
    and trigger a background refresh when TTL expires.
    """
    global _analogs_cache, _analogs_ts
    stale = _time.monotonic() - _analogs_ts > _ANALOGS_TTL

    if not _analogs_cache:
        # First call — run synchronously so the frontend gets real data
        _refresh_analogs()
    elif stale:
        # Cache exists but is stale — serve stale, refresh in background
        threading.Thread(target=_refresh_analogs, daemon=True).start()

    return _analogs_cache


# ── EARNINGS ─────────────────────────────────────────────────────────────────

@app.get("/api/earnings")
def earnings(user_id: str = Depends(get_current_user)):
    """Earnings calendar for portfolio + watchlist stocks with analyst consensus."""
    portfolio = db.get_portfolio(user_id=user_id)
    watchlist_items = db.get_watchlist(user_id=user_id)
    result = []
    seen = set()

    all_items = [(pos, True) for pos in portfolio] + [(w, False) for w in watchlist_items]

    for item, in_portfolio in all_items:
        ticker = item["ticker"]
        if ticker in seen:
            continue
        seen.add(ticker)
        fundamentals = get_fundamentals(ticker)
        next_date = fundamentals.get("next_earnings_date")
        if not next_date:
            continue
        price_data = get_stock_price(ticker)
        analyst = get_analyst_data(ticker)
        history = fundamentals.get("earnings_history") or []
        last = history[0] if history else {}
        entry = {
            "ticker": ticker,
            "name": item.get("name", ticker),
            "next_earnings_date": next_date,
            "eps_estimate": last.get("estimate"),
            "eps_actual_last": last.get("actual"),
            "revenue_estimate": analyst.get("revenue_estimate"),
            "analyst_buy": analyst.get("buy_count", 0),
            "analyst_hold": analyst.get("hold_count", 0),
            "analyst_sell": analyst.get("sell_count", 0),
            "analyst_target": analyst.get("target_price"),
            "earnings_history": history[:4],
            "in_portfolio": in_portfolio,
            "shares": item.get("shares"),
            "buy_price": item.get("buy_price"),
            "current_price": price_data.get("price", 0),
        }
        result.append(entry)

    # Today's earnings first
    result.sort(key=lambda x: (x["next_earnings_date"] != "Today", x["next_earnings_date"] or ""))
    return result


# ── HELPERS ───────────────────────────────────────────────────────────────────

def _detect_market(ticker: str) -> str:
    """Market bucket from the ticker suffix. See data/markets.py."""
    from data.markets import detect_market
    return detect_market(ticker)


def _get_flag(market: str) -> str:
    from data.markets import MARKET_FLAGS
    return MARKET_FLAGS.get(market, "🇺🇸")


def _detect_situation(pos: dict, market_data: dict) -> dict:
    """Strategy holdings card — derived from the SINGLE SOURCE OF TRUTH.

    The verdict (health label + action) comes ENTIRELY from
    get_recommendation_state().  P&L is display context only — it never flips
    the verdict.  A SELL-class or suppressed stock can never read "Holding Well"
    / "On Track", regardless of how far up or down the position is.

    Strategy badge mapping (Part 0 §3):
        rec BUY   → "On Track"        (health_label)
        rec HOLD  → "Monitoring"
        rec SELL  → "Review Position"
        rec Review/— → "Review"
    """
    from intelligence.recommendation import get_recommendation_state
    st = get_recommendation_state(pos)

    pnl_pct  = pos.get("pnl_pct", 0) or 0
    pnl_note = f"P&L {pnl_pct:+.0f}% (info only)."
    ds       = pos.get("display_score")
    trust_str = (f"Trust {ds}/100." if ds is not None
                 else ("Score under review." if st["suppressed"] else "No score."))

    # ── Auto-disqualified — objective exit, always wins ───────────────────────
    if pos.get("auto_disqualified"):
        return {
            "situation_type": "exit_now", "label": "Exit Required", "icon": "🚨",
            "action": "EXIT", "color": "var(--rose)", "priority": 0,
            "summary": f"Auto-disqualified. {pos.get('disqualify_reason', 'Exit now.')} {pnl_note}",
        }

    # ── No fundamental data — unknown, never bad ──────────────────────────────
    if st["no_data"]:
        return {
            "situation_type": "no_data", "label": "Review", "icon": "❓",
            "action": "REVIEW", "color": "var(--t2)", "priority": 3,
            "summary": f"No fundamental data available for this exchange. {pnl_note} Price tracking is active.",
        }

    rec    = st["rec"]
    health = st["health_label"]   # On Track / Monitoring / Review Position / Review

    # ── SELL-class holding — needs review, can never read "Holding Well" ──────
    if rec == "SELL":
        return {
            "situation_type": "review_position", "label": health, "icon": "⚠️",
            "action": "REVIEW", "color": "var(--rose)", "priority": 1,
            "summary": f"{st['reason']} {trust_str} {pnl_note}",
        }

    # ── Suppressed score — Review, neutral, no confident call ─────────────────
    if rec == "Review":
        return {
            "situation_type": "review_score", "label": health, "icon": "🔍",
            "action": "REVIEW", "color": "var(--amber)", "priority": 2,
            "summary": f"{st['reason']} {pnl_note}",
        }

    # ── BUY-class — strong fundamentals ───────────────────────────────────────
    if rec == "BUY":
        return {
            "situation_type": "on_track", "label": health, "icon": "✅",
            "action": "HOLD", "color": "var(--emerald)", "priority": 3,
            "summary": f"{st['reason']} {trust_str} {pnl_note}",
        }

    # ── HOLD — monitoring ─────────────────────────────────────────────────────
    return {
        "situation_type": "monitor", "label": health, "icon": "👁",
        "action": "HOLD", "color": "var(--indigo)", "priority": 3,
        "summary": f"{st['reason']} {trust_str} {pnl_note}",
    }


def _detect_wl_situation(item: dict, market_data: dict) -> dict:
    """Always returns a situation — every watchlist stock gets a strategy card."""
    raw_trust = item.get("trust_score")         # may be None for Data Unavailable
    trust = raw_trust if raw_trust is not None else 50
    trust_str = f"{trust}/100" if raw_trust is not None else "No Data"
    wl_group = item.get("wl_group", "watching")
    upside = item.get("analyst_upside_pct")
    grade = item.get("grade", "")

    if grade == "Data Unavailable":
        return {
            "situation_type": "no_data", "label": "No Data", "icon": "❓",
            "action": "WAIT", "color": "var(--t2)", "priority": 3,
            "summary": "No fundamental data available for this exchange. Price tracking is active.",
        }
    if wl_group == "ready":
        return {
            "situation_type": "ready_to_buy", "label": "Ready to Buy", "icon": "🟢",
            "action": "BUY", "color": "var(--emerald)", "priority": 1,
            "summary": f"Trust {trust_str}. Entry conditions aligned — consider buying now.",
        }
    if wl_group == "avoid":
        return {
            "situation_type": "dont_buy", "label": "Don't Buy Yet", "icon": "🔴",
            "action": "WAIT", "color": "var(--rose)", "priority": 2,
            "summary": f"Trust {trust_str}. Red flags present — wait for conditions to improve.",
        }
    # Still watching — always show. Derive the wording from the RECONCILED signal so
    # this compact list and the detail table (which renders `signal`) always agree.
    upside_str = f" Analysts see +{upside:.0f}% upside." if upside and upside > 0 else ""
    # Closeness-to-threshold nuance so a 73 (one tick away) reads differently from a 45.
    if raw_trust is None:
        near = ""
    else:
        gap = 75 - trust
        if gap <= 5:
            near = f" Close — only {gap} point{'s' if gap != 1 else ''} below 75."
        elif gap <= 15:
            near = " Below the 75 threshold — keep monitoring."
        else:
            near = " Well below the 75 threshold."
    sig = (item.get("signal") or "").lower()
    # Match ONLY the reconciled in-zone phrasing — NOT "no clear entry zone", which also
    # contains the words "entry zone".
    if "price in zone" in sig or "in entry zone now" in sig:
        # Price is in the entry band but the score is below the 75 threshold.
        summary = (f"Price is in the entry zone, but Trust {trust_str} is below 75 — "
                   f"wait.{near}{upside_str}")
    else:
        summary = f"Trust {trust_str} — not yet at entry threshold.{near}{upside_str}"
    return {
        "situation_type": "watching", "label": "Watching", "icon": "👁",
        "action": "WAIT", "color": "var(--indigo)", "priority": 3,
        "summary": summary,
    }


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
