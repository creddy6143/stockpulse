import { useState, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { getMarket, getPortfolio, getWatchlist, getAlerts, getPicks, refreshPicksScan, getPicksStatus, getDisqualified, getAccuracy, getStrategy, getStrategyPlaybook, getEarnings, addPosition, addToWatchlist, deletePosition, removeFromWatchlist, updatePosition, searchTicker, getStockTrust, getStockDetail, getStockVerdict, addPicksUniverse, removePicksUniverse, getPicksUniverse, getPriceAlerts, createPriceAlert, deletePriceAlert, deleteAlert, deleteAllAlerts, getAnalogs, getElite, getFrameworks, getFrameworksFor, getRotation, getContractedRevenue, getAdminUsers } from "./api/client";
import { auth } from "./firebase";
import { onAuthStateChanged, signOut } from "firebase/auth";
import AuthScreen from "./screens/AuthScreen";
const BASE = process.env.REACT_APP_API_URL || '';

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Syne:wght@500;600;700;800&family=IBM+Plex+Mono:wght@300;400;500;600&family=DM+Sans:wght@300;400;500;600;700&display=swap');
*{box-sizing:border-box;margin:0;padding:0;-webkit-tap-highlight-color:transparent}
:root{
  --bg:#f0f5ff;--white:#fff;--card2:#f6f8ff;
  --indigo:#5b72f8;--sky:#0ea5e9;
  --emerald:#059669;--emerald2:#d1fae5;
  --rose:#e11d48;--rose2:#fff1f3;
  --amber:#d97706;--amber2:#fef3c7;
  --gold:#f59e0b;--violet:#7c3aed;
  --t1:#0f172a;--t2:#475569;--t3:#94a3b8;--t4:#e2e8f0;
  --shadow:0 2px 16px rgba(91,114,248,.08);
  --shadowsm:0 1px 8px rgba(15,23,42,.06);
  --r:16px;--rm:12px;
  --mono:'IBM Plex Mono',monospace;
  --syne:'Syne',sans-serif;
  --dm:'DM Sans',sans-serif;
}
body{background:var(--bg);color:var(--t1);font-family:var(--dm);overscroll-behavior:none}
.app{max-width:400px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column;background:linear-gradient(180deg,#eaf2ff,#f8faff);overscroll-behavior:none;touch-action:pan-y}
.hdr{background:linear-gradient(135deg,#4f68f0,#0ea5e9);padding:14px 18px 16px;border-radius:0 0 24px 24px;box-shadow:0 8px 28px rgba(79,104,240,.22);flex-shrink:0}
.hdr-row{display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:9px}
.brand-icon{width:34px;height:34px;border-radius:10px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.3);display:flex;align-items:center;justify-content:center;font-size:17px}
.brand-name{font-family:var(--syne);font-weight:800;font-size:17px;color:#fff;letter-spacing:-.3px;line-height:1}
.brand-sub{font-family:var(--mono);font-size:8px;color:rgba(255,255,255,.6);letter-spacing:1.5px;text-transform:uppercase;margin-top:2px;line-height:1}
.hdr-right{display:flex;align-items:center;gap:8px}
.mpill{display:flex;align-items:center;gap:5px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.28);border-radius:20px;padding:4px 10px;white-space:nowrap;flex-shrink:0}
.mpdot{width:7px;height:7px;border-radius:50%;background:#4ade80;animation:pulse 2s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
.mptext{font-family:var(--dm);font-size:10px;font-weight:600;color:rgba(255,255,255,.95)}
.bell{width:36px;height:36px;border-radius:10px;background:rgba(255,255,255,.18);border:1px solid rgba(255,255,255,.28);display:flex;align-items:center;justify-content:center;font-size:16px;cursor:pointer;position:relative}
.bell-b{position:absolute;top:-4px;right:-4px;width:16px;height:16px;border-radius:50%;background:var(--rose);font-family:var(--mono);font-size:8px;font-weight:700;color:#fff;display:flex;align-items:center;justify-content:center;border:2px solid #fff}
.alert-banner{background:linear-gradient(135deg,#fff1f3,#ffe4e6);border-bottom:1.5px solid #fecdd3;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;flex-shrink:0}
.ab-pulse{width:8px;height:8px;border-radius:50%;background:var(--rose);animation:pr 1.2s infinite;flex-shrink:0}
@keyframes pr{0%,100%{transform:scale(1)}50%{transform:scale(1.4)}}
.ab-left{display:flex;align-items:center;gap:8px}
.ab-title{font-size:12px;font-weight:600;color:var(--rose)}
.ab-sub{font-family:var(--mono);font-size:10px;color:rgba(225,29,72,.7);margin-top:1px}
.ab-btn{font-family:var(--mono);font-size:9px;font-weight:700;background:var(--rose);color:#fff;border:none;padding:5px 12px;border-radius:6px;cursor:pointer;white-space:nowrap}
.tabs-wrap{flex-shrink:0}
.tabs{display:grid;grid-template-columns:repeat(5,1fr);background:var(--white);box-shadow:var(--shadow)}
.tab{display:flex;flex-direction:column;align-items:center;gap:3px;background:none;border:none;cursor:pointer;padding:10px 4px 12px;position:relative;transition:all .2s}
.tab-icon{font-size:18px;line-height:1;transition:transform .2s}
.tab.active .tab-icon{transform:scale(1.1)}
.tab-label{font-family:var(--dm);font-size:9px;font-weight:700;color:var(--t3);letter-spacing:.5px;text-transform:uppercase;transition:color .2s;display:flex;align-items:center;gap:3px}
.tab.active .tab-label{color:var(--indigo)}
.tab-ink{position:absolute;bottom:0;left:20%;right:20%;height:2.5px;border-radius:2px 2px 0 0;background:linear-gradient(90deg,var(--indigo),var(--sky));opacity:0;transition:opacity .2s}
.tab.active .tab-ink{opacity:1}
.tab-badge{background:var(--rose);color:#fff;font-family:var(--mono);font-size:7px;font-weight:700;padding:1px 5px;border-radius:6px;min-width:14px;text-align:center}
.screen{flex:1;overflow-y:auto;overflow-x:hidden;scrollbar-width:none}
.screen::-webkit-scrollbar{display:none}
.pad{padding:12px 16px 100px}
.card{background:var(--white);border-radius:var(--r);box-shadow:var(--shadow);margin-bottom:10px;overflow:hidden;border:1px solid rgba(91,114,248,.06)}
.uc{background:linear-gradient(135deg,#fff8f9,#fff);border:1.5px solid #fecdd3;border-radius:var(--r);padding:13px;margin-bottom:10px}
.uc-hdr{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.uc-title{font-family:var(--syne);font-weight:700;font-size:13px;color:var(--rose);display:flex;align-items:center;gap:6px}
.uc-count{font-family:var(--mono);font-size:9px;background:var(--rose2);color:var(--rose);border:1px solid #fca5a5;padding:2px 8px;border-radius:10px;font-weight:700}
.uc-item{background:var(--white);border:1px solid #fecdd3;border-radius:10px;padding:10px 12px;margin-bottom:7px;cursor:pointer;display:flex;align-items:center;justify-content:space-between}
.uc-item:last-child{margin-bottom:0}
.uc-ticker{font-family:var(--syne);font-weight:800;font-size:14px;color:var(--rose)}
.uc-desc{font-size:10px;color:var(--t2);margin-top:2px}
.uc-exit{font-family:var(--mono);font-size:9px;font-weight:700;background:var(--rose);color:#fff;padding:5px 12px;border-radius:7px;white-space:nowrap;border:none;cursor:pointer}
.sig-card{background:var(--white);border-radius:var(--rm);box-shadow:var(--shadowsm);border:1px solid rgba(91,114,248,.08);margin-bottom:8px;overflow:hidden}
.sig-row{display:flex;align-items:center;gap:9px;padding:9px 14px;cursor:pointer;transition:background .15s}
.sig-row:hover{background:rgba(91,114,248,.02)}
.sig-exp{padding:9px 14px 11px;background:rgba(91,114,248,.02);font-size:11px;color:var(--t2);line-height:1.6;animation:exIn .2s ease}
@keyframes exIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
.mkt-card{background:var(--white);border-radius:var(--rm);padding:12px;box-shadow:var(--shadowsm);border:1px solid transparent}
.mkt-card.b{border-color:rgba(91,114,248,.1);background:linear-gradient(135deg,#f0f5ff,#fff)}
.mk-label{font-family:var(--mono);font-size:8px;color:var(--t3);text-transform:uppercase;letter-spacing:1px;margin-bottom:5px}
.search-wrap{background:var(--white);border:1.5px solid var(--t4);border-radius:var(--rm);padding:10px 13px;display:flex;align-items:center;gap:8px;margin-bottom:12px;box-shadow:var(--shadowsm)}
.search-wrap:focus-within{border-color:var(--sky)}
.si-inp{background:none;border:none;outline:none;color:var(--t1);font-family:var(--dm);font-size:13px;flex:1}
.si-inp::placeholder{color:var(--t3)}
.si-add{font-family:var(--mono);font-size:9px;font-weight:700;background:linear-gradient(135deg,var(--indigo),var(--sky));color:#fff;border:none;padding:5px 11px;border-radius:6px;cursor:pointer}
.pills{display:flex;gap:6px;margin-bottom:12px;overflow-x:auto;scrollbar-width:none}
.pills::-webkit-scrollbar{display:none}
.pill{padding:5px 14px;border-radius:20px;border:1.5px solid var(--t4);background:var(--white);color:var(--t2);font-family:var(--dm);font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;transition:all .2s;flex-shrink:0}
.pill.on{background:linear-gradient(135deg,var(--indigo),var(--sky));color:#fff;border-color:transparent;box-shadow:0 4px 12px rgba(91,114,248,.25)}
.grp{background:var(--white);border-radius:var(--r);box-shadow:var(--shadow);margin-bottom:10px;overflow:hidden;border:1.5px solid transparent}
.grp.urg{border-color:rgba(225,29,72,.12);background:linear-gradient(180deg,#fff8f9,#fff)}
.grp.wtch{border-color:rgba(217,119,6,.1);background:linear-gradient(180deg,#fffdf5,#fff)}
.grp.gd{border-color:rgba(5,150,105,.1);background:linear-gradient(180deg,#f0fdf9,#fff)}
.gh{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;cursor:pointer;user-select:none}
.gh-l{display:flex;align-items:center;gap:8px}
.gh-dot{width:9px;height:9px;border-radius:50%}
.gh-name{font-family:var(--syne);font-weight:700;font-size:13px;color:var(--t1)}
.gh-cnt{font-family:var(--mono);font-size:9px;padding:2px 8px;border-radius:10px;font-weight:700}
.grp.urg .gh-cnt{background:var(--rose2);color:var(--rose)}
.grp.wtch .gh-cnt{background:var(--amber2);color:var(--amber)}
.grp.gd .gh-cnt{background:var(--emerald2);color:var(--emerald)}
.gb{border-top:1px solid rgba(15,23,42,.04)}
.sr{display:flex;align-items:center;gap:10px;padding:11px 14px;border-bottom:1px solid rgba(15,23,42,.04);cursor:pointer;transition:background .15s}
.sr:last-child{border-bottom:none}
.sr:hover{background:rgba(91,114,248,.02)}
.sr-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
.sr-m{flex:1;min-width:0}
.sr-t{display:flex;justify-content:space-between;align-items:center}
.sr-ticker{font-family:var(--syne);font-weight:700;font-size:13px;color:var(--t1)}
.sr-price{font-family:var(--mono);font-size:12px;font-weight:600;color:var(--t1)}
.sr-b{display:flex;justify-content:space-between;align-items:center;margin-top:2px}
.sr-name{font-size:10px;color:var(--t2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}
.sr-chg{font-family:var(--mono);font-size:10px;font-weight:600}
.sr-r{display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0}
.sr-tr{font-family:var(--mono);font-size:9px;font-weight:600}
.sr-rec{font-family:var(--mono);font-size:8px;font-weight:700;padding:2px 7px;border-radius:4px;white-space:nowrap}
.rr-sb{background:linear-gradient(135deg,var(--indigo),var(--sky));color:#fff}
.rr-b{background:var(--emerald2);color:var(--emerald);border:1px solid #a7f3d0}
.rr-h{background:var(--amber2);color:var(--amber);border:1px solid #fde68a}
.rr-s{background:var(--rose2);color:var(--rose);border:1px solid #fca5a5}
.se{background:rgba(91,114,248,.02);border-top:1px solid rgba(15,23,42,.05);padding:13px 14px 14px;animation:exIn .2s ease}
.se-stats{display:flex;align-items:center;gap:0;margin-bottom:12px;background:var(--white);border-radius:10px;overflow:hidden;border:1px solid rgba(15,23,42,.06)}
.se-stat{flex:1;padding:10px 8px;text-align:center;border-right:1px solid rgba(15,23,42,.06)}
.se-stat:last-child{border-right:none}
.se-lbl{font-family:var(--mono);font-size:8px;color:var(--t3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px}
.se-val{font-family:var(--mono);font-size:13px;font-weight:700}
.se-badge-row{display:flex;align-items:center;gap:8px;margin-bottom:11px}
.se-verdict{font-size:11px;color:var(--t2);line-height:1.6;margin-bottom:12px;padding-left:12px;border-left:3px solid}
.se-btns{display:flex;gap:8px}
.se-btn{flex:1;padding:10px;border-radius:10px;border:none;font-family:var(--dm);font-size:12px;font-weight:700;cursor:pointer;transition:opacity .2s}
.se-btn:hover{opacity:.85}
.se-btn.p{background:linear-gradient(135deg,var(--indigo),var(--sky));color:#fff;box-shadow:0 4px 12px rgba(91,114,248,.2)}
.se-btn.g{background:var(--card2);color:var(--t2);border:1px solid var(--t4)}
.se-btn.d{background:var(--rose2);color:var(--rose);border:1px solid #fca5a5}
.sec-lbl{font-family:var(--mono);font-size:9px;color:var(--t3);text-transform:uppercase;letter-spacing:2px;margin-bottom:8px;margin-top:12px}
.section-box{border-radius:var(--r);overflow:hidden;margin-bottom:14px;box-shadow:var(--shadow)}
.section-hdr{display:flex;align-items:center;justify-content:space-between;padding:13px 16px;cursor:pointer;user-select:none}
.section-hdr-l{display:flex;align-items:center;gap:9px}
.section-hdr-icon{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0}
.section-hdr-title{font-family:var(--syne);font-weight:800;font-size:15px;color:var(--t1)}
.section-hdr-cnt{font-family:var(--mono);font-size:9px;font-weight:700;padding:2px 9px;border-radius:10px}
.section-body{border-top:1.5px solid rgba(15,23,42,.06)}
.igrp-hdr{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;cursor:pointer;user-select:none;transition:background .15s;border-bottom:1px solid rgba(15,23,42,.05)}
.igrp-hdr:hover{background:rgba(15,23,42,.015)}
.igrp-hdr-l{display:flex;align-items:center;gap:7px}
.igrp-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
.igrp-title{font-family:var(--syne);font-weight:700;font-size:12px;color:var(--t1)}
.igrp-cnt{font-family:var(--mono);font-size:8px;font-weight:700;padding:2px 8px;border-radius:8px}
.igrp-body{}
.picks-hdr{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}
.picks-title{font-family:var(--syne);font-weight:800;font-size:20px;color:var(--t1)}
.picks-acc{display:flex;align-items:center;gap:5px;background:var(--emerald2);border:1px solid #a7f3d0;border-radius:20px;padding:5px 12px}
.picks-dot{width:5px;height:5px;border-radius:50%;background:var(--emerald)}
.picks-acc-text{font-family:var(--mono);font-size:9px;color:var(--emerald);font-weight:700}
.pick-wrap{background:var(--white);border-radius:var(--r);box-shadow:var(--shadow);margin-bottom:12px;overflow:hidden}
.pick-row{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(15,23,42,.04);cursor:pointer;transition:background .15s}
.pick-row:last-child{border-bottom:none}
.pick-row:hover{background:rgba(91,114,248,.02)}
.disq-hdr{display:flex;align-items:center;justify-content:space-between;margin:14px 0 9px}
.disq-title{font-family:var(--syne);font-weight:700;font-size:14px;color:var(--t1)}
.disq-cnt{font-family:var(--mono);font-size:9px;color:var(--t3);background:var(--card2);border:1px solid var(--t4);padding:2px 8px;border-radius:10px}
.disq-wrap{background:var(--white);border-radius:var(--r);box-shadow:var(--shadowsm);overflow:hidden}
.disq-item{display:flex;align-items:flex-start;gap:10px;padding:10px 14px;background:rgba(225,29,72,.015);border-bottom:1px solid rgba(225,29,72,.07)}
.disq-item:last-child{border-bottom:none}
.modal-overlay{position:fixed;inset:0;background:rgba(15,23,42,.6);z-index:300;display:flex;flex-direction:column;justify-content:flex-end;backdrop-filter:blur(4px);max-width:400px;margin:0 auto}
.modal-box{background:var(--bg);border-radius:22px 22px 0 0;padding:20px 18px 36px;animation:slideUp .3s cubic-bezier(.32,.72,0,1)}
.modal-title{font-family:var(--syne);font-weight:800;font-size:17px;color:var(--t1);margin-bottom:4px}
.modal-sub{font-size:12px;color:var(--t3);margin-bottom:18px}
.modal-label{font-family:var(--mono);font-size:9px;color:var(--t3);text-transform:uppercase;letter-spacing:1px;margin-bottom:5px}
.modal-inp{width:100%;background:var(--white);border:1.5px solid var(--t4);border-radius:10px;padding:11px 13px;font-family:var(--dm);font-size:14px;color:var(--t1);outline:none;margin-bottom:12px;box-sizing:border-box}
.modal-inp:focus{border-color:var(--sky)}
.modal-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.modal-seg{display:flex;background:var(--card2);border-radius:10px;padding:3px;gap:3px;margin-bottom:14px}
.modal-seg-btn{flex:1;padding:8px;border:none;border-radius:8px;font-family:var(--dm);font-size:12px;font-weight:600;cursor:pointer;transition:all .2s;background:transparent;color:var(--t3)}
.modal-seg-btn.on{background:var(--white);color:var(--indigo);box-shadow:var(--shadowsm)}
.modal-submit{width:100%;padding:13px;border:none;border-radius:12px;background:linear-gradient(135deg,var(--indigo),var(--sky));color:#fff;font-family:var(--dm);font-size:14px;font-weight:700;cursor:pointer;margin-top:4px}
.modal-submit:disabled{opacity:.5;cursor:not-allowed}
.modal-err{font-size:11px;color:var(--rose);margin-bottom:10px;padding:8px 12px;background:var(--rose2);border-radius:8px;border:1px solid #fca5a5}
.ac-wrap{position:relative;margin-bottom:12px}
.ac-inp{width:100%;background:var(--white);border:1.5px solid var(--t4);border-radius:10px;padding:11px 13px;font-family:var(--dm);font-size:14px;color:var(--t1);outline:none;box-sizing:border-box}
.ac-inp:focus{border-color:var(--sky)}
.ac-drop{position:absolute;left:0;right:0;bottom:calc(100% + 3px);top:auto;background:var(--white);border:1.5px solid var(--sky);border-radius:10px;box-shadow:0 -4px 24px rgba(15,23,42,.12);z-index:20;overflow-y:auto;max-height:260px}
.ac-item{padding:7px 11px;cursor:pointer;border-bottom:1px solid rgba(15,23,42,.05);transition:background .12s}
.ac-item:last-child{border-bottom:none}
.ac-item:hover{background:rgba(91,114,248,.05)}
.ac-ticker{font-family:var(--syne);font-weight:700;font-size:12px;color:var(--t1)}
.ac-name{font-size:10px;color:var(--t3);margin-top:1px}
.ac-exch{font-size:9px;color:var(--sky);margin-top:1px;font-weight:500}
.score-modal{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:250;display:flex;align-items:center;justify-content:center;padding:20px;max-width:400px;margin:0 auto}
.score-box{background:var(--white);border-radius:18px;padding:20px;width:100%;box-shadow:0 20px 60px rgba(15,23,42,.2)}
.score-pillar{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.score-pillar-label{font-family:var(--dm);font-size:12px;color:var(--t2);flex:1}
.score-pillar-bar{flex:2;height:6px;background:rgba(15,23,42,.06);border-radius:3px;overflow:hidden}
.score-pillar-fill{height:100%;border-radius:3px;transition:width .4s ease}
.score-pillar-val{font-family:var(--mono);font-size:11px;font-weight:700;color:var(--t1);width:36px;text-align:right}
.alert-panel-overlay{position:fixed;inset:0;background:rgba(15,23,42,.5);z-index:300;display:flex;flex-direction:column;justify-content:flex-end;backdrop-filter:blur(4px);max-width:400px;margin:0 auto}
.alert-panel-box{background:var(--bg);border-radius:22px 22px 0 0;padding:18px 16px 36px;max-height:80vh;overflow-y:auto;scrollbar-width:none;animation:slideUp .3s cubic-bezier(.32,.72,0,1)}
.alert-panel-box::-webkit-scrollbar{display:none}
`;

// ── UTILITIES ────────────────────────────────────────
// Exchange suffix → native currency + market. Mirrors backend/data/markets.py —
// keep the two in sync. Each Nordic exchange has its OWN krona/krone.
const SUFFIX_MAP = {
  ".NS":["INR","IN"], ".BO":["INR","IN"],
  ".ST":["SEK","EU"], ".CO":["DKK","EU"], ".OL":["NOK","EU"], ".HE":["EUR","EU"], ".IC":["ISK","EU"],
  ".AS":["EUR","EU"], ".DE":["EUR","EU"], ".F":["EUR","EU"], ".PA":["EUR","EU"], ".MI":["EUR","EU"],
  ".MC":["EUR","EU"], ".BR":["EUR","EU"], ".LS":["EUR","EU"], ".VI":["EUR","EU"], ".IR":["EUR","EU"],
  ".AT":["EUR","EU"], ".L":["GBP","EU"], ".SW":["CHF","EU"], ".VX":["CHF","EU"],
  ".WA":["PLN","EU"], ".PR":["CZK","EU"],
};
const suffixOf = t => {
  const s = (t || "").toUpperCase();
  const i = s.lastIndexOf(".");
  const sfx = i > 0 ? s.slice(i) : "";
  return SUFFIX_MAP[sfx] ? sfx : null;
};
const getFlag = (market, ticker) => {
  const sfx = suffixOf(ticker);
  const m = sfx ? SUFFIX_MAP[sfx][1] : market;
  if (m === "IN") return "🇮🇳";
  if (m === "EU") return "🇪🇺";
  return "🇺🇸";
};
const tc = (s, grade) => {
  // Speculative gets violet colour — different from Blocked red
  if (grade === "Speculative") return "var(--violet)";
  if (grade === "Limited Data" || grade === "Data Unavailable") return "var(--t3)";
  if (s == null) return "var(--t3)";  // null score = no data
  return s>=75?"#5b72f8":s>=60?"#d97706":s>=40?"#f59e0b":"#e11d48";
};
const tg = (s, grade) => {
  if (grade) return grade; // use grade from API when available
  if (s == null) return "No Data";
  return s>=75?"Strong":s>=60?"Moderate":s>=40?"Weak":"Blocked";
};
// Native currency of a ticker. An explicit code from the backend always wins —
// it comes from the live price feed and knows what a suffix cannot.
const ccyOf = (t, currency) => {
  const c = (currency || "").toUpperCase();
  if (c) return c;
  const sfx = suffixOf(t);
  return sfx ? SUFFIX_MAP[sfx][0] : "USD";
};
// "kr" alone is ambiguous across SEK/DKK/NOK — only the base currency gets it.
const CCY_SYMBOL = { USD:"$", EUR:"€", GBP:"£", INR:"₹", SEK:"kr\u00a0" };
const cu = (t, currency) => {
  const c = ccyOf(t, currency);
  return CCY_SYMBOL[c] || c + "\u00a0";
};
const actionColor = a => a==="EXIT"||a==="WAIT"?"var(--rose)":a==="TRIM"||a==="WATCH"||a==="DECIDE"?"var(--amber)":a==="BUY"||a==="STRONG BUY"?"var(--emerald)":"var(--indigo)";
const situationColor = lbl => {
  if (!lbl) return {c:"var(--indigo)",bg:"#eef2ff"};
  if (lbl==="Cash Warning")        return {c:"var(--rose)",   bg:"var(--rose2)"};
  if (lbl==="Proceed with Caution")return {c:"var(--rose)",   bg:"var(--rose2)"};
  if (lbl==="Speculative Bet")     return {c:"var(--violet)", bg:"rgba(124,58,237,.08)"};
  if (lbl==="CEO Backing")         return {c:"var(--emerald)",bg:"var(--emerald2)"};
  if (lbl==="ATH Breakout")        return {c:"var(--emerald)",bg:"var(--emerald2)"};
  if (lbl==="Strong Foundation")   return {c:"var(--emerald)",bg:"var(--emerald2)"};
  if (lbl==="Profitable Grower")   return {c:"var(--sky)",    bg:"#e0f2fe"};
  if (lbl==="Turnaround Play")     return {c:"var(--amber)",  bg:"var(--amber2)"};
  if (lbl==="Short Squeeze Watch") return {c:"var(--amber)",  bg:"var(--amber2)"};
  if (lbl==="Monitor Closely")     return {c:"var(--amber)",  bg:"var(--amber2)"};
  return {c:"var(--indigo)",bg:"#eef2ff"};
};
const actionBg = a => a==="EXIT"||a==="WAIT"?"var(--rose2)":a==="TRIM"||a==="WATCH"||a==="DECIDE"?"var(--amber2)":a==="BUY"||a==="STRONG BUY"?"var(--emerald2)":"#eef2ff";
const actionLabel = a => a==="EXIT"?"⚠️ Risk":a==="WAIT"?"Wait":a==="TRIM"?"Trim":a==="DECIDE"?"Decide":a==="WATCH"?"Watch":a==="BUY"?"Buy":a==="STRONG BUY"?"Strong Buy":a||"Signal";
// Swedish number format: 27 681 kr (space thousands separator)
const fmtSEK = (n) => {
  const abs = Math.round(Math.abs(n));
  return abs.toLocaleString("en-US") + "\u00a0kr";
};
const fmtSEKCompact = (n) => {
  const abs = Math.abs(n);
  if (abs >= 1000000) return (abs/1000000).toFixed(1) + "\u00a0Mkr";
  return Math.round(abs).toLocaleString("en-US") + "\u00a0kr";
};

// Exchange code → human-readable label (for Yahoo Finance search results)
const EXCHANGE_LABELS = {
  "STO": "Stockholm 🇸🇪", "CPH": "Copenhagen 🇩🇰", "HEL": "Helsinki 🇫🇮",
  "OSL": "Oslo 🇳🇴", "FRA": "Frankfurt 🇩🇪", "XETRA": "Xetra 🇩🇪",
  "AMS": "Amsterdam 🇳🇱", "PAR": "Paris 🇫🇷", "LSE": "London 🇬🇧",
  "MIL": "Milan 🇮🇹", "NSI": "NSE India 🇮🇳", "BSE": "BSE India 🇮🇳",
  "NYQ": "NYSE 🇺🇸", "NMS": "NASDAQ 🇺🇸", "NGM": "NASDAQ 🇺🇸",
  "PCX": "NYSE Arca 🇺🇸", "BTS": "NASDAQ 🇺🇸", "TOR": "Toronto 🇨🇦",
  "ASX": "Australia 🇦🇺", "JPX": "Tokyo 🇯🇵",
};

// ── MAPPING HELPERS ──────────────────────────────────
const getRecFromGroup = (group, trust, autoDisq) => {
  if (autoDisq || group === "urgent") return {rec:"SELL", rcls:"rr-s"};
  if (group === "watch") return {rec:"HOLD", rcls:"rr-h"};
  if (trust >= 75) return {rec:"BUY", rcls:"rr-b"};
  return {rec:"HOLD", rcls:"rr-h"};
};

const mapPosition = (pos, earningsByTicker) => {
  const flag = getFlag(pos.market, pos.ticker);
  // Compute verif first — needed to override rec when score is suppressed
  const verifEarly = pos.verification || {};
  const isSuppressed = (verifEarly.suppressed || pos.display_score === null) && !pos.auto_disqualified;
  // SINGLE SOURCE OF TRUTH: prefer the backend canonical verdict (pos.rec /
  // pos.rec_class from get_recommendation_state).  This is the SAME verdict the
  // Strategy tab renders, so the two screens can never disagree (fixes the
  // LMT "SELL/Urgent on My Stocks vs Holding Well on Strategy" bug).
  // getRecFromGroup is kept ONLY as a legacy fallback for stale API responses.
  const {rec: groupRec, rcls: groupRcls} = getRecFromGroup(pos.group, pos.trust_score, pos.auto_disqualified);
  const localRec = isSuppressed ? "Review" : groupRec;
  const localRcls = isSuppressed ? "rr-h" : groupRcls;
  const rec = (pos.rec != null) ? pos.rec : localRec;
  const rcls = (pos.rec_class != null) ? pos.rec_class : localRcls;
  const pnlPct = pos.pnl_pct || 0;
  const fmp = pos.fmp_profile || null;
  const scoreStr = pos.trust_score != null ? `${pos.trust_score}/100` : "score unavailable";
  let verdict = pos.disqualify_reason || "";
  if (!verdict) {
    if (pos.grade === "Data Unavailable") verdict = fmp
      ? `${fmp.sector || "Company"} · ${fmp.industry || ""}. No fundamental data source for scoring — price tracking continues.`
      : `No reliable data source found for this exchange. Price tracking continues normally.`;
    else if (pnlPct < -30) verdict = `Down ${Math.abs(pnlPct).toFixed(0)}% from entry. Trust ${scoreStr}. Monitor fundamentals.`;
    else if (pnlPct > 30) verdict = `Up ${pnlPct.toFixed(0)}% from entry. Consider a trailing stop to protect gains.`;
    else verdict = `Trust ${scoreStr} — ${pos.grade}. Hold and monitor.`;
  }
  // verifEarly was already computed above; alias for clarity in the return block
  const verif = verifEarly;
  const displayTrust = pos.display_score !== undefined ? pos.display_score : pos.trust_score;
  const displayGrade = pos.display_grade || pos.grade;
  return {
    id: pos.id, ticker: pos.ticker, flag, price: pos.current_price, change: pos.change_pct,
    name: fmp?.name || pos.name || pos.ticker, buy: pos.buy_price, shares: pos.shares, buy_date: pos.buy_date || "",
    rec, rcls,
    trust: displayTrust,        // null when suppressed → shows "?" in CompactRow
    grade: displayGrade,
    verifConfidence: verif.confidence || "HIGH",
    verifCaveat: verif.caveat || null,
    verifSuppressed: verif.suppressed || false,
    dataSource: pos.data_source || null, fmpProfile: fmp,
    pnl: pos.pnl || 0, pnl_pct: pos.pnl_pct || 0,
    value_sek: pos.value_sek || 0,
    invested_sek: pos.invested_sek || 0,
    pnl_sek: pos.pnl_sek || 0,
    sek_rate: pos.sek_rate || 0,
    buy_rate_sek: pos.buy_rate_sek || null,
    currency: pos.currency || "USD", market: pos.market || "US",
    verdict,
    earn: (earningsByTicker || {})[pos.ticker] || "—",
    auto_disqualified: pos.auto_disqualified,
    situationLabel: pos.situation_label || null,
    situationNote: pos.situation_note || null,
    lots: (pos.lots && pos.lots.length > 0)
      ? pos.lots
      : [{ id: pos.id, shares: pos.shares, buy_price: pos.buy_price,
           buy_date: pos.buy_date || null, buy_rate_sek: pos.buy_rate_sek || null,
           invested_sek: pos.invested_sek || 0, value_sek: pos.value_sek || 0,
           pnl_sek: pos.pnl_sek || 0 }],
  };
};

const mapWatchlistItem = item => {
  const verif = item.verification || {};
  const displayTrust = item.display_score !== undefined ? item.display_score : item.trust_score;
  return {
    ticker: item.ticker, flag: getFlag(item.market, item.ticker),
    price: item.current_price, change: item.change_pct,
    name: item.fmp_profile?.name || item.name || item.ticker,
    trust: displayTrust,
    grade: item.display_grade || item.grade || "",
    verifConfidence: verif.confidence || "HIGH",
    verifCaveat: verif.caveat || null,
    verifSuppressed: verif.suppressed || false,
    dataSource: item.data_source || null,
    fmpProfile: item.fmp_profile || null,
    isSpeculative: item.is_speculative || false,
    signal: item.signal || "Still watching",
    reason: item.zone_reason || item.signal || "Still watching",
    potential: item.analyst_upside_str || "—",
    entry: item.analyst_entry || "—",
    zoneStatus: item.zone_status || "no_zone",
    zonePctToEntry: item.zone_pct_to_entry ?? null,
    zoneBottomSignals: item.zone_bottom_signals || [],
    zoneTopSignals: item.zone_top_signals || [],
    analystBuy: item.analyst_buy || 0,
    analystHold: item.analyst_hold || 0,
    analystSell: item.analyst_sell || 0,
    analystTarget: item.analyst_target || null,
    situationLabel: item.situation_label || null,
    situationNote: item.situation_note || null,
  };
};


const fmtEarnDate = dateStr => {
  if (!dateStr) return "—";
  try { return new Date(dateStr+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"}); }
  catch { return dateStr; }
};

const mapEarnings = e => {
  const today = new Date().toISOString().split("T")[0];
  const isToday = e.next_earnings_date === today;
  return {
    ticker: e.ticker, flag: getFlag(null, e.ticker), name: e.name || e.ticker,
    date: isToday ? "Today" : fmtEarnDate(e.next_earnings_date),
    time: "Pre-market", status: isToday ? "pending" : "upcoming",
    inPortfolio: e.in_portfolio, shares: e.shares||0,
    buyPrice: e.buy_price||0, currentPrice: e.current_price||0,
    preMarketChg: null, epsEst: e.eps_estimate||null,
    revEst: e.revenue_estimate||null,
    analystBuy: e.analyst_buy||0, analystHold: e.analyst_hold||0, analystSell: e.analyst_sell||0,
    analystTarget: e.analyst_target||null,
    history: (e.earnings_history||[]).map(h=>({q:h.period||h.date||"",epsEst:h.estimate??h.est,epsAct:h.actual,beat:(h.actual??0)>=((h.estimate??h.est)??0)})),
    note: isToday ? "Earnings today — review the results when released."
      : `Results expected ${fmtEarnDate(e.next_earnings_date)}. Worth checking in before then.`,
    isUrgent: false,
  };
};

const mapPick = pick => {
  const trust = pick.trust || {};
  const total = trust.total_score || 0;
  const verdict = pick.verdict || {};
  const cl = pick.conviction_lens || {};
  const cvScore = cl.conviction_score || 0;

  // Recommendation: prefer conviction rec if available, fallback to verdict
  let rec, rcls;
  if (cvScore >= 80) { rec = "STRONG BUY"; rcls = "rr-sb"; }
  else if (cvScore >= 70) { rec = "BUY"; rcls = "rr-b"; }
  else if (cvScore >= 60) { rec = "HOLD"; rcls = "rr-h"; }
  else {
    const rawRec = (verdict.recommendation || "hold").toLowerCase();
    rec = rawRec === "strong_buy" ? "STRONG BUY" : rawRec === "buy" ? "BUY" : rawRec === "sell" ? "SELL" : "HOLD";
    rcls = rec === "STRONG BUY" ? "rr-sb" : rec === "BUY" ? "rr-b" : rec === "SELL" ? "rr-s" : "rr-h";
  }

  // ── -8% SAFETY OVERRIDE (Part 1) — a sharp single-day drop can never be a
  // BUY / STRONG BUY on ANY screen. Runs AFTER score-based rec, caps at WATCH.
  // Also honours the backend unwind/safety cap on dip picks.
  if ((pick.change_pct || 0) <= -8 || pick.safety_capped || pick.unwind) {
    rec = "WATCH"; rcls = "rr-h";
  }

  const col = total >= 90 ? "#059669" : "#5b72f8";
  const price = pick.price || 0;
  const curr = cu(pick.ticker);
  // Drift-suppressed: backend nulled prose text because price moved >0.5pp
  // since the verdict was generated. Show an honest placeholder so the user
  // never sees a % figure in the text that contradicts the live row number.
  const driftSuppressed = verdict._drift_suppressed || false;
  const sigs = driftSuppressed
    ? []
    : [verdict.verdict, verdict.key_risk ? `Risk: ${verdict.key_risk}` : null, verdict.stop_loss_explanation].filter(Boolean);

  return {
    ticker: pick.ticker, name: pick.name||pick.ticker, trust: total,
    grade: (trust.grade||"Strong").toUpperCase(), col, grad:`linear-gradient(90deg,${col},#0ea5e9)`,
    rec, rcls,
    // Trust pillars (original 3-pillar view)
    b: trust.business_score||0, bm:40, s: trust.smart_money_score||0, sm:35, m: trust.momentum_score||0, mm:25,
    // Multi-lens conviction data
    cvScore, cvRec: cl.recommendation || "",
    fundScore: cl.fundamental_score || 0,
    techScore: cl.technical_score || 0,
    anaScore: cl.analyst_score || 0,
    mixedSignals: cl.mixed_signals || false,
    filterResults: cl.filter_results || [],
    filtersPassed: cl.filters_passed || 0,
    filtersFailed: cl.filters_failed || 0,
    filtersUnknown: cl.filters_unknown || 0,
    sigs: sigs.length ? sigs : driftSuppressed
      ? ["Price moved since last scan — analysis text withheld to avoid contradictions. Scores and recommendation are current."]
      : ["Strong fundamentals across all three pillars."],
    potential: pick.is_dip
      // Part 2: the "dip" figure must be the DROP, never a positive number.
      // A post-peak dip can be UP on the week (surged, then pulled back) — so we
      // never fall back to a raw week_change; we use the actual pullback (the
      // more-negative of today vs week). A green % beside "dip" is a contradiction.
      ? (pick.dip_pct != null
          ? `${pick.dip_pct.toFixed(1)}% / ${(pick.dip_window||"5D").toLowerCase()}`
          : (()=>{ const drop=Math.min(pick.change_pct||0, pick.week_change||0);
                   return drop < 0 ? `${drop.toFixed(1)}% pullback` : "recent pullback"; })())
      : cvScore >= 80 ? "+50-80%" : cvScore >= 70 ? "+30-50%" : `+${Math.round((total-60)*1.2+15)}%`,
    entry: price > 0 ? `${curr}${(price*0.97).toFixed(0)}-${curr}${(price*1.03).toFixed(0)}` : "—",
    risk: cvScore >= 80 ? "LOW-MED" : total >= 80 ? "LOW-MED" : "MEDIUM",
    horizon: verdict.time_horizon || "12 months",
    is_dip: pick.is_dip || false,
    change_pct: pick.change_pct || 0,
    dip_pct: pick.dip_pct != null ? pick.dip_pct : null,
    dip_window: pick.dip_window || null,
    week_change: pick.week_change != null ? pick.week_change : null,
    safety_capped: pick.safety_capped || false,
    unwind: pick.unwind || false,
    price, curr,
    sector: pick.sector || "Other",
    situationLabel: trust.situation_label || null,
    situationNote: trust.situation_note || null,
    h6m: pick.h6m_change || 0,
    h1y: pick.h1y_change || 0,
    fullAnalysis: verdict.full_analysis || null,
  };
};

const mapDisq = d => ({ticker: d.ticker, name: d.name||d.ticker, score: d.trust_score||0, reason: d.reason||"Auto-disqualified by safety check.", unblock_condition: d.unblock_condition||null});
const mapStrategy = item => ({...item, col: item.color || "var(--indigo)"});

const buildDetailData = resp => {
  if (!resp) return null;
  const f = resp.fundamentals || {}, a = resp.analyst || {}, t = resp.trust || {}, v = resp.verdict || {};
  const price = (resp.price_data || {}).price || 0;
  const metrics = [];
  const revGrowth = f.revenue_growth;
  if (revGrowth != null && revGrowth !== 0) metrics.push({l:"Revenue Growth", v:`${(revGrowth*100).toFixed(0)}%`, s:"YoY"});
  if (f.gross_margins) metrics.push({l:"Gross Margin", v:`${(f.gross_margins*100).toFixed(0)}%`, s:f.gross_margins>0.5?"Strong":"Moderate"});
  if (f.pe_ratio) metrics.push({l:"P/E Ratio", v:`${f.pe_ratio}×`, s:f.pe_ratio>50?"Growth":"Value"});
  if (f.market_cap && f.market_cap > 0) {
    const mc = f.market_cap >= 1e12 ? `$${(f.market_cap/1e12).toFixed(1)}T` : f.market_cap >= 1e9 ? `$${(f.market_cap/1e9).toFixed(1)}B` : `$${(f.market_cap/1e6).toFixed(0)}M`;
    metrics.push({l:"Market Cap", v:mc, s:f.market_cap>=10e9?"Large Cap":f.market_cap>=2e9?"Mid Cap":"Small Cap"});
  }
  if (f.cash_runway_months) metrics.push({l:"Cash Runway", v:`${f.cash_runway_months} mo`, s:f.cash_runway_months<6?"At risk":"Safe"});
  if (f.debt_to_equity != null && f.debt_to_equity > 0) metrics.push({l:"Debt/Equity", v:`${f.debt_to_equity}×`, s:f.debt_to_equity<1?"Conservative":"Leveraged"});
  metrics.push({l:"Trust Score", v:t.total_score!=null?`${t.total_score}/100`:"No Data", s:t.grade||"—"});
  if (f.next_earnings_date) metrics.push({l:"Next Earnings", v:fmtEarnDate(f.next_earnings_date), s:"Upcoming"});
  while (metrics.length < 4) metrics.push({l:"—", v:"—", s:"—"});
  return {
    price,
    change: (resp.price_data || {}).change_pct || 0,
    perf: resp.history || {"1W":0,"1M":0,"3M":0,"6M":0,"1Y":0},
    chartPrices: (resp.history || {}).prices || [],
    w52Lo: f.w52_low || price*0.7, w52Hi: f.w52_high || price*1.3,
    aTarget: a.target_price||null, aLow: a.target_low||null, aHigh: a.target_high||null,
    aBuy: a.buy_count||0, aHold: a.hold_count||0, aSell: a.sell_count||0,
    metrics: metrics.slice(0,4),
    verdict: v.verdict || t.disqualify_reason || (t.grade==="Data Unavailable" ? "No reliable data source available for this exchange." : `Trust score ${t.total_score}/100 — ${t.grade}.`),
    fullAnalysis: v.full_analysis || null,
    news: resp.news || [],
  };
};

const genChart = (endPrice, perf, pts) => {
  const startPrice = endPrice / (1 + perf/100);
  const data = [];
  const now = new Date();
  const drift = (endPrice/startPrice)**(1/pts) - 1;
  let p = startPrice;
  for(let i=pts-1;i>=0;i--) {
    const d = new Date(now); d.setDate(d.getDate()-i);
    p = p * (1 + drift + (Math.random()-.48)*.025);
    data.push({date:d.toLocaleDateString('en-US',{month:'short',day:'numeric'}),price:Math.round(p*100)/100});
  }
  data[data.length-1].price = endPrice;
  return data;
};

// ── TOOLTIP ──────────────────────────────────────────
const Tip = ({active,payload}) => {
  if(!active||!payload?.length) return null;
  return (
    <div style={{background:"#0f172a",borderRadius:8,padding:"7px 11px"}}>
      <div style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:"#fff"}}>{payload[0].value?.toLocaleString("en-US")}</div>
      <div style={{fontFamily:"var(--mono)",fontSize:9,color:"rgba(255,255,255,.6)",marginTop:2}}>{payload[0].payload?.date}</div>
    </div>
  );
};

// ── MINI RING ────────────────────────────────────────
const Ring = ({score,col,size=56}) => {
  const r=size/2-5.5, c=2*Math.PI*r, f=score/100*c;
  return (
    <div style={{position:"relative",width:size,height:size,flexShrink:0}}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(15,23,42,.08)" strokeWidth="5"/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={col} strokeWidth="5"
          strokeLinecap="round" strokeDasharray={`${f} ${c}`}
          transform={`rotate(-90 ${size/2} ${size/2})`}
          style={{filter:`drop-shadow(0 0 5px ${col}44)`}}/>
      </svg>
      <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
        <span style={{fontFamily:"var(--mono)",fontSize:15,fontWeight:700,color:col,lineHeight:1}}>{score}</span>
        <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>/100</span>
      </div>
    </div>
  );
};

// ── SCORE DETAIL MINI OVERLAY ────────────────────────
function ScoreDetail({ticker, trust, grade, onClose}) {
  const [d, setD] = useState(null);
  const [loading, setLoading] = useState(true);
  const c = tc(trust);

  useEffect(() => {
    getStockTrust(ticker)
      .then(data => { setD(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, [ticker]);

  const b = d?.business_score ?? null;
  const s = d?.smart_money_score ?? null;
  const m = d?.momentum_score ?? null;

  return (
    <div className="score-modal" onClick={onClose}>
      <div className="score-box" onClick={e=>e.stopPropagation()}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:16}}>
          <div>
            <div style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:18,color:c}}>{trust}/100</div>
            <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",marginTop:2}}>{grade} · {ticker}</div>
          </div>
          <button onClick={onClose} style={{background:"var(--card2)",border:"none",borderRadius:8,padding:"5px 10px",fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",cursor:"pointer"}}>Close</button>
        </div>
        {loading ? (
          <div style={{textAlign:"center",padding:"16px 0",fontFamily:"var(--mono)",fontSize:11,color:"var(--t3)"}}>Loading…</div>
        ) : (
          <>
            <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1,marginBottom:12}}>Score Breakdown</div>
            {[
              {label:"Business Quality", val:b, max:40, col:"#5b72f8", desc:"Revenue, earnings, profitability"},
              {label:"Smart Money", val:s, max:35, col:"#7c3aed", desc:"Insider buying, institutional flow"},
              {label:"Momentum", val:m, max:25, col:"#0ea5e9", desc:"Analyst ratings, price action"},
            ].map(p=>(
              <div key={p.label} style={{marginBottom:14}}>
                <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                  <div>
                    <div style={{fontFamily:"var(--dm)",fontSize:12,fontWeight:600,color:"var(--t1)"}}>{p.label}</div>
                    <div style={{fontSize:9,color:"var(--t3)"}}>{p.desc}</div>
                  </div>
                  <span style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:p.col}}>{p.val!=null?`${p.val}/${p.max}`:"—"}</span>
                </div>
                <div style={{height:6,background:"rgba(15,23,42,.06)",borderRadius:3,overflow:"hidden"}}>
                  <div style={{height:"100%",width:`${p.val!=null?Math.round(p.val/p.max*100):0}%`,background:p.col,borderRadius:3,transition:"width .4s ease"}}/>
                </div>
              </div>
            ))}
            {d?.auto_disqualified && (
              <div style={{marginTop:8,padding:"8px 12px",background:"var(--rose2)",borderRadius:8,border:"1px solid #fca5a5",fontSize:11,color:"var(--rose)",lineHeight:1.5}}>
                ⚠ {d.disqualify_reason}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ── STOCK DETAIL OVERLAY ────────────────────────────
// ── FRAMEWORKS (analysis lenses) — shared display ────
const FW_COLORS = {emerald:"var(--emerald)",indigo:"var(--indigo)",amber:"var(--amber)",rose:"var(--rose)"};
function FrameworksSection({fw}){
  const [openK,setOpenK] = useState(null);
  if(!fw) return (
    <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,border:"1px solid rgba(91,114,248,.06)"}}>
      <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,marginBottom:6}}>🧮 Investment Frameworks</div>
      <div style={{fontSize:10,color:"var(--t3)"}}>Loading analysis lenses…</div>
    </div>
  );
  const frameworks = fw.frameworks || [];
  const s = fw.summary || {};
  const statusColor = f => f.status==="ok" ? (FW_COLORS[f.color]||"var(--t2)") : "var(--t3)";
  return (
    <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,border:"1px solid rgba(91,114,248,.06)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
        <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13}}>🧮 Investment Frameworks</div>
        <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>{s.ok||0} ✅ · {s.na||0} N/A · {s.insufficient||0} ?</span>
      </div>
      <div style={{fontSize:9,color:"var(--t3)",marginBottom:10,lineHeight:1.4}}>Analysis lenses, not recommendations. A stock can fail a lens and still be a reasonable holding.</div>
      {frameworks.map(f=>{
        const open = openK===f.key;
        const col = statusColor(f);
        return (
          <div key={f.key} style={{borderTop:"1px solid rgba(15,23,42,.05)"}}>
            <div onClick={()=>setOpenK(open?null:f.key)} style={{display:"flex",alignItems:"center",gap:8,padding:"9px 0",cursor:"pointer"}}>
              <div style={{minWidth:82}}><span style={{fontFamily:"var(--dm)",fontWeight:700,fontSize:11}}>{f.name}</span></div>
              <div style={{flex:1,minWidth:0}}>
                <span style={{fontFamily:"var(--mono)",fontSize:10.5,fontWeight:700,color:col}}>{f.status==="ok"||f.status==="na"?f.label:"Insufficient data"}</span>
              </div>
              <span style={{fontSize:10,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
            </div>
            {open && (
              <div style={{padding:"0 0 12px"}}>
                <div style={{fontSize:9,color:"var(--t3)",marginBottom:8,fontStyle:"italic"}}>{f.question}</div>
                {f.checks && (
                  <div style={{background:"var(--card2)",borderRadius:8,padding:"8px 10px",marginBottom:8}}>
                    {f.checks.map((c,i)=>(
                      <div key={i} style={{display:"flex",alignItems:"center",gap:6,padding:"2px 0"}}>
                        <span style={{fontSize:10}}>{c.met===true?"✅":c.met===false?"❌":"➖"}</span>
                        <span style={{flex:1,fontSize:10,color:c.met===true?"var(--t1)":"var(--t3)"}}>{c.label}</span>
                      </div>
                    ))}
                  </div>
                )}
                {f.inputs_used && f.inputs_used.length>0 && (
                  <div style={{background:"var(--card2)",borderRadius:8,padding:"8px 10px",marginBottom:8}}>
                    {f.inputs_used.map((inp,i)=>(
                      <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"2px 0",fontSize:10}}>
                        <span style={{color:"var(--t2)"}}>{inp.label}{inp.period?` · ${inp.period}`:""}</span>
                        <span style={{fontFamily:"var(--mono)",fontWeight:700,color:"var(--t1)"}}>{inp.value}</span>
                      </div>
                    ))}
                  </div>
                )}
                {f.applicability && <div style={{fontSize:10,color:"var(--t2)",lineHeight:1.5,marginBottom:6}}>{f.applicability}</div>}
                {(f.caveats||[]).map((cv,i)=>(
                  <div key={i} style={{color:"var(--amber)",fontSize:9.5,lineHeight:1.5,marginTop:3}}>{cv}</div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StockDetail({ticker,name,flag,price:price0,trust,rec,onClose}) {
  const [tf,setTf] = useState("3M");
  const [d, setD] = useState(null);
  const [dLoading, setDLoading] = useState(true);
  const [verdict, setVerdict] = useState(null);
  const [vLoading, setVLoading] = useState(true);
  const [fw, setFw] = useState(null);
  const tfs = ["1W","1M","3M","6M","1Y"];

  useEffect(() => {
    setDLoading(true);
    setVLoading(true);
    setVerdict(null);
    // Fast fetch: detail without AI
    getStockDetail(ticker)
      .then(data => { setD(buildDetailData(data)); setDLoading(false); })
      .catch(() => setDLoading(false));
    // Separate fetch: AI verdict (slow, loads independently)
    getStockVerdict(ticker)
      .then(v => { setVerdict(v); setVLoading(false); })
      .catch(() => setVLoading(false));
    // Frameworks (analysis lenses — independent of the recommendation)
    setFw(null);
    getFrameworksFor(ticker).then(setFw).catch(()=>{});
  }, [ticker]);

  // Prefer the price passed in; fall back to the fetched detail when the caller had none
  // (e.g. the Analogs/Frameworks/Pulse/Contracted lists pass price:0).
  const price = (typeof price0 === "number" && price0 > 0) ? price0 : ((d && d.price) || 0);
  const c = tc(trust);
  const curr = cu(ticker);
  const perf = d ? (d.perf[tf] || 0) : 0;
  const perfPos = perf >= 0;
  const pts = tf==="1W"?7:tf==="1M"?22:tf==="3M"?65:tf==="6M"?130:252;
  // Use real prices from backend; slice to timeframe
  const allPrices = d ? (d.chartPrices || []) : [];
  const chartData = allPrices.length > 0
    ? allPrices.slice(-pts)
    : (d ? genChart(price, perf, pts) : []);
  const chartMin = chartData.length ? Math.min(...chartData.map(p=>p.price))*.995 : price*0.9;
  const chartMax = chartData.length ? Math.max(...chartData.map(p=>p.price))*1.005 : price*1.1;
  const upside = d && d.aTarget && price ? (((d.aTarget-price)/price)*100).toFixed(0) : null;
  const aRange = d && d.aHigh && d.aLow ? (d.aHigh-d.aLow)||1 : 1;
  const aPos = d && d.aLow != null ? Math.min(100,Math.max(0,((price-d.aLow)/aRange*100))).toFixed(0) : 50;
  const aTPos = d && d.aTarget != null && d.aLow != null ? Math.min(100,Math.max(0,((d.aTarget-d.aLow)/aRange*100))).toFixed(0) : 70;
  const rRange = d && d.w52Hi && d.w52Lo ? (d.w52Hi-d.w52Lo)||1 : 1;
  const rPos = d && d.w52Lo != null ? Math.min(100,Math.max(0,((price-d.w52Lo)/rRange*100))).toFixed(0) : 50;

  return (
    <div style={{position:"fixed",inset:0,background:"rgba(15,23,42,.55)",zIndex:200,display:"flex",flexDirection:"column",justifyContent:"flex-end",backdropFilter:"blur(4px)",maxWidth:400,margin:"0 auto"}}>
      <div style={{background:"var(--bg)",borderRadius:"24px 24px 0 0",maxHeight:"94vh",overflowY:"auto",scrollbarWidth:"none",animation:"slideUp .3s cubic-bezier(.32,.72,0,1)"}}>

        {/* Header */}
        <div style={{background:"linear-gradient(135deg,#4f68f0,#0ea5e9)",padding:"16px 18px 20px",borderRadius:"24px 24px 0 0",position:"sticky",top:0,zIndex:10}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
            <div style={{width:36,height:4,background:"rgba(255,255,255,.4)",borderRadius:2,margin:"0 auto"}}/>
            <button onClick={onClose} style={{position:"absolute",right:14,top:12,background:"rgba(255,255,255,.2)",border:"1px solid rgba(255,255,255,.3)",borderRadius:8,color:"#fff",fontWeight:700,fontSize:14,width:28,height:28,cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",lineHeight:1}}>✕</button>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
            <div>
              <div style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:22,color:"#fff",lineHeight:1}}>{ticker}</div>
              <div style={{fontSize:11,color:"rgba(255,255,255,.7)",marginTop:2}}>{name}</div>
              <div style={{display:"flex",alignItems:"center",gap:6,marginTop:5}}>
                <span style={{fontSize:13}}>{flag}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:9,background:"rgba(255,255,255,.2)",color:"#fff",border:"1px solid rgba(255,255,255,.3)",padding:"3px 10px",borderRadius:5,fontWeight:700}}>{rec}</span>
              </div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontFamily:"var(--mono)",fontSize:28,fontWeight:700,color:"#fff",letterSpacing:-1,lineHeight:1}}>{curr}{price.toLocaleString("en-US")}</div>
              <div style={{display:"flex",alignItems:"center",justifyContent:"flex-end",gap:5,marginTop:4}}>
                <span style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:600,padding:"2px 8px",borderRadius:4,background:perfPos?"rgba(5,150,105,.2)":"rgba(225,29,72,.2)",color:perfPos?"#4ade80":"#fca5a5"}}>
                  {perfPos?"▲":"▼"}{Math.abs(perf).toFixed(1)}%
                </span>
                <span style={{fontFamily:"var(--mono)",fontSize:11,color:"rgba(255,255,255,.6)"}}>{tf}</span>
              </div>
            </div>
          </div>
          <div style={{display:"flex",background:"rgba(255,255,255,.15)",borderRadius:20,padding:3,marginTop:12}}>
            {tfs.map(t=>(
              <button key={t} onClick={()=>setTf(t)} style={{flex:1,padding:"5px 2px",border:"none",borderRadius:16,fontFamily:"var(--mono)",fontSize:10,fontWeight:600,cursor:"pointer",background:tf===t?"rgba(255,255,255,.95)":"transparent",color:tf===t?"var(--indigo)":"rgba(255,255,255,.65)",transition:"all .2s"}}>
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Chart */}
        {dLoading && <div style={{padding:"40px",textAlign:"center",fontFamily:"var(--mono)",fontSize:11,color:"var(--t3)"}}>Loading analysis...</div>}
        {!dLoading && <div style={{background:"var(--white)",paddingTop:14}}>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={150}>
              <AreaChart data={chartData} margin={{top:4,right:0,left:0,bottom:0}}>
                <defs>
                  <linearGradient id="dg" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={perfPos?"#5b72f8":"#e11d48"} stopOpacity={.15}/>
                    <stop offset="95%" stopColor={perfPos?"#5b72f8":"#e11d48"} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="date" hide/>
                <YAxis domain={[chartMin,chartMax]} hide/>
                <Tooltip content={<Tip/>} cursor={{stroke:"rgba(91,114,248,.2)",strokeWidth:1}}/>
                <Area type="monotone" dataKey="price" stroke={perfPos?"#5b72f8":"#e11d48"} strokeWidth={2} fill="url(#dg)" dot={false} activeDot={{r:4,fill:perfPos?"#5b72f8":"#e11d48",strokeWidth:0}}/>
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div style={{height:150,display:"flex",alignItems:"center",justifyContent:"center",color:"var(--t3)",fontSize:11,fontFamily:"var(--mono)"}}>No chart data</div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",padding:"0 16px 14px",borderBottom:"1px solid var(--t4)"}}>
            {tfs.map(t=>{
              const v=d ? (d.perf[t]||0) : 0; const act=t===tf;
              return (
                <div key={t} style={{textAlign:"center",cursor:"pointer",opacity:act?1:.6}} onClick={()=>setTf(t)}>
                  <div style={{fontFamily:"var(--mono)",fontSize:8,color:act?"var(--indigo)":"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:4}}>{t}</div>
                  <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:v>=0?"var(--emerald)":"var(--rose)"}}>{v>=0?"+":""}{v}%</div>
                </div>
              );
            })}
          </div>
        </div>}

        {/* Body */}
        <div style={{padding:"14px 16px 40px"}}>

          {/* 52-week */}
          {d && <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,marginBottom:10,border:"1px solid rgba(91,114,248,.06)"}}>
            <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,marginBottom:12}}>📊 52-Week Range</div>
            <div style={{height:6,background:"var(--t4)",borderRadius:3,position:"relative",margin:"8px 0"}}>
              <div style={{position:"absolute",top:0,left:0,height:"100%",width:`${rPos}%`,background:"linear-gradient(90deg,var(--indigo),var(--sky))",borderRadius:3}}/>
              <div style={{position:"absolute",top:"50%",left:`${rPos}%`,transform:"translate(-50%,-50%)",width:14,height:14,background:"var(--white)",border:"2.5px solid var(--indigo)",borderRadius:"50%",boxShadow:"0 2px 6px rgba(91,114,248,.3)"}}/>
            </div>
            <div style={{display:"flex",justifyContent:"space-between",marginTop:6}}>
              <div>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>52W Low</div>
                <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:600,color:"var(--rose)",marginTop:2}}>{curr}{(d.w52Lo||0).toLocaleString("en-US")}</div>
              </div>
              <div style={{textAlign:"center"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>Current</div>
                <div style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,marginTop:2}}>{curr}{price.toLocaleString("en-US")}</div>
              </div>
              <div style={{textAlign:"right"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>52W High</div>
                <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:600,color:"var(--emerald)",marginTop:2}}>{curr}{(d.w52Hi||0).toLocaleString("en-US")}</div>
              </div>
            </div>
          </div>}

          {/* AI Analysis */}
          <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,marginBottom:10,border:"1px solid rgba(91,114,248,.06)"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:12}}>
              <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13}}>🤖 AI Analysis</div>
              <div style={{display:"flex",gap:5,flexWrap:"wrap",justifyContent:"flex-end"}}>
                {["Finnhub","yfinance"].map(src=>(
                  <span key={src} style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",background:"var(--card2)",padding:"2px 5px",borderRadius:3}}>{src}</span>
                ))}
                {(ticker.endsWith(".NS")||ticker.endsWith(".BO"))&&<span style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",background:"var(--card2)",padding:"2px 5px",borderRadius:3}}>NSE</span>}
              </div>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:12}}>
              <Ring score={trust} col={c} size={60}/>
              <div>
                <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15,color:c}}>{tg(trust)} · {trust}/100</div>
                <div style={{fontSize:11,color:"var(--t2)",marginTop:2}}>3 pillars · Updated today</div>
              </div>
            </div>
            <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.65,padding:"10px 12px",background:"var(--card2)",borderRadius:8,borderLeft:`3px solid ${c}`}}>
              {vLoading
                ? <span style={{color:"var(--t3)"}}>Analysing with AI… <span style={{animation:"pr 1s infinite",display:"inline-block"}}>●</span></span>
                : (verdict?.full_analysis || verdict?.verdict || (d && d.fullAnalysis) || (d && d.verdict) || "Analysis unavailable — check back shortly.")}
            </div>
            {!vLoading && verdict?._generated_at && (() => {
              const ms = Date.now() - new Date(verdict._generated_at.endsWith('Z') ? verdict._generated_at : verdict._generated_at + 'Z').getTime();
              const mins = Math.max(0, Math.round(ms / 60000));
              return (
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:4,letterSpacing:.3}}>
                  AI analysis updated {mins < 1 ? "just now" : `${mins} min ago`}
                </div>
              );
            })()}
            {!vLoading && verdict?.recommendation && (
              <div style={{display:"flex",gap:8,marginTop:10,flexWrap:"wrap",alignItems:"center"}}>
                <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,padding:"3px 8px",borderRadius:4,
                  background:verdict.recommendation.includes("buy")?"var(--emerald2)":verdict.recommendation.includes("sell")?"var(--rose2)":"var(--amber2)",
                  color:verdict.recommendation.includes("buy")?"var(--emerald)":verdict.recommendation.includes("sell")?"var(--rose)":"var(--amber)"}}>
                  {verdict.recommendation.replace("_"," ").toUpperCase()}
                </span>
                {verdict.confidence_pct && <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",padding:"3px 6px"}}>{verdict.confidence_pct}% confidence</span>}
              </div>
            )}
            {!vLoading && verdict?.key_risk && (
              <div style={{marginTop:10,paddingTop:9,borderTop:"1px solid var(--t4)"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:3}}>Key Risk</div>
                <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.5}}>{verdict.key_risk}</div>
              </div>
            )}
            {!vLoading && verdict?.stop_loss_explanation && (
              <div style={{marginTop:8}}>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:3}}>Stop Loss</div>
                <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.5}}>{verdict.stop_loss_explanation}</div>
              </div>
            )}
          </div>

          {/* Forecast — only if analyst data available */}
          {d && d.aTarget && <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,marginBottom:10,border:"1px solid rgba(91,114,248,.06)"}}>
            <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,marginBottom:12}}>🎯 12-Month Analyst Forecast</div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:12}}>
              <div>
                <div style={{fontFamily:"var(--mono)",fontSize:24,fontWeight:700,color:"var(--indigo)",letterSpacing:-1,lineHeight:1}}>{curr}{d.aTarget.toLocaleString("en-US")}</div>
                <div style={{fontSize:10,color:"var(--t3)",marginTop:2}}>Consensus price target</div>
              </div>
              {upside && <div style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:"var(--emerald)",background:"var(--emerald2)",padding:"5px 12px",borderRadius:20,border:"1px solid #a7f3d0"}}>{upside >= 0 ? "+" : ""}{upside}% upside</div>}
            </div>
            {d.aLow && d.aHigh && <>
              <div style={{height:8,background:"var(--t4)",borderRadius:4,position:"relative",margin:"6px 0 8px"}}>
                <div style={{position:"absolute",top:0,left:0,width:"100%",height:"100%",background:"linear-gradient(90deg,rgba(91,114,248,.1),rgba(91,114,248,.2))",borderRadius:4}}/>
                <div style={{position:"absolute",top:"50%",left:`${aPos}%`,transform:"translate(-50%,-50%)",width:14,height:14,background:"var(--t1)",border:"2px solid #fff",borderRadius:"50%"}}/>
                <div style={{position:"absolute",top:"50%",left:`${aTPos}%`,transform:"translate(-50%,-50%)",width:16,height:16,background:"var(--indigo)",border:"2.5px solid #fff",borderRadius:"50%",boxShadow:"0 2px 8px rgba(91,114,248,.4)"}}/>
              </div>
              <div style={{display:"flex",justifyContent:"space-between",marginBottom:12}}>
                <div><div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>Low</div><div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:600}}>{curr}{d.aLow.toLocaleString("en-US")}</div></div>
                <div style={{textAlign:"center"}}><div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--indigo)",fontWeight:600}}>Now</div><div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:"var(--indigo)"}}>{curr}{price.toLocaleString("en-US")}</div></div>
                <div style={{textAlign:"right"}}><div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>High</div><div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:600}}>{curr}{d.aHigh.toLocaleString("en-US")}</div></div>
              </div>
            </>}
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8,marginBottom:10}}>
              {[{n:d.aBuy,l:"Buy",c:"var(--emerald)"},{n:d.aHold,l:"Hold",c:"var(--amber)"},{n:d.aSell,l:"Sell",c:"var(--rose)"}].map((a,i)=>(
                <div key={i} style={{background:"var(--card2)",borderRadius:9,padding:10,textAlign:"center"}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:22,fontWeight:700,color:a.c,lineHeight:1}}>{a.n}</div>
                  <div style={{fontSize:10,color:"var(--t3)",marginTop:3}}>{a.l}</div>
                </div>
              ))}
            </div>
            <div style={{fontSize:10,color:"var(--t3)",lineHeight:1.5,textAlign:"center",padding:"8px 12px",background:"var(--card2)",borderRadius:8,fontStyle:"italic"}}>Analyst targets are estimates, not guarantees. One input among many.</div>
          </div>}

          {/* Metrics */}
          {d && <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,marginBottom:10,border:"1px solid rgba(91,114,248,.06)"}}>
            <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,marginBottom:12}}>📈 Key Metrics</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
              {d.metrics.map((m,i)=>(
                <div key={i} style={{background:"var(--card2)",borderRadius:9,padding:"10px 12px",border:"1px solid rgba(15,23,42,.04)"}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:5}}>{m.l}</div>
                  <div style={{fontFamily:"var(--mono)",fontSize:16,fontWeight:700,color:"var(--t1)"}}>{m.v}</div>
                  <div style={{fontSize:10,color:"var(--t3)",marginTop:2}}>{m.s}</div>
                </div>
              ))}
            </div>
          </div>}

          {/* Frameworks (analysis lenses — never change the recommendation) */}
          <FrameworksSection fw={fw}/>

          {/* News */}
          {d && d.news && d.news.length > 0 && (
            <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadowsm)",padding:14,border:"1px solid rgba(91,114,248,.06)"}}>
              <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,marginBottom:10}}>📰 Recent News</div>
              {d.news.map((n,i)=>(
                <div key={i} style={{paddingBottom:9,marginBottom:9,borderBottom:i<d.news.length-1?"1px solid var(--t4)":"none"}}>
                  {n.url ? (
                    <a href={n.url} target="_blank" rel="noopener noreferrer"
                       style={{display:"block",fontSize:11,color:"var(--sky)",lineHeight:1.45,marginBottom:3,textDecoration:"none",cursor:"pointer"}}>
                      {n.headline} <span style={{fontSize:9,whiteSpace:"nowrap"}}>↗ Read</span>
                    </a>
                  ) : (
                    <div style={{fontSize:11,color:"var(--t1)",lineHeight:1.45,marginBottom:3}}>{n.headline}</div>
                  )}
                  <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{n.source}</div>
                </div>
              ))}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}

// Earnings data now comes from API props — no hardcoded data

function EarningsCard({e,onTap}) {
  const isToday=e.date==="Today";
  const pnl=e.inPortfolio?(e.currentPrice-e.buyPrice)*e.shares:null;
  return(
    <div onClick={onTap} style={{background:"var(--white)",borderRadius:11,
      border:`1px solid ${isToday?"rgba(225,29,72,.14)":"rgba(15,23,42,.06)"}`,
      padding:"10px 13px",marginBottom:8,cursor:"pointer",boxShadow:"var(--shadowsm)"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:5}}>
        <div style={{display:"flex",alignItems:"center",gap:5}}>
          <span style={{fontSize:11}}>{e.flag}</span>
          <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13}}>{e.ticker}</span>
          <span style={{fontFamily:"var(--mono)",fontSize:8,color:isToday?"var(--rose)":"var(--t3)",
            background:isToday?"var(--rose2)":"var(--card2)",padding:"2px 6px",borderRadius:4,fontWeight:600}}>{e.date}</span>
          {e.preMarketChg&&<span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,
            color:e.preMarketChg>=0?"var(--emerald)":"var(--rose)",
            background:e.preMarketChg>=0?"var(--emerald2)":"var(--rose2)",
            padding:"2px 6px",borderRadius:4}}>PM {e.preMarketChg>0?"+":""}{e.preMarketChg}%</span>}
        </div>
        <span style={{fontSize:10,color:"var(--t3)"}}>›</span>
      </div>
      <div style={{fontSize:10,color:"var(--t2)",lineHeight:1.4,marginBottom:pnl!=null?6:0}}>{e.note}</div>
      {pnl!=null&&(
        <div style={{display:"flex",gap:10,paddingTop:6,borderTop:"1px solid rgba(15,23,42,.05)"}}>
          <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>Your position</span>
          <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:600,color:pnl>=0?"var(--emerald)":"var(--rose)"}}>
            {pnl>=0?"+$":"-$"}{Math.abs(pnl).toFixed(0)}</span>
          <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{e.shares} @ ${e.buyPrice}</span>
        </div>
      )}
    </div>
  );
}

function EarningsDetail({e,onBack,onClose}) {
  const pnl=e.inPortfolio?(e.currentPrice-e.buyPrice)*e.shares:null;
  const isToday=e.date==="Today";
  const hasPop=e.preMarketChg&&e.preMarketChg>8;
  const action=e.isUrgent
    ?{label:"⚠️ Risk Signals Active",color:"var(--rose)",bg:"var(--rose2)",detail:"Multiple risk signals flagged by our system. Historical data suggests this pattern warrants careful review — not financial advice, please do your own research."}
    :hasPop&&isToday
    ?{label:"⚠️ Pre-market Pop",color:"var(--rose)",bg:"var(--rose2)",detail:"Pre-market move active on a risk-flagged stock. Historical data suggests these moves can be short-lived — worth reviewing your situation carefully before making any decision."}
    :isToday
    ?{label:"Hold — watch results",color:"var(--amber)",bg:"var(--amber2)",detail:"Earnings today. Monitor results carefully. Have a clear plan: set a stop loss if results disappoint."}
    :{label:"Hold through earnings",color:"var(--emerald)",bg:"var(--emerald2)",detail:"High trust stock with upcoming earnings. Hold with confidence. Review guidance commentary after results."};
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(15,23,42,.55)",zIndex:201,
      display:"flex",flexDirection:"column",justifyContent:"flex-end",
      backdropFilter:"blur(4px)",maxWidth:400,margin:"0 auto"}} onClick={onClose}>
      <div onClick={ev=>ev.stopPropagation()}
        style={{background:"var(--bg)",borderRadius:"22px 22px 0 0",maxHeight:"92vh",
          overflowY:"auto",scrollbarWidth:"none",animation:"slideUp .3s cubic-bezier(.32,.72,0,1)"}}>
        <div style={{background:"linear-gradient(135deg,#4f68f0,#0ea5e9)",padding:"14px 16px 16px",borderRadius:"22px 22px 0 0"}}>
          <div style={{display:"flex",justifyContent:"center",marginBottom:10}}>
            <div style={{width:32,height:4,background:"rgba(255,255,255,.4)",borderRadius:2}}/>
          </div>
          <button onClick={onBack} style={{background:"rgba(255,255,255,.2)",border:"none",color:"#fff",
            borderRadius:8,padding:"4px 10px",fontFamily:"var(--mono)",fontSize:10,cursor:"pointer",marginBottom:8}}>← Back</button>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontSize:14}}>{e.flag}</span>
                <span style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:20,color:"#fff"}}>{e.ticker}</span>
                {e.preMarketChg&&<span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,
                  color:e.preMarketChg>=0?"#4ade80":"#fca5a5",background:"rgba(255,255,255,.18)",
                  padding:"3px 8px",borderRadius:5}}>PM {e.preMarketChg>0?"+":""}{e.preMarketChg}%</span>}
              </div>
              <div style={{fontSize:11,color:"rgba(255,255,255,.7)",marginTop:2}}>{e.name} · {e.time} · {e.date}</div>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontFamily:"var(--mono)",fontSize:20,fontWeight:700,color:"#fff"}}>${e.currentPrice}</div>
            </div>
          </div>
        </div>
        <div style={{padding:"14px 16px 36px"}}>
          {isToday&&(
            <div style={{background:hasPop?"rgba(225,29,72,.06)":"rgba(217,119,6,.06)",
              border:`1px solid ${hasPop?"rgba(225,29,72,.15)":"rgba(217,119,6,.15)"}`,
              borderRadius:10,padding:"10px 12px",marginBottom:12}}>
              <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12,
                color:hasPop?"var(--rose)":"var(--amber)",marginBottom:3}}>
                {hasPop?"⚡ Pre-market pop — risk signals active":"⏳ Results pending — due before open"}</div>
              <div style={{fontSize:10,color:"var(--t2)",lineHeight:1.5}}>{e.note}</div>
            </div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
            {[
              {l:"EPS Estimate",v:e.epsEst!=null?`$${e.epsEst}`:"—",s:"analyst consensus"},
              {l:"Revenue Est.",v:e.revEst!=null?(e.revEst>=1e9?`$${(e.revEst/1e9).toFixed(1)}B`:e.revEst>=1e6?`$${(e.revEst/1e6).toFixed(0)}M`:`$${e.revEst}`):"—",s:"analyst estimate"},
            ].map((m,i)=>(
              <div key={i} style={{background:"var(--white)",borderRadius:9,padding:"10px 12px",border:"1px solid rgba(15,23,42,.07)"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:4}}>{m.l}</div>
                <div style={{fontFamily:"var(--mono)",fontSize:16,fontWeight:700,color:m.v==="—"?"var(--t3)":"var(--t1)"}}>{m.v}</div>
                <div style={{fontSize:9,color:"var(--t3)",marginTop:1}}>{m.s}</div>
              </div>
            ))}
          </div>
          {/* Analyst consensus */}
          {(e.analystBuy+e.analystHold+e.analystSell)>0&&(
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:12}}>
              {[{l:"Buy",v:e.analystBuy,c:"var(--emerald)"},{l:"Hold",v:e.analystHold,c:"var(--amber)"},{l:"Sell",v:e.analystSell,c:"var(--rose)"}].map((m,i)=>(
                <div key={i} style={{background:"var(--white)",borderRadius:8,padding:"6px",textAlign:"center",border:"1px solid rgba(15,23,42,.06)"}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:14,fontWeight:700,color:m.c}}>{m.v}</div>
                  <div style={{fontSize:8,color:"var(--t3)",marginTop:1}}>analysts {m.l.toLowerCase()}</div>
                </div>
              ))}
            </div>
          )}
          <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1,marginBottom:7}}>Earnings history</div>
          <div style={{background:"var(--white)",borderRadius:9,overflow:"hidden",border:"1px solid rgba(15,23,42,.07)",marginBottom:12}}>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",padding:"5px 12px",background:"rgba(15,23,42,.018)",borderBottom:"1px solid rgba(15,23,42,.05)"}}>
              {["Quarter","Est","Actual",""].map((h,i)=>(
                <span key={i} style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,textAlign:i>0?"center":"left"}}>{h}</span>
              ))}
            </div>
            {(e.history||[]).map((h,i)=>(
              <div key={i} style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",padding:"8px 12px",borderBottom:i<e.history.length-1?"1px solid rgba(15,23,42,.04)":"none",alignItems:"center"}}>
                <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)"}}>{h.q}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",textAlign:"center"}}>{h.epsEst}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:600,color:h.beat?"var(--emerald)":"var(--rose)",textAlign:"center"}}>{h.epsAct}</span>
                <span style={{fontSize:11,textAlign:"center"}}>{h.beat?"✅":"❌"}</span>
              </div>
            ))}
          </div>
          {e.inPortfolio&&(
            <div style={{background:"var(--white)",borderRadius:9,padding:"10px 12px",border:"1px solid rgba(15,23,42,.07)",marginBottom:12}}>
              <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:8}}>Your position</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
                {[{l:"Shares",v:e.shares},{l:"Bought at",v:`$${e.buyPrice}`},{l:"P&L",v:pnl!=null?`${pnl>=0?"+$":"-$"}${Math.abs(pnl).toFixed(0)}`:"—"}].map((m,i)=>(
                  <div key={i} style={{textAlign:"center"}}>
                    <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",marginBottom:3}}>{m.l}</div>
                    <div style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:m.l==="P&L"?(pnl>=0?"var(--emerald)":"var(--rose)"):"var(--t1)"}}>{m.v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{background:action.bg,border:`1px solid ${action.color}33`,borderRadius:10,padding:"11px 13px",marginBottom:12,borderLeft:`3px solid ${action.color}`}}>
            <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,color:action.color,marginBottom:4}}>{action.label}</div>
            <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.55}}>{action.detail}</div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
            <button style={{padding:"11px",borderRadius:10,border:"none",cursor:"pointer",
              background:action.color==="var(--rose)"?"var(--rose)":"var(--indigo)",
              color:"#fff",fontFamily:"var(--dm)",fontSize:12,fontWeight:700}}>
              View Full Analysis →</button>
            <button style={{padding:"11px",borderRadius:10,border:"1px solid var(--t4)",cursor:"pointer",
              background:"var(--white)",color:"var(--t2)",fontFamily:"var(--dm)",fontSize:12,fontWeight:600}}>
              Set Price Alert</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function EarningsIntel({earnings, onClose}) {
  const [sel,setSel]=useState(null);
  const list = earnings || [];
  const today=list.filter(e=>e.date==="Today");
  const upcoming=list.filter(e=>e.date!=="Today");
  if(sel)return <EarningsDetail e={sel} onBack={()=>setSel(null)} onClose={onClose}/>;
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(15,23,42,.55)",zIndex:200,
      display:"flex",flexDirection:"column",justifyContent:"flex-end",
      backdropFilter:"blur(4px)",maxWidth:400,margin:"0 auto"}} onClick={onClose}>
      <div onClick={e=>e.stopPropagation()}
        style={{background:"var(--bg)",borderRadius:"22px 22px 0 0",maxHeight:"88vh",
          overflowY:"auto",scrollbarWidth:"none",animation:"slideUp .3s cubic-bezier(.32,.72,0,1)"}}>
        <div style={{padding:"14px 16px 10px",borderBottom:"1px solid var(--t4)",
          position:"sticky",top:0,background:"var(--bg)",zIndex:5}}>
          <div style={{display:"flex",justifyContent:"center",marginBottom:10}}>
            <div style={{width:32,height:4,background:"var(--t4)",borderRadius:2}}/>
          </div>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
            <div>
              <div style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:16}}>Earnings Watch</div>
              <div style={{fontSize:10,color:"var(--t3)",marginTop:1}}>Tap any stock for results analysis + your action</div>
            </div>
            <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--emerald)",
              background:"var(--emerald2)",border:"1px solid #a7f3d0",padding:"2px 8px",borderRadius:8}}>Live</span>
          </div>
        </div>
        <div style={{padding:"12px 16px 30px"}}>
          {today.length>0&&(
            <>
              <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8}}>
                <div style={{width:3,height:11,borderRadius:1,background:"var(--rose)"}}/>
                <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:"var(--rose)",textTransform:"uppercase",letterSpacing:.8}}>Today · Pending</span>
              </div>
              {today.map((e,i)=><EarningsCard key={i} e={e} onTap={()=>setSel(e)}/>)}
            </>
          )}
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8,marginTop:14}}>
            <div style={{width:3,height:11,borderRadius:1,background:"var(--indigo)"}}/>
            <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:"var(--indigo)",textTransform:"uppercase",letterSpacing:.8}}>Upcoming</span>
          </div>
          {upcoming.map((e,i)=><EarningsCard key={i} e={e} onTap={()=>setSel(e)}/>)}
        </div>
      </div>
    </div>
  );
}

// ── PORTFOLIO ARC ────────────────────────────────────
function PortfolioArc({positions, summary}) {
  const s = summary || {};
  // Use backend-calculated SEK values directly
  const valSEK = s.total_value_sek || 0;
  const investedSEK = s.total_invested_sek || 0;
  const pnlSEK = s.total_pnl_sek || 0;
  const pnlPct = s.total_pnl_pct || 0;
  const size=120, stroke=10, r=size/2-stroke;
  const circ=2*Math.PI*r, f=Math.min(investedSEK > 0 ? valSEK/investedSEK : 0, 1)*circ;
  return (
    <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadow)",padding:"13px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:14}}>
      <div style={{position:"relative",width:size,height:size,flexShrink:0}}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <defs><linearGradient id="ag" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stopColor="#5b72f8"/><stop offset="100%" stopColor="#0ea5e9"/></linearGradient></defs>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(91,114,248,.1)" strokeWidth={stroke} strokeLinecap="round"/>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="url(#ag)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={`${f} ${circ}`} transform={`rotate(-90 ${size/2} ${size/2})`} style={{filter:"drop-shadow(0 0 8px rgba(91,114,248,.3))"}}/>
        </svg>
        <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
          <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5}}>Value</div>
          <div style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:"var(--t1)",letterSpacing:-1,lineHeight:1}}>{fmtSEKCompact(valSEK)}</div>
          <div style={{fontFamily:"var(--mono)",fontSize:10,color:pnlSEK>=0?"var(--emerald)":"var(--rose)",marginTop:2}}>{pnlSEK>=0?"▲":"▼"}{Math.abs(pnlPct).toFixed(1)}%</div>
        </div>
      </div>
      <div style={{flex:1}}>
        <div style={{display:"flex",justifyContent:"space-between",marginBottom:7}}>
          <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13}}>My Portfolio</span>
          <span style={{fontSize:11,color:"var(--indigo)",fontWeight:500,cursor:"pointer"}}>View all →</span>
        </div>
        {[
          {l:"Invested",v:fmtSEKCompact(investedSEK),c:"var(--t2)"},
          {l:"Total P&L",v:`${pnlSEK>=0?"+":"-"}${fmtSEKCompact(pnlSEK)}`,c:pnlSEK>=0?"var(--emerald)":"var(--rose)"},
        ].map((s,i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",paddingTop:5,borderTop:i>0?"1px solid rgba(15,23,42,.04)":"none"}}>
            <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5}}>{s.l}</span>
            <span style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.c}}>{s.v}</span>
          </div>
        ))}
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",paddingTop:5,borderTop:"1px solid rgba(15,23,42,.04)"}}>
          <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5}}>Positions</span>
          <div style={{display:"flex",alignItems:"center",gap:8}}>
            {(() => {
              const all = positions || [];
              const us = all.filter(s=>s.flag==="🇺🇸").length;
              const eu = all.filter(s=>s.flag==="🇪🇺").length;
              const ind = all.filter(s=>s.flag==="🇮🇳").length;
              return [{flag:"🇺🇸",count:us},{flag:"🇪🇺",count:eu},{flag:"🇮🇳",count:ind}]
                .filter(m=>m.count>0)
                .map((m,i)=>(
                  <span key={i} style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:"var(--t1)"}}>{m.flag}{m.count}</span>
                ));
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── HOME SCREEN ──────────────────────────────────────
function HomeScreen({positions, summary, earnings, market, onEarnings}) {
  const todayEarnings = (earnings||[]).filter(e=>e.date==="Today");
  const upcomingEarnings = (earnings||[]).filter(e=>e.date!=="Today"&&e.date!=="—");
  const sessions = market?.market_sessions || {};
  const indices = [
    {flag:"🇺🇸", name:"S&P 500",    d:market?.sp500,  sessKey:"us"},
    {flag:"🇺🇸", name:"Nasdaq",     d:market?.nasdaq, sessKey:"us"},
    {flag:"🇪🇺", name:"DAX",        d:market?.dax,    sessKey:"eu"},
    {flag:"🇮🇳", name:"India (NSE)",d:market?.nifty,  sessKey:"in"},
  ];
  return (
    <div className="pad" style={{paddingTop:12}}>
      <PortfolioArc positions={positions} summary={summary}/>

      {/* Earnings Watch card */}
      <div onClick={onEarnings} style={{background:"var(--white)",borderRadius:12,
        boxShadow:"var(--shadow)",marginBottom:10,overflow:"hidden",cursor:"pointer",
        border:"1px solid rgba(91,114,248,.08)"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",
          padding:"10px 14px",borderBottom:todayEarnings.length>0?"1px solid rgba(15,23,42,.05)":"none"}}>
          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <span style={{fontSize:14}}>📅</span>
            <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13}}>Earnings Watch</span>
            {todayEarnings.length>0&&<span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,
              color:"var(--rose)",background:"var(--rose2)",border:"1px solid #fca5a5",
              padding:"2px 7px",borderRadius:8,animation:"pr 1.5s infinite"}}>{todayEarnings.length} today</span>}
          </div>
          <span style={{fontSize:11,color:"var(--indigo)",fontWeight:500}}>View all →</span>
        </div>
        {todayEarnings.length>0&&(
          <div style={{padding:"8px 14px 10px"}}>
            {todayEarnings.map((e,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:i<todayEarnings.length-1?6:0}}>
                <span style={{fontSize:10}}>{e.flag}</span>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12,color:"var(--rose)"}}>{e.ticker}</span>
                {e.preMarketChg&&<span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,
                  color:e.preMarketChg>=0?"var(--emerald)":"var(--rose)",
                  background:e.preMarketChg>=0?"var(--emerald2)":"var(--rose2)",
                  padding:"2px 6px",borderRadius:4}}>PM {e.preMarketChg>0?"+":""}{e.preMarketChg}%</span>}
                <span style={{fontSize:10,color:"var(--t2)",flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{e.note.split('.')[0]}</span>
              </div>
            ))}
          </div>
        )}
        {todayEarnings.length===0 && upcomingEarnings.length>0 && (
          <div style={{padding:"8px 14px 10px"}}>
            {upcomingEarnings.slice(0,2).map((e,i)=>(
              <div key={i} style={{display:"flex",alignItems:"center",gap:7,marginBottom:i<1?5:0}}>
                <span style={{fontSize:10}}>{e.flag}</span>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:11,color:"var(--t2)"}}>{e.ticker}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",background:"var(--card2)",padding:"2px 5px",borderRadius:3}}>{e.date}</span>
                <span style={{fontSize:9,color:"var(--t3)",flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{e.note?.split('.')[0]}</span>
              </div>
            ))}
          </div>
        )}
        {todayEarnings.length===0 && upcomingEarnings.length===0 && (
          <div style={{padding:"8px 14px 10px",fontSize:10,color:"var(--t3)",fontStyle:"italic"}}>
            No earnings this week for your tracked stocks
          </div>
        )}
      </div>

      {/* Markets Today — session-aware index table */}
      <div className="mkt-card b" style={{marginBottom:14}}>
        <div className="mk-label">Markets Today</div>
        {indices.map((m,i)=>{
          const chg = m.d?.change_pct;
          const up  = chg != null ? chg >= 0 : true;
          const val = chg != null ? `${up?"+":""}${chg.toFixed(1)}%` : "—";
          const sess   = sessions[m.sessKey];
          const isOpen = sess?.state === "open";
          return (
            <div key={i} style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:4}}>
              <span style={{fontSize:10,color:"var(--t2)"}}>{m.flag} {m.name}</span>
              {isOpen || !sess
                ? <span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:600,color:up?"var(--emerald)":"var(--rose)"}}>{val}</span>
                : <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{sess?.label||"Closed"}</span>
              }
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── FMP PROFILE CARD (Data Unavailable enrichment) ───
function FmpProfileCard({p}) {
  if (!p) return null;
  const fmtCap = v => {
    if (!v) return null;
    if (v >= 1e12) return `$${(v/1e12).toFixed(1)}T`;
    if (v >= 1e9)  return `$${(v/1e9).toFixed(1)}B`;
    if (v >= 1e6)  return `$${(v/1e6).toFixed(0)}M`;
    return `$${v}`;
  };
  return (
    <div style={{background:"var(--card2)",borderRadius:8,padding:"8px 10px",marginTop:6,border:"1px solid var(--t4)"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:3}}>
        <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:11,color:"var(--t1)"}}>{p.name || "—"}</span>
        <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>{p.country || ""} · {p.exchange || ""}</span>
      </div>
      {(p.sector || p.industry) && (
        <div style={{fontSize:9,color:"var(--t2)",marginBottom:3}}>
          {[p.sector, p.industry].filter(Boolean).join(" · ")}
        </div>
      )}
      <div style={{display:"flex",gap:10,flexWrap:"wrap",marginBottom:p.description ? 4 : 0}}>
        {p.market_cap > 0 && <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)"}}>Cap {fmtCap(p.market_cap)}</span>}
        {p.w52_high && <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)"}}>52W {p.w52_low?.toFixed(2)}–{p.w52_high?.toFixed(2)}</span>}
        {p.employees && <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)"}}>{Number(p.employees).toLocaleString("en-US")} emp</span>}
        {p.beta && <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)"}}>β {p.beta?.toFixed(2)}</span>}
      </div>
      {p.description && (
        <div style={{fontSize:9,color:"var(--t3)",lineHeight:1.5,marginBottom:3}}>
          {p.description.length > 120 ? p.description.slice(0,120)+"…" : p.description}
        </div>
      )}
      <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:2}}>
        Source: FMP profile · Full fundamentals not available on free tier
      </div>
    </div>
  );
}

// ── COMPACT TABLE ROW (portfolio) ────────────────────
function CompactRow({s, dot, onDetail, onRemove, onEdit, onSetAlert, onAddLot, onEditLot, onDeleteLot}) {
  const [open, setOpen] = useState(false);
  const [showScore, setShowScore] = useState(false);
  const pnlPct = s.pnl_pct || ((s.price - s.buy) / s.buy * 100);
  const pnlPos = pnlPct >= 0;
  const isDataUnavailable = s.grade === "Data Unavailable";
  const isReview = s.rec==="Review" || s.verifSuppressed;
  const recLabel = isDataUnavailable||isReview ? "Review" : (s.rec==="SELL"&&s.trust<30?"S.SELL":s.rec==="BUY"&&s.trust>=75?"S.BUY":s.rec);
  const valueSEK = s.value_sek || 0;
  const pnlSEK = s.pnl_sek || 0;
  const investedSEK = s.invested_sek || 0;

  // ── Avanza dark-theme palette ──────────────────────
  const DK_BG    = "#111111";   // card surface — barely lifted from page black
  const DK_HOVER = "#161616";   // open/hover state
  const DK_EXP   = "#0D0D0D";   // expanded panel — deeper
  const DK_T1    = "#F5F5F7";   // near-white
  const DK_T2    = "#8E8E93";   // secondary (Apple's secondary gray)
  const DK_T3    = "#636366";   // muted labels
  const DK_DIV   = "rgba(255,255,255,.06)";
  const DK_POS   = "#4FA8F7";   // cyan-blue — Avanza positive
  const DK_NEG   = "#FF6B9D";   // pink-magenta — Avanza negative
  const DK_FONT  = "system-ui,-apple-system,'SF Pro Display',Inter,sans-serif";

  // Daily change absolutes
  const dailyAbs = s.price * Math.abs(s.change || 0) / 100;
  const dailyPos = (s.change || 0) >= 0;

  // Column values
  const col1a = `${dailyPos ? "+" : ""}${(s.change || 0).toFixed(2)}%`;
  const col1b = `${dailyPos ? "+" : "−"}${cu(s.ticker, s.currency)}${dailyAbs.toFixed(2)}`;
  const col2a = `${cu(s.ticker, s.currency)}${typeof s.price === "number" ? s.price.toFixed(2) : s.price}`;
  const col2b = s.buy ? `${cu(s.ticker, s.currency)}${(+s.buy).toFixed(2)}` : "—";
  const col3a = `${pnlPos ? "+" : ""}${pnlPct.toFixed(2)}%`;
  const col3b = `${pnlPos ? "+" : "−"}${fmtSEK(Math.abs(pnlSEK))}`;
  const col4a = valueSEK > 0 ? fmtSEK(valueSEK) : s.price && s.shares ? `${cu(s.ticker, s.currency)}${(s.price * s.shares).toFixed(0)}` : "—";
  const col4b = `${s.shares} sh`;

  // Urgency from dot CSS var
  const isUrgent  = dot === "var(--rose)";
  const isMonitor = dot === "var(--amber)";
  const urgencyLabel = isUrgent ? "Urgent" : isMonitor ? "Monitor" : "Stable";
  const urgencyColor = isUrgent ? DK_NEG : isMonitor ? "#f5a623" : "#4ade80";

  // Trust colour adapted for dark bg
  const trustColor = s.verifConfidence === "SUPPRESSED" ? DK_T3
    : s.trust >= 75 ? "#6b8cff"
    : s.trust >= 60 ? "#f5a623"
    : s.trust >= 40 ? "#f59e0b"
    : DK_NEG;

  // REC colour adapted for dark bg
  const recColor = isDataUnavailable || isReview ? DK_T3
    : s.rec === "SELL" ? DK_NEG
    : s.rec === "BUY"  ? "#4ade80"
    : "#f5a623";

  const now = new Date();
  const timeStr = `${String(now.getHours()).padStart(2,"0")}:${String(now.getMinutes()).padStart(2,"0")}`;

  return (
    <>
      {showScore && <ScoreDetail ticker={s.ticker} trust={s.trust} grade={tg(s.trust)} onClose={()=>setShowScore(false)}/>}
      {/* ── Card wrapper — gives each stock its own bordered card ── */}
      <div style={{background:DK_BG,borderRadius:14,border:"1px solid #2A2A2A",marginBottom:10,overflow:"hidden"}}>
      <div style={{background:open?DK_HOVER:DK_BG, cursor:"pointer"}}
           onClick={()=>setOpen(o=>!o)}>

        {/* ── Row header: Flag · Company name · Ticker · time · chevron ── */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 16px 10px"}}>
          <div style={{display:"flex",alignItems:"center",gap:9,minWidth:0,flex:1}}>
            {/* Circular flag badge */}
            <div style={{width:26,height:26,borderRadius:"50%",overflow:"hidden",background:"rgba(255,255,255,.08)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,flexShrink:0}}>{s.flag}</div>
            <span style={{fontFamily:DK_FONT,fontWeight:600,fontSize:15,color:DK_T1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.name}</span>
            <span style={{fontFamily:DK_FONT,fontSize:11,color:DK_T3,flexShrink:0}}>{s.ticker}</span>
          </div>
          <div style={{display:"flex",alignItems:"center",gap:8,flexShrink:0,marginLeft:8}}>
            <span style={{fontFamily:DK_FONT,fontSize:11,color:DK_T3}}>{timeStr}</span>
            {/* Rounded square arrow button */}
            <div style={{width:24,height:24,borderRadius:7,background:"#1F1F1F",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
              <span style={{color:"#8E8E93",fontSize:13,lineHeight:1,fontWeight:400}}>›</span>
            </div>
          </div>
        </div>

        {/* ── 4-column data grid (Avanza layout) ── */}
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",padding:"0 16px 12px",gap:4}}>
          {/* Col 1: Today */}
          <div>
            <div style={{fontFamily:DK_FONT,fontSize:10,color:DK_T3,letterSpacing:".3px",marginBottom:6}}>Today</div>
            <div style={{fontFamily:DK_FONT,fontSize:15,fontWeight:500,color:dailyPos?DK_POS:DK_NEG,fontVariantNumeric:"tabular-nums"}}>{col1a}</div>
            <div style={{fontFamily:DK_FONT,fontSize:12,color:dailyPos?DK_POS:DK_NEG,opacity:.75,marginTop:4,fontVariantNumeric:"tabular-nums"}}>{col1b}</div>
          </div>
          {/* Col 2: Price / Buy */}
          <div>
            <div style={{fontFamily:DK_FONT,fontSize:10,color:DK_T3,letterSpacing:".3px",marginBottom:6}}>Price / Buy</div>
            <div style={{fontFamily:DK_FONT,fontSize:15,fontWeight:500,color:DK_T1,fontVariantNumeric:"tabular-nums"}}>{col2a}</div>
            <div style={{fontFamily:DK_FONT,fontSize:12,color:DK_T2,marginTop:4,fontVariantNumeric:"tabular-nums"}}>{col2b}</div>
          </div>
          {/* Col 3: Since Buy */}
          <div>
            <div style={{fontFamily:DK_FONT,fontSize:10,color:DK_T3,letterSpacing:".3px",marginBottom:6}}>Since Buy</div>
            <div style={{fontFamily:DK_FONT,fontSize:15,fontWeight:500,color:pnlPos?DK_POS:DK_NEG,fontVariantNumeric:"tabular-nums"}}>{col3a}</div>
            <div style={{fontFamily:DK_FONT,fontSize:12,color:pnlPos?DK_POS:DK_NEG,opacity:.75,marginTop:4,fontVariantNumeric:"tabular-nums"}}>{col3b}</div>
          </div>
          {/* Col 4: Holding */}
          <div>
            <div style={{fontFamily:DK_FONT,fontSize:10,color:DK_T3,letterSpacing:".3px",marginBottom:6}}>Holding</div>
            <div style={{fontFamily:DK_FONT,fontSize:15,fontWeight:500,color:DK_T1,fontVariantNumeric:"tabular-nums"}}>{col4a}</div>
            <div style={{fontFamily:DK_FONT,fontSize:12,color:DK_T2,marginTop:4,fontVariantNumeric:"tabular-nums"}}>{col4b}</div>
          </div>
        </div>

        {/* ── Intelligence line: Trust · REC · Category · urgency dot ── */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 16px 16px",borderTop:`1px solid ${DK_DIV}`}}>
          <div style={{display:"flex",alignItems:"center",gap:7,flexWrap:"wrap"}}>
            <span
              onClick={e=>{e.stopPropagation();setShowScore(true);}}
              title={s.verifConfidence==="SUPPRESSED"?"Score suppressed — data insufficient":s.verifConfidence==="MEDIUM"?`Medium confidence${s.verifCaveat?` — ${s.verifCaveat}`:""}`:undefined}
              style={{fontFamily:DK_FONT,fontSize:12,color:trustColor,cursor:"pointer",textDecoration:"underline dotted",textUnderlineOffset:2}}>
              {s.verifConfidence==="SUPPRESSED" ? "Score: Review" : `Trust\u00a0${s.trust ?? "?"}`}
            </span>
            <span style={{color:DK_DIV,fontSize:14}}>·</span>
            <span style={{fontFamily:DK_FONT,fontSize:12,fontWeight:700,color:recColor}}>{recLabel}</span>
            <span style={{color:DK_DIV,fontSize:14}}>·</span>
            <span style={{fontFamily:DK_FONT,fontSize:12,color:urgencyColor}}>{urgencyLabel}</span>
            {s.verifConfidence==="MEDIUM"&&<span style={{fontFamily:DK_FONT,fontSize:10,color:"#f5a623"}}>~verify</span>}
          </div>
          <div style={{width:8,height:8,borderRadius:"50%",background:urgencyColor,boxShadow:`0 0 6px ${urgencyColor}55`,flexShrink:0}}/>
        </div>
      </div>

      {/* ── Expanded panel (dark) ── */}
      {open && (
        <div style={{background:DK_EXP,borderTop:`1px solid ${DK_DIV}`,padding:"12px 16px 14px",animation:"exIn .2s ease"}}>
          {s.verifConfidence==="SUPPRESSED" && (
            <div style={{fontSize:9,color:DK_T3,marginBottom:6,fontFamily:DK_FONT}}>
              ~ Score not available — data gap. P&amp;L tracking continues.
            </div>
          )}
          {s.verifConfidence==="MEDIUM" && s.verifCaveat && (
            <div style={{fontSize:9,color:"#f5a623",marginBottom:6,fontFamily:DK_FONT}}>~ {s.verifCaveat}</div>
          )}
          {s.situationLabel && (()=>{const sc=situationColor(s.situationLabel);return(
            <div style={{display:"inline-flex",flexDirection:"column",gap:2,marginBottom:8}}>
              <span style={{fontFamily:DK_FONT,fontSize:9,fontWeight:700,color:sc.c,background:sc.bg,padding:"3px 8px",borderRadius:5,alignSelf:"flex-start"}}>{s.situationLabel}</span>
              {s.situationNote&&<span style={{fontSize:10,color:DK_T2,lineHeight:1.5,paddingLeft:2}}>{s.situationNote}</span>}
            </div>
          );})()}
          <div style={{fontSize:11,color:DK_T2,lineHeight:1.6,marginBottom:8,borderLeft:"2.5px solid",borderLeftColor:dot,paddingLeft:9}}>{s.verdict}</div>
          {isDataUnavailable && s.fmpProfile && <FmpProfileCard p={s.fmpProfile}/>}
          <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:8,flexWrap:"wrap",marginTop:isDataUnavailable&&s.fmpProfile?8:0}}>
            <span style={{fontFamily:DK_FONT,fontSize:9,color:DK_T3}}>Earnings <span style={{color:DK_T1,fontWeight:600}}>{s.earn}</span></span>
            <span style={{fontFamily:DK_FONT,fontSize:9,color:DK_T3}}>Grade <span style={{color:trustColor,fontWeight:700}}>{tg(s.trust,s.grade)}</span></span>
            <span style={{fontFamily:DK_FONT,fontSize:9,color:DK_T3}}>Bought <span style={{color:DK_T2,fontWeight:600}}>{cu(s.ticker, s.currency)}{s.buy} × {s.shares} = {fmtSEK(investedSEK)}</span></span>
            {s.sek_rate>0&&s.currency!=="SEK"&&(
              /* relative, not absolute — 0.05 kr is 0.5% of a dollar but 50% of a rupee */
              s.buy_rate_sek&&Math.abs(s.buy_rate_sek-s.sek_rate)/s.buy_rate_sek>0.005
                ?<span style={{fontFamily:DK_FONT,fontSize:8,color:DK_T3}}>
                    Bought <span style={{color:DK_T2,fontWeight:600}}>1 {s.currency} = {s.buy_rate_sek.toFixed(2)} kr</span>
                    {" · "}Today <span style={{color:s.sek_rate<s.buy_rate_sek?DK_NEG:"#4ade80",fontWeight:600}}>{s.sek_rate.toFixed(2)} kr</span>
                    {" "}<span style={{color:s.sek_rate<s.buy_rate_sek?DK_NEG:"#4ade80"}}>
                      {s.sek_rate<s.buy_rate_sek?"↓":"↑"}{Math.abs((1-s.sek_rate/s.buy_rate_sek)*100).toFixed(1)}%
                    </span>
                  </span>
                :<span style={{fontFamily:DK_FONT,fontSize:8,color:DK_T3}}>Rate <span style={{color:DK_T2,fontWeight:600}}>1 {s.currency} = {s.sek_rate.toFixed(2)} kr</span></span>
            )}
            {s.dataSource&&!isDataUnavailable&&<span style={{fontFamily:DK_FONT,fontSize:7,color:DK_T3}}>{s.dataSource.replace("screener.in","Screener.in").replace(/^finnhub:/,"Finnhub → ")}</span>}
          </div>
          {/* Lots */}
          {s.lots&&s.lots.length>0&&(
            <div style={{marginBottom:8,marginTop:4}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                <span style={{fontFamily:DK_FONT,fontSize:9,fontWeight:700,color:DK_T3,textTransform:"uppercase",letterSpacing:".04em"}}>
                  {s.lots.length===1?"1 Lot":`${s.lots.length} Lots`}
                </span>
                <button onClick={(e)=>{e.stopPropagation();onAddLot&&onAddLot(s);}}
                  style={{fontFamily:DK_FONT,fontSize:9,fontWeight:700,color:"#6b8cff",background:"rgba(107,140,255,.12)",border:"1px solid rgba(107,140,255,.25)",borderRadius:6,padding:"3px 8px",cursor:"pointer"}}>
                  + Add Lot
                </button>
              </div>
              {s.lots.map((lot,i)=>(
                <div key={lot.id} style={{display:"flex",alignItems:"center",gap:6,padding:"5px 0",borderBottom:i<s.lots.length-1?`1px solid ${DK_DIV}`:"none"}}>
                  <span style={{flex:1,fontFamily:DK_FONT,fontSize:10,color:DK_T1}}>
                    {lot.shares} sh @ {cu(s.ticker, s.currency)}{lot.buy_price}
                    {lot.buy_date&&<span style={{color:DK_T3}}> · {lot.buy_date}</span>}
                  </span>
                  <span style={{fontFamily:DK_FONT,fontSize:10,fontWeight:600,color:lot.pnl_sek>=0?DK_POS:DK_NEG}}>{fmtSEK(lot.pnl_sek)}</span>
                  {lot.buy_rate_sek&&s.currency!=="SEK"&&<span style={{fontFamily:DK_FONT,fontSize:8,color:DK_T3}}>{lot.buy_rate_sek.toFixed(2)}kr</span>}
                  <button onClick={(e)=>{e.stopPropagation();onEditLot&&onEditLot(lot,s);}}
                    style={{fontFamily:DK_FONT,fontSize:10,padding:"2px 7px",borderRadius:5,border:`1px solid ${DK_DIV}`,background:"rgba(255,255,255,.06)",color:DK_T2,cursor:"pointer"}}>Edit</button>
                  <button onClick={(e)=>{e.stopPropagation();onDeleteLot&&onDeleteLot(lot.id,s);}}
                    style={{fontFamily:DK_FONT,fontSize:10,padding:"2px 6px",borderRadius:5,border:"1px solid rgba(255,92,92,.3)",background:"rgba(255,92,92,.1)",color:DK_NEG,cursor:"pointer"}}>✕</button>
                </div>
              ))}
              {s.lots.length>1&&(
                <div style={{display:"flex",justifyContent:"space-between",padding:"5px 0 0",marginTop:2}}>
                  <span style={{fontFamily:DK_FONT,fontSize:9,color:DK_T3}}>Total {s.shares} sh · Avg {cu(s.ticker, s.currency)}{(+s.buy).toFixed(2)}</span>
                  <span style={{fontFamily:DK_FONT,fontSize:10,fontWeight:700,color:pnlSEK>=0?DK_POS:DK_NEG}}>{fmtSEK(pnlSEK)}</span>
                </div>
              )}
            </div>
          )}
          <div style={{display:"flex",gap:7}}>
            <button onClick={()=>onDetail&&onDetail(s)} style={{flex:2,padding:"9px",borderRadius:8,border:"none",background:"linear-gradient(135deg,var(--indigo),var(--sky))",color:"#fff",fontFamily:DK_FONT,fontSize:11,fontWeight:700,cursor:"pointer"}}>Full Analysis →</button>
            <button onClick={(e)=>{e.stopPropagation();onSetAlert&&onSetAlert(s.ticker,s.price,null,null);}} title="Set price alert" style={{flex:"0 0 36px",padding:"8px",borderRadius:8,border:"1px solid rgba(107,140,255,.25)",background:"rgba(107,140,255,.1)",color:"#6b8cff",fontFamily:DK_FONT,fontSize:13,cursor:"pointer"}}>🔔</button>
            {(!s.lots||s.lots.length<=1)&&(
              <button onClick={()=>onEdit&&onEdit(s)} style={{flex:1,padding:"9px",borderRadius:8,border:`1px solid ${DK_DIV}`,background:"rgba(255,255,255,.05)",color:DK_T2,fontFamily:DK_FONT,fontSize:11,fontWeight:700,cursor:"pointer"}}>Edit</button>
            )}
            {s.rec==="SELL"&&!isReview
              ?<button onClick={()=>onRemove&&onRemove(s)} style={{flex:1,padding:"9px",borderRadius:8,border:"1px solid rgba(255,92,92,.3)",background:"rgba(255,92,92,.1)",color:DK_NEG,fontFamily:DK_FONT,fontSize:11,fontWeight:700,cursor:"pointer"}}>Remove</button>
              :<button onClick={()=>onRemove&&onRemove(s)} style={{flex:1,padding:"9px",borderRadius:8,border:`1px solid ${DK_DIV}`,background:"rgba(255,255,255,.05)",color:DK_T2,fontFamily:DK_FONT,fontSize:11,fontWeight:700,cursor:"pointer"}}>{s.lots&&s.lots.length>1?`✕ All ${s.lots.length}`:"✕"}</button>
            }
          </div>
        </div>
      )}
      </div>{/* ── end card wrapper ── */}
    </>
  );
}

function CompactWatchRow({s, dot, onRemove, onSetAlert}) {
  const [open, setOpen] = useState(false);
  const c = tc(s.trust, s.grade);
  // Signal badge color driven by zone_status — not slice color
  const cc = s.zoneStatus==="in_zone"   ? "var(--emerald)"
           : s.zoneStatus==="near_zone"  ? "var(--amber)"
           : s.zoneStatus==="above_zone" ? "var(--amber)"
           : s.zoneStatus==="below_zone" ? "var(--rose)"
           : "var(--t2)";  // no_zone
  const cbg = cc==="var(--emerald)"?"var(--emerald2)":cc==="var(--amber)"?"var(--amber2)":cc==="var(--rose)"?"var(--rose2)":"rgba(15,23,42,.05)";
  // Third column: show analyst upside % if available, else trust score
  const hasRealUpside = s.potential && s.potential !== "—";
  const thirdVal = hasRealUpside ? s.potential : (s.trust ?? "?");
  const thirdColor = hasRealUpside
    ? (s.potential.startsWith("+") ? "var(--emerald)" : "var(--rose)")
    : c;
  const thirdLabel = hasRealUpside
    ? (s.analystBuy+s.analystHold+s.analystSell > 0
        ? `${s.analystBuy}B/${s.analystHold}H/${s.analystSell}S`
        : "analyst target")
    : (s.grade === "Data Unavailable" ? "no data" : `score${s.isSpeculative ? " · speculative" : ""}`);

  return (
    <>
      <div onClick={()=>setOpen(o=>!o)}
        style={{display:"grid",gridTemplateColumns:"1.4fr 1.8fr .8fr",
          alignItems:"center",padding:"7px 12px",borderBottom:"1px solid rgba(15,23,42,.04)",
          cursor:"pointer",background:open?"rgba(91,114,248,.02)":"transparent",
          transition:"background .15s",gap:4}}>
        <div style={{minWidth:0}}>
          <div style={{display:"flex",alignItems:"center",gap:4}}>
            <span style={{fontSize:10}}>{s.flag}</span>
            <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12,color:"var(--t1)"}}>{s.ticker}</span>
            {s.isSpeculative && <span style={{fontSize:7,fontWeight:700,color:"var(--violet)",background:"rgba(124,58,237,.1)",padding:"1px 4px",borderRadius:3}}>SPEC</span>}
          </div>
          <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",marginTop:1}}>
            {s.price > 0
              ? <>{cu(s.ticker)}{(s.price).toFixed(2)}<span style={{color:s.change>=0?"var(--emerald)":"var(--rose)",marginLeft:4}}>{s.change>=0?"+":""}{(s.change||0).toFixed(1)}%</span></>
              : s.name}
          </div>
        </div>
        <div style={{minWidth:0}}>
          <span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:cc,background:cbg,padding:"2px 6px",borderRadius:4,display:"inline-block",maxWidth:"100%",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.signal}</span>
          <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)",marginTop:2}}>{s.entry}</div>
        </div>
        <div style={{textAlign:"right"}}>
          <span title={
            s.verifConfidence==="SUPPRESSED"?"Score suppressed — data insufficient":
            s.verifConfidence==="MEDIUM"?`Medium confidence${s.verifCaveat?` — ${s.verifCaveat}`:""}`:""
          } style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:
            s.verifConfidence==="SUPPRESSED"?"var(--t3)":
            s.verifConfidence==="MEDIUM"&&!hasRealUpside?"var(--amber)":thirdColor}}>
            {s.verifConfidence==="SUPPRESSED"&&!hasRealUpside ? "—" : thirdVal}
          </span>
          <div style={{fontFamily:"var(--mono)",fontSize:7,color:
            s.verifConfidence==="MEDIUM"&&!hasRealUpside?"var(--amber)":"var(--t3)",marginTop:1}}>
            {s.verifConfidence==="SUPPRESSED"&&!hasRealUpside?"review":
             s.verifConfidence==="MEDIUM"&&!hasRealUpside?"~verify":thirdLabel}
          </div>
        </div>
      </div>
      {open&&(
        <div style={{padding:"9px 12px 11px",background:"rgba(91,114,248,.02)",borderBottom:"1px solid rgba(15,23,42,.05)",animation:"exIn .2s ease"}}>
          {s.situationLabel && (()=>{const sc=situationColor(s.situationLabel);return(
            <div style={{display:"inline-flex",flexDirection:"column",gap:2,marginBottom:8}}>
              <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:sc.c,background:sc.bg,padding:"3px 8px",borderRadius:5,alignSelf:"flex-start"}}>{s.situationLabel}</span>
              {s.situationNote&&<span style={{fontSize:10,color:"var(--t2)",lineHeight:1.5,paddingLeft:2}}>{s.situationNote}</span>}
            </div>
          );})()}
          <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.55,marginBottom:9}}>{s.reason}</div>
          {/* Zone + Upside row */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
            <div style={{background:"var(--card2)",borderRadius:8,padding:"7px 10px"}}>
              <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:2}}>Entry Zone</div>
              <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:
                s.zoneStatus==="in_zone"?"var(--emerald)":
                s.zoneStatus==="near_zone"?"var(--amber)":
                s.zoneStatus==="below_zone"?"var(--rose)":"var(--sky)"}}>{s.entry}</div>
            </div>
            <div style={{background:"var(--card2)",borderRadius:8,padding:"7px 10px"}}>
              <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,marginBottom:2}}>{hasRealUpside?"Analyst Upside":"AI Score"}</div>
              <div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:thirdColor}}>{thirdVal}</div>
            </div>
          </div>
          {/* Zone evidence diagnostic — shown when zone data is available */}
          {(s.zoneTopSignals?.length > 0 || s.zoneBottomSignals?.length > 0) && s.entry !== "—" && (
            <div style={{background:"rgba(15,23,42,.02)",borderRadius:8,border:"1px solid rgba(15,23,42,.06)",padding:"7px 10px",marginBottom:6}}>
              <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.6,marginBottom:5}}>Zone Derivation</div>
              {s.zoneTopSignals?.length > 0 && (<>
                <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:3}}>Zone ceiling ({s.entry.split("–")[1]}) — where to start buying:</div>
                {s.zoneTopSignals.map((sig,i)=>(
                  <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"var(--t2)",marginBottom:2}}>
                    <span>· {sig.name}</span>
                    <span style={{fontFamily:"var(--mono)",fontWeight:700,color:"var(--sky)"}}>{cu(s.ticker)}{typeof sig.value==="number"?sig.value.toFixed(sig.value>=100?0:sig.value>=10?1:2):sig.value}</span>
                  </div>
                ))}
              </>)}
              {s.zoneBottomSignals?.length > 0 && (<>
                <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginTop:4,marginBottom:3}}>Zone floor ({s.entry.split("–")[0]}) — deeper support:</div>
                {s.zoneBottomSignals.map((sig,i)=>(
                  <div key={i} style={{display:"flex",justifyContent:"space-between",fontSize:8,color:"var(--t2)",marginBottom:2}}>
                    <span>· {sig.name}</span>
                    <span style={{fontFamily:"var(--mono)",fontWeight:700,color:"var(--sky)"}}>{cu(s.ticker)}{typeof sig.value==="number"?sig.value.toFixed(sig.value>=100?0:sig.value>=10?1:2):sig.value}</span>
                  </div>
                ))}
              </>)}
              <div style={{fontFamily:"var(--mono)",fontSize:7,color:cc,marginTop:4,paddingTop:4,borderTop:"1px solid rgba(15,23,42,.06)"}}>
                {s.price>0&&`Current: ${cu(s.ticker)}${s.price>=100?s.price.toFixed(0):s.price.toFixed(2)} — `}{s.signal}
              </div>
            </div>
          )}
          {(s.analystBuy+s.analystHold+s.analystSell) > 0 && (
            <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>
              Analysts: <span style={{color:"var(--emerald)",fontWeight:700}}>{s.analystBuy} Buy</span>
              {" / "}<span style={{color:"var(--amber)"}}>{s.analystHold} Hold</span>
              {" / "}<span style={{color:"var(--rose)"}}>{s.analystSell} Sell</span>
              {s.analystTarget && <> · Target: ${s.analystTarget.toFixed(0)}</>}
            </div>
          )}
          {s.isSpeculative && (
            <div style={{fontSize:9,color:"var(--violet)",marginTop:6,fontStyle:"italic"}}>
              Pre-revenue company — score reflects analyst conviction, not operating metrics.
            </div>
          )}
          {s.grade === "Data Unavailable" && s.fmpProfile
            ? <FmpProfileCard p={s.fmpProfile} />
            : s.grade === "Data Unavailable" && (
                <div style={{fontSize:9,color:"var(--t3)",marginTop:6,fontStyle:"italic"}}>
                  No coverage found for this exchange. Price tracking is unaffected.
                </div>
              )
          }
          {s.dataSource && s.grade !== "Data Unavailable" && (
            <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginTop:4}}>
              Data: {s.dataSource.replace("screener.in","Screener.in").replace(/^finnhub:/,"Finnhub → ")}
            </div>
          )}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginTop:9}}>
            <button onClick={(e)=>{e.stopPropagation();onSetAlert&&onSetAlert(s.ticker,s.price,null,null);}}
              style={{padding:"8px",borderRadius:8,border:"1px solid rgba(91,114,248,.2)",background:"rgba(91,114,248,.04)",color:"var(--indigo)",fontFamily:"var(--dm)",fontSize:11,fontWeight:700,cursor:"pointer"}}>
              🔔 Set Alert
            </button>
            <button onClick={()=>onRemove&&onRemove(s)}
              style={{padding:"8px",borderRadius:8,border:"1px solid var(--t4)",background:"var(--card2)",color:"var(--t2)",fontFamily:"var(--dm)",fontSize:11,fontWeight:700,cursor:"pointer"}}>
              Remove
            </button>
          </div>
        </div>
      )}
    </>
  );
}


function PivotSection({title, accentColor, slices, dark}) {
  const ac = accentColor||"var(--indigo)";
  // Open on the first slice that HAS stocks. Defaulting to index 0 showed
  // "No stocks" whenever the first category was empty (e.g. Urgent 0 · Monitor 2
  // · Stable 3) while the rows sat one tap away — it read as data loss.
  // A slice the user taps stays selected even when empty: an explicit choice is
  // answered honestly ("No stocks in Urgent"), never silently redirected.
  const [picked, setPicked] = useState(null);
  const firstFilled = slices.findIndex(sl => sl.items.length > 0);
  const active = (picked != null && slices[picked]) ? picked : Math.max(firstFilled, 0);
  const slice = slices[active];
  const total = slices.reduce((s,sl)=>s+sl.items.length,0);

  // Dark palette (My Stocks) vs light palette (Watchlist)
  const DK_BG  = dark ? "#050505" : "var(--white)";
  const DK_HDR = dark ? "#080808" : "transparent";
  const DK_T2  = dark ? "#8E8E93" : "var(--t2)";
  const DK_T3  = dark ? "#636366" : "var(--t3)";
  const DK_T4  = dark ? "rgba(255,255,255,.06)" : "rgba(15,23,42,.05)";
  const DK_COL = dark ? "rgba(255,255,255,.02)" : "rgba(15,23,42,.018)";
  const DK_SHD = dark ? "0 8px 32px rgba(0,0,0,.7)" : "var(--shadow)";
  const DK_BDR = dark ? "1px solid #2A2A2A" : "1px solid rgba(15,23,42,.06)";
  const DK_PILL_BG = dark ? "rgba(255,255,255,.05)" : "rgba(15,23,42,.04)";

  return (
    <div style={{background:DK_BG,borderRadius:12,boxShadow:DK_SHD,overflow:"hidden",marginBottom:10,border:DK_BDR}}>
      {/* Header: accent bar + title + slice pills + total */}
      <div style={{display:"flex",alignItems:"center",gap:8,padding:"10px 14px",borderBottom:`1px solid ${DK_T4}`,background:DK_HDR}}>
        <div style={{width:3,height:12,borderRadius:2,background:ac,flexShrink:0}}/>
        <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:10,color:DK_T2,textTransform:"uppercase",letterSpacing:.5,marginRight:4}}>{title}</span>
        {slices.map((s,i)=>{
          const isAct=active===i;
          return (
            <button key={i} onClick={()=>setPicked(i)}
              style={{display:"flex",alignItems:"center",gap:4,padding:"3px 8px",borderRadius:20,border:"none",cursor:"pointer",transition:"all .15s",
                background:isAct?`${s.color}18`:DK_PILL_BG,flexShrink:0}}>
              <span style={{fontFamily:"var(--dm)",fontSize:9,fontWeight:isAct?700:500,color:isAct?s.color:DK_T3}}>{s.label}</span>
              <span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,color:isAct?s.color:DK_T3}}>{s.items.length}</span>
            </button>
          );
        })}
        <span style={{fontFamily:"var(--mono)",fontSize:8,color:DK_T4,marginLeft:"auto"}}>{total}</span>
      </div>
      {/* Column headers — watchlist only (portfolio rows carry their own inline labels) */}
      {slice.isWatch && (
        <div style={{display:"grid",gridTemplateColumns:"1.4fr 1.8fr .8fr",padding:"4px 12px",background:DK_COL,borderBottom:`1px solid ${DK_T4}`}}>
          {["Stock","Signal · Entry",slice.items.some(s=>s.potential&&s.potential!=="—")?"Upside %":"Score"].map((h,i)=>(
            <span key={i} style={{fontFamily:"var(--mono)",fontSize:7,color:DK_T3,textTransform:"uppercase",letterSpacing:.7,textAlign:i===2?"right":"left"}}>{h}</span>
          ))}
        </div>
      )}
      {/* Rows */}
      {slice.items.length===0
        ? <div style={{padding:"16px",textAlign:"center",fontFamily:"var(--dm)",fontSize:11,color:DK_T3}}>
            {total>0
              ? <>No stocks in {slice.label} — {total} in this section</>
              : <>No stocks in {slice.label}</>}
          </div>
        : slice.items.map(s=>slice.isWatch
            ?<CompactWatchRow key={s.ticker} s={s} dot={slice.color} onRemove={slice.onRemove} onSetAlert={slice.onSetAlert}/>
            :<CompactRow key={s.ticker} s={s} dot={slice.color} onDetail={slice.onDetail} onRemove={slice.onRemove} onEdit={slice.onEdit} onSetAlert={slice.onSetAlert} onAddLot={slice.onAddLot} onEditLot={slice.onEditLot} onDeleteLot={slice.onDeleteLot}/>
          )
      }
    </div>
  );
}

// ── PRICE ALERT MODAL ────────────────────────────────
function PriceAlertModal({ticker, currentPrice, entryLow, entryHigh, onClose, onSaved}) {
  const [alertType, setAlertType] = useState("price_below");
  const [threshold, setThreshold] = useState(String(entryLow ? entryLow.toFixed(2) : (currentPrice * 0.95).toFixed(2)));
  const [alertName, setAlertName] = useState(`${ticker} alert`);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");
  const alertTypes = [
    {v:"price_below", l:"Price drops below"},
    {v:"price_above", l:"Price rises above"},
    {v:"entry_zone",  l:"Enters entry zone"},
    {v:"trust_drop",  l:"Trust score drops below 50"},
  ];
  const handleTypeChange = (type) => {
    setAlertType(type);
    if (type === "price_below") setThreshold(String(entryLow ? entryLow.toFixed(2) : (currentPrice * 0.95).toFixed(2)));
    else if (type === "price_above") setThreshold(String((currentPrice * 1.08).toFixed(2)));
    else if (type === "trust_drop") setThreshold("50");
  };
  const submit = async () => {
    setErr("");
    setSaving(true);
    try {
      await createPriceAlert({
        ticker,
        alert_type: alertType,
        alert_name: alertName || `${ticker} alert`,
        threshold: alertType !== "entry_zone" ? +threshold : null,
        entry_low: alertType === "entry_zone" ? (entryLow || null) : null,
        entry_high: alertType === "entry_zone" ? (entryHigh || null) : null,
      });
      onSaved && onSaved();
      onClose();
    } catch { setErr("Could not save alert. Try again."); }
    setSaving(false);
  };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e=>e.stopPropagation()}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 16px"}}/>
        <div className="modal-title">🔔 Set Price Alert</div>
        <div className="modal-sub">{ticker} · Current: {cu(ticker)}{currentPrice > 0 ? currentPrice.toFixed(2) : "—"}</div>
        <div className="modal-label">Alert Type</div>
        <div style={{display:"flex",flexDirection:"column",gap:4,marginBottom:14}}>
          {alertTypes.map(t=>(
            <button key={t.v} onClick={()=>handleTypeChange(t.v)}
              style={{textAlign:"left",padding:"9px 12px",borderRadius:9,border:"1.5px solid",cursor:"pointer",fontFamily:"var(--dm)",fontSize:12,fontWeight:600,transition:"all .15s",
                borderColor:alertType===t.v?"var(--indigo)":"var(--t4)",
                background:alertType===t.v?"rgba(91,114,248,.06)":"var(--white)",
                color:alertType===t.v?"var(--indigo)":"var(--t2)"}}>
              {t.l}
            </button>
          ))}
        </div>
        {alertType !== "entry_zone" && (<>
          <div className="modal-label">Threshold {alertType==="trust_drop"?"(score)":`(${cu(ticker)})`}</div>
          <input className="modal-inp" type="number" value={threshold} onChange={e=>setThreshold(e.target.value)} placeholder="Value"/>
        </>)}
        {alertType === "entry_zone" && entryLow && entryHigh && (
          <div style={{background:"var(--card2)",borderRadius:9,padding:"9px 12px",marginBottom:12,fontFamily:"var(--mono)",fontSize:12,color:"var(--sky)"}}>
            Zone: {cu(ticker)}{entryLow.toFixed(0)} – {cu(ticker)}{entryHigh.toFixed(0)}
          </div>
        )}
        <div className="modal-label" style={{marginTop:4}}>Alert Name (optional)</div>
        <input className="modal-inp" type="text" value={alertName} onChange={e=>setAlertName(e.target.value)} placeholder={`${ticker} alert`}/>
        {err && <div className="modal-err">{err}</div>}
        <button className="modal-submit" onClick={submit} disabled={saving}>{saving?"Saving…":"Save Alert"}</button>
      </div>
    </div>
  );
}

// ── CONFIRM DIALOG ───────────────────────────────────
function ConfirmDialog({message, confirmLabel, confirmColor, onConfirm, onCancel}) {
  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-box" onClick={e=>e.stopPropagation()} style={{maxWidth:320}}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 16px"}}/>
        <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15,color:"var(--t1)",marginBottom:10,textAlign:"center"}}>{message}</div>
        <div style={{fontSize:11,color:"var(--t3)",textAlign:"center",marginBottom:20}}>This cannot be undone.</div>
        <div style={{display:"flex",gap:8}}>
          <button onClick={onCancel}
            style={{flex:1,padding:"11px",borderRadius:10,border:"1px solid var(--t4)",background:"var(--card2)",color:"var(--t2)",fontFamily:"var(--dm)",fontSize:12,fontWeight:600,cursor:"pointer"}}>
            Cancel
          </button>
          <button onClick={onConfirm}
            style={{flex:1,padding:"11px",borderRadius:10,border:"none",background:confirmColor||"var(--rose)",color:"#fff",fontFamily:"var(--dm)",fontSize:12,fontWeight:700,cursor:"pointer"}}>
            {confirmLabel||"Remove"}
          </button>
        </div>
      </div>
    </div>
  );
}


// ── EDIT POSITION MODAL ──────────────────────────────
function EditModal({pos, onClose, onSaved}) {
  const [shares, setShares]  = useState(String(pos.shares));
  const [price,  setPrice]   = useState(String(pos.buy));
  const [buyDate,setBuyDate] = useState(pos.buy_date || "");
  const [saving, setSaving]  = useState(false);
  const [err,    setErr]     = useState("");

  const submit = async () => {
    setErr("");
    const newShares = +shares;
    const newPrice  = +(price.toString().replace(",","."));
    if (!newShares || newShares <= 0) return setErr("Enter a valid number of shares.");
    if (!newPrice  || newPrice  <= 0) return setErr("Enter a valid buy price.");
    setSaving(true);
    try {
      await updatePosition(pos.id, { shares: newShares, buy_price: newPrice, buy_date: buyDate || null });
      onSaved();
      onClose();
    } catch {
      setErr("Save failed. Please try again.");
    }
    setSaving(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e=>e.stopPropagation()}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 16px"}}/>
        <div className="modal-title">{pos.ticker}</div>
        <div className="modal-sub">{pos.name}</div>
        <div className="modal-row" style={{marginTop:14}}>
          <div>
            <div className="modal-label">Shares / Units</div>
            <input className="modal-inp" type="number" value={shares}
              onChange={e=>setShares(e.target.value)} placeholder={String(pos.shares)}/>
          </div>
          <div>
            <div className="modal-label">Buy Price ({cu(pos.ticker)})</div>
            <input className="modal-inp" type="number" value={price}
              onChange={e=>setPrice(e.target.value)} placeholder={String(pos.buy)}/>
          </div>
        </div>
        <div style={{marginTop:10}}>
          <div className="modal-label">Buy Date <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",fontWeight:400}}>(optional — used for SEK return accuracy)</span></div>
          <input className="modal-inp" type="date" value={buyDate}
            onChange={e=>setBuyDate(e.target.value)}
            style={{width:"100%",boxSizing:"border-box"}}/>
        </div>
        {err && <div className="modal-err">{err}</div>}
        <button className="modal-submit" onClick={submit} disabled={saving}>
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>
    </div>
  );
}


// ── ADD LOT MODAL ────────────────────────────────────
function AddLotModal({ticker, name, onClose, onAdded}) {
  const [shares,  setShares]  = useState("");
  const [price,   setPrice]   = useState("");
  const [buyDate, setBuyDate] = useState("");
  const [saving,  setSaving]  = useState(false);
  const [err,     setErr]     = useState("");

  const submit = async () => {
    const sh = +shares;
    const pr = +(price.toString().replace(",","."));
    if (!sh || sh <= 0) return setErr("Enter a valid number of shares.");
    if (!pr || pr <= 0) return setErr("Enter a valid buy price.");
    setSaving(true);
    try {
      await addPosition(ticker, sh, pr, buyDate || null, null);
      onAdded();
      onClose();
    } catch { setErr("Failed to add lot. Please try again."); }
    setSaving(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e=>e.stopPropagation()}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 16px"}}/>
        <div className="modal-title">Add Lot — {ticker}</div>
        <div className="modal-sub">{name}</div>
        <div className="modal-row" style={{marginTop:14}}>
          <div style={{flex:1}}>
            <div className="modal-label">Shares</div>
            <input className="modal-inp" type="number" min="0.0001" step="any"
              placeholder="e.g. 10" value={shares}
              onChange={e=>{ setShares(e.target.value); setErr(""); }}/>
          </div>
          <div style={{flex:1}}>
            <div className="modal-label">Buy Price ({cu(ticker)})</div>
            <input className="modal-inp" type="number" min="0.0001" step="any"
              placeholder="e.g. 210.00" value={price}
              onChange={e=>{ setPrice(e.target.value); setErr(""); }}/>
          </div>
        </div>
        <div style={{marginTop:10}}>
          <div className="modal-label">
            Buy Date
            <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",fontWeight:400}}>
              {" "}(optional — used for SEK return accuracy)
            </span>
          </div>
          <input className="modal-inp" type="date" value={buyDate}
            onChange={e=>setBuyDate(e.target.value)}
            style={{width:"100%",boxSizing:"border-box"}}/>
        </div>
        {err && <div className="modal-err">{err}</div>}
        <button className="modal-submit" onClick={submit} disabled={saving}>
          {saving ? "Adding…" : "Add Lot"}
        </button>
      </div>
    </div>
  );
}


// ── ADD MODAL ────────────────────────────────────────
function AddModal({onClose, onAdded}) {
  const [type, setType] = useState("portfolio");
  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [buyPrice, setBuyPrice] = useState("");
  const [buyDate, setBuyDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [sugLoading, setSugLoading] = useState(false);
  const [showSug, setShowSug] = useState(false);

  useEffect(() => {
    if (ticker.length < 2) { setSuggestions([]); setShowSug(false); return; }
    const timer = setTimeout(async () => {
      setSugLoading(true);
      let found = false;
      // Try Yahoo Finance directly — fast, but CORS may block it in some browsers
      try {
        const yhUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ticker)}&quotesCount=12&newsCount=0&enableFuzzyQuery=true`;
        const yhRes = await fetch(yhUrl);
        if (yhRes.ok) {
          const yhData = await yhRes.json();
          const items = (yhData.quotes || [])
            .filter(q => q.quoteType === "EQUITY" || q.quoteType === "ETF")
            .map(q => ({
              ticker: q.symbol,
              name: q.shortname || q.longname || q.symbol,
              exchange: EXCHANGE_LABELS[q.exchange] || q.exchange || "",
            }))
            .slice(0, 10);
          if (items.length > 0) {
            setSuggestions(items); setShowSug(true); found = true;
          }
        }
      } catch { /* CORS blocked — fall through to backend */ }
      // Always fallback to backend search if Yahoo failed or returned nothing
      if (!found) {
        try {
          const res = await searchTicker(ticker);
          if ((res||[]).length > 0) { setSuggestions(res); setShowSug(true); found = true; }
        } catch {}
      }
      if (!found) { setSuggestions([]); setShowSug(false); }
      setSugLoading(false);
    }, 350);
    return () => clearTimeout(timer);
  }, [ticker]);

  const pickSuggestion = (s) => {
    setTicker(s.ticker);
    setSuggestions([]);
    setShowSug(false);
  };

  const submit = async () => {
    const t = ticker.trim().toUpperCase();
    if (!t) return setErr("Enter a ticker symbol.");
    if (type === "portfolio") {
      if (!shares || isNaN(shares) || +shares <= 0) return setErr("Enter a valid number of shares.");
      if (!buyPrice || isNaN(buyPrice) || +buyPrice <= 0) return setErr("Enter a valid buy price.");
    }
    setErr(""); setLoading(true);
    try {
      if (type === "portfolio") {
        const cleanPrice = +buyPrice.toString().replace(",", ".");
        await addPosition(t, +shares, cleanPrice, buyDate || null, null);
      } else {
        await addToWatchlist(t, null);
      }
      onAdded();
      onClose();
    } catch(e) {
      const msg = e.message || "";
      if (msg.includes("409") && type === "watchlist") {
        setErr(`${t} is already on your watchlist.`);
      } else {
        setErr("Failed to add. Check the ticker and try again.");
      }
    }
    setLoading(false);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={e=>e.stopPropagation()}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 16px"}}/>
        <div className="modal-title">Add Stock</div>
        <div className="modal-sub">Add to your portfolio or watchlist</div>
        <div style={{fontSize:10,color:"var(--t3)",marginBottom:10,lineHeight:1.5}}>
          🇮🇳 Indian stocks need suffix: <span style={{fontFamily:"var(--mono)"}}>INFY.NS</span> (NSE) · <span style={{fontFamily:"var(--mono)"}}>RELIANCE.BO</span> (BSE)<br/>
          🇪🇺 European: <span style={{fontFamily:"var(--mono)"}}>ASML.AS</span> · <span style={{fontFamily:"var(--mono)"}}>SAP.DE</span> · <span style={{fontFamily:"var(--mono)"}}>MILDEF.ST</span>
        </div>

        {/* Portfolio / Watchlist toggle */}
        <div className="modal-seg">
          <button className={`modal-seg-btn${type==="portfolio"?" on":""}`} onClick={()=>setType("portfolio")}>📊 My Portfolio</button>
          <button className={`modal-seg-btn${type==="watchlist"?" on":""}`} onClick={()=>setType("watchlist")}>👁 Watchlist</button>
        </div>

        {/* Ticker with autocomplete */}
        <div className="modal-label">Ticker Symbol {sugLoading&&<span style={{color:"var(--t3)",fontWeight:400}}>— searching…</span>}</div>
        <div className="ac-wrap">
          <input className="ac-inp" placeholder="e.g. NVDA, RELIANCE.NS, ASML.AS"
            value={ticker}
            onChange={e=>{setTicker(e.target.value.toUpperCase());setErr("");}}
            onKeyDown={e=>e.key==="Enter"&&submit()}
            onBlur={()=>setTimeout(()=>setShowSug(false),150)}
            onFocus={()=>suggestions.length>0&&setShowSug(true)}
            autoComplete="off"/>
          {showSug && suggestions.length > 0 && (
            <div className="ac-drop">
              {suggestions.map(s=>(
                <div key={s.ticker} className="ac-item" onMouseDown={()=>pickSuggestion(s)}>
                  <div className="ac-ticker">{s.ticker}</div>
                  <div className="ac-name">{s.name}</div>
                  {s.exchange && <div className="ac-exch">{s.exchange}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Portfolio-only fields */}
        {type==="portfolio" && (
          <>
            <div className="modal-row">
              <div>
                <div className="modal-label">Shares / Units</div>
                <input className="modal-inp" type="number" placeholder="100"
                  value={shares} onChange={e=>setShares(e.target.value)}/>
              </div>
              <div>
                <div className="modal-label">Buy Price</div>
                <input className="modal-inp" type="number" placeholder="45.50"
                  value={buyPrice} onChange={e=>setBuyPrice(e.target.value)}/>
              </div>
            </div>
            <div className="modal-label">Buy Date (optional)</div>
            <input className="modal-inp" type="date"
              value={buyDate} onChange={e=>setBuyDate(e.target.value)}/>
          </>
        )}

        {err && <div className="modal-err" style={err.startsWith("ℹ️") ? {color:"var(--indigo)",background:"#eef2ff",borderColor:"#c7d2fe"} : {}}>{err}</div>}
        <button className="modal-submit" onClick={submit} disabled={loading}>
          {loading ? "Adding…" : type==="portfolio" ? "Add to Portfolio" : "Add to Watchlist"}
        </button>
      </div>
    </div>
  );
}

// ── STOCKS SCREEN ────────────────────────────────────
function StocksScreen({urgent, watch, good, wlReady, wlWatch, wlAvoid, onDetail, onAdd, onSetAlert}) {
  const [f, setF] = useState("All");
  const [showAdd, setShowAdd] = useState(false);
  const [showAddLot, setShowAddLot] = useState(null);  // {ticker, name} | null
  const [confirm, setConfirm] = useState(null);   // {message, onConfirm} or null
  const [editPos, setEditPos]  = useState(null);   // position object to edit, or null
  const U=urgent||[], W=watch||[], G=good||[], WR=wlReady||[], WW=wlWatch||[], WA=wlAvoid||[];

  const handleRemove = (s) => {
    const lotCount = s.lots ? s.lots.length : 1;
    const msg = lotCount > 1
      ? `Remove all ${lotCount} lots of ${s.ticker} from your portfolio?`
      : `Remove ${s.ticker} from your portfolio?`;
    setConfirm({
      message: msg,
      onConfirm: async () => {
        setConfirm(null);
        try {
          if (s.lots && s.lots.length > 1) {
            await Promise.all(s.lots.map(lot => deletePosition(lot.id)));
          } else {
            await deletePosition(s.id);
          }
          onAdd && onAdd();
        } catch {}
      },
    });
  };
  const handleRemoveWL = (s) => {
    setConfirm({
      message: `Remove ${s.ticker} from watchlist?`,
      onConfirm: async () => {
        setConfirm(null);
        try { await removeFromWatchlist(s.ticker); onAdd && onAdd(); } catch {}
      },
    });
  };
  const handleEdit = (s) => setEditPos(s);
  const handleEditLot = (lot, stock) => {
    setEditPos({
      id:       lot.id,
      shares:   lot.shares,
      buy:      lot.buy_price,
      buy_date: lot.buy_date || "",
      ticker:   stock.ticker,
      name:     stock.name,
    });
  };
  const handleDeleteLot = (lotId, stock) => {
    setConfirm({
      message: `Remove this lot of ${stock.ticker}?`,
      onConfirm: async () => {
        setConfirm(null);
        try { await deletePosition(lotId); onAdd && onAdd(); } catch {}
      },
    });
  };

  const byC = arr => f==="🇺🇸 US"?arr.filter(s=>s.flag==="🇺🇸"):f==="🇪🇺 Europe"?arr.filter(s=>s.flag==="🇪🇺"):f==="🇮🇳 India"?arr.filter(s=>s.flag==="🇮🇳"):arr;
  const fU=byC(U), fW=byC(W), fG=byC(G);
  const fWR=byC(WR), fWW=byC(WW), fWA=byC(WA);

  const myStocksSlices = [
    {label:"Urgent",  color:"var(--rose)",    items:fU, onDetail, onRemove:handleRemove, onEdit:handleEdit, onSetAlert, onAddLot:s=>setShowAddLot({ticker:s.ticker,name:s.name}), onEditLot:handleEditLot, onDeleteLot:handleDeleteLot},
    {label:"Monitor", color:"var(--amber)",   items:fW, onDetail, onRemove:handleRemove, onEdit:handleEdit, onSetAlert, onAddLot:s=>setShowAddLot({ticker:s.ticker,name:s.name}), onEditLot:handleEditLot, onDeleteLot:handleDeleteLot},
    {label:"Stable",  color:"var(--emerald)", items:fG, onDetail, onRemove:handleRemove, onEdit:handleEdit, onSetAlert, onAddLot:s=>setShowAddLot({ticker:s.ticker,name:s.name}), onEditLot:handleEditLot, onDeleteLot:handleDeleteLot},
  ];
  const watchlistSlices = [
    {label:"Ready",   color:"var(--emerald)", items:fWR, isWatch:true, onRemove:handleRemoveWL, onSetAlert},
    {label:"Waiting", color:"var(--amber)",   items:fWW, isWatch:true, onRemove:handleRemoveWL, onSetAlert},
    {label:"Avoid",   color:"var(--rose)",    items:fWA, isWatch:true, onRemove:handleRemoveWL, onSetAlert},
  ];

  return (
    <div className="pad" style={{paddingTop:10}}>
      {confirm && (
        <ConfirmDialog
          message={confirm.message}
          onConfirm={confirm.onConfirm}
          onCancel={()=>setConfirm(null)}
        />
      )}
      {editPos && (
        <EditModal
          pos={editPos}
          onClose={()=>setEditPos(null)}
          onSaved={()=>{ setEditPos(null); onAdd && onAdd(); }}
        />
      )}
      {showAddLot && (
        <AddLotModal
          ticker={showAddLot.ticker}
          name={showAddLot.name}
          onClose={()=>setShowAddLot(null)}
          onAdded={()=>{ setShowAddLot(null); onAdd && onAdd(); }}
        />
      )}
      <div className="search-wrap">
        <span style={{fontSize:14,color:"var(--t3)",flexShrink:0}}>🔍</span>
        <input className="si-inp" placeholder="Search US, EU or India ticker…"/>
        <button className="si-add" onClick={()=>setShowAdd(true)}>+ Add</button>
      </div>
      {showAdd && <AddModal onClose={()=>setShowAdd(false)} onAdded={onAdd}/>}
      <div className="pills">
        {["All","My Stocks","Watchlist","🇺🇸 US","🇪🇺 Europe","🇮🇳 India"].map(p=>(
          <button key={p} className={`pill${f===p?" on":""}`} onClick={()=>setF(p)}>{p}</button>
        ))}
      </div>
      {f==="All"&&(<><PivotSection title="My Stocks" accentColor="var(--indigo)" slices={myStocksSlices} dark/><PivotSection title="Watchlist" accentColor="var(--violet)" slices={watchlistSlices}/></>)}
      {f==="My Stocks"&&<PivotSection title="My Stocks" accentColor="var(--indigo)" slices={myStocksSlices} dark/>}
      {f==="Watchlist"&&<PivotSection title="Watchlist" accentColor="var(--violet)" slices={watchlistSlices}/>}
      {["🇺🇸 US","🇪🇺 Europe","🇮🇳 India"].includes(f)&&(
        <>
          {(fU.length+fW.length+fG.length)>0&&<PivotSection title="My Stocks" accentColor="var(--indigo)" slices={myStocksSlices} dark/>}
          {(fWR.length+fWW.length+fWA.length)>0&&<PivotSection title="Watchlist" accentColor="var(--violet)" slices={watchlistSlices}/>}
          {(fU.length+fW.length+fG.length)===0&&(fWR.length+fWW.length+fWA.length)===0&&(
            <div style={{textAlign:"center",padding:"40px 20px"}}>
              <div style={{fontSize:32,marginBottom:12}}>{f==="🇺🇸 US"?"🇺🇸":f==="🇪🇺 Europe"?"🇪🇺":"🇮🇳"}</div>
              <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:14,color:"var(--t2)",marginBottom:6}}>No {f} stocks yet</div>
              <div style={{fontSize:12,color:"var(--t3)"}}>Add a ticker above</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}



// ── SMART PICKS ──────────────────────────────────────
// All 11 GICS sectors — always shown even if empty
const ALL_GICS_SECTORS = [
  "Information Technology",
  "Health Care",
  "Financials",
  "Consumer Discretionary",
  "Consumer Staples",
  "Industrials",
  "Energy",
  "Materials",
  "Utilities",
  "Real Estate",
  "Communication Services",
];

// Short labels for sector pills (space-constrained mobile)
const SECTOR_SHORT = {
  "Information Technology": "IT",
  "Health Care": "Health Care",
  "Financials": "Financials",
  "Consumer Discretionary": "Consumer Disc",
  "Consumer Staples": "Staples",
  "Industrials": "Industrials",
  "Energy": "Energy",
  "Materials": "Materials",
  "Utilities": "Utilities",
  "Real Estate": "Real Estate",
  "Communication Services": "Comm Services",
};

function fmtUpdatedAt(iso) {
  if (!iso) return null;
  try {
    const dt = new Date(iso + (iso.endsWith("Z") ? "" : "Z"));
    const diffMs = Date.now() - dt.getTime();
    const diffH = Math.floor(diffMs / 3600000);
    if (diffH < 1) {
      const diffM = Math.floor(diffMs / 60000);
      return diffM <= 1 ? "just now" : `${diffM}m ago`;
    }
    if (diffH < 24) return `${diffH}h ago`;
    return `${Math.floor(diffH / 24)}d ago`;
  } catch { return null; }
}

function PickRow({s, expKey, exp, setExp, onSetAlert, onRemove, trackedSet}) {
  const open = exp === expKey;
  const c = tc(s.trust);
  const recColor = s.rcls==="rr-sb"?"var(--indigo)":s.rcls==="rr-b"?"var(--emerald)":"var(--amber)";
  const recBg = s.rcls==="rr-sb"?"#eef2ff":s.rcls==="rr-b"?"var(--emerald2)":"var(--amber2)";
  const isDip = s.is_dip;
  const hasCv = s.cvScore > 0;
  const [showFilters, setShowFilters] = useState(false);
  return (
    <div>
      <div onClick={()=>setExp(open?null:expKey)}
        style={{display:"grid",gridTemplateColumns:"1.4fr .95fr .48fr .48fr .48fr .65fr .4fr",
          alignItems:"center",padding:"7px 12px",borderBottom:"1px solid rgba(15,23,42,.04)",
          cursor:"pointer",transition:"background .15s",gap:4,
          background:open?"rgba(91,114,248,.018)":isDip?"rgba(5,150,105,.025)":"transparent"}}>
        <div style={{minWidth:0}}>
          <div style={{display:"flex",alignItems:"center",gap:5}}>
            <div style={{width:5,height:5,borderRadius:"50%",background:isDip?"var(--emerald)":recColor,flexShrink:0}}/>
            <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{s.ticker}</span>
            {isDip&&(()=>{const cap=s.safety_capped||s.unwind;
              // Never show a positive % next to "DIP". Prefer the qualifying
              // multi-day drop; otherwise use the actual pullback (more-negative
              // of today vs week) so a post-peak dip that's up on the week still
              // reads as a drop, not "DIP +17%wk".
              let w;
              if(s.dip_pct!=null) w=`${s.dip_pct.toFixed(1)}%/${(s.dip_window||"5D").toLowerCase()}`;
              else {const drop=Math.min(s.change_pct||0, s.week_change||0); w=drop<0?`${drop.toFixed(1)}%`:"";}
              return(
              <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:cap?"var(--rose)":"var(--emerald)",background:cap?"var(--rose2)":"var(--emerald2)",padding:"1px 5px",borderRadius:3,whiteSpace:"nowrap"}}>{cap?"⚠ ":"DIP "}{w}</span>);})()}
            {trackedSet.has(s.ticker)&&<span style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--emerald)",background:"var(--emerald2)",padding:"1px 4px",borderRadius:3}}>✓</span>}
            {hasCv&&s.mixedSignals&&<span style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--amber)",background:"var(--amber2)",padding:"1px 5px",borderRadius:3}}>~</span>}
          </div>
          <div style={{fontSize:8,color:"var(--t3)",marginTop:1,paddingLeft:10,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.name}</div>
          {s.price > 0 && <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t2)",paddingLeft:10,marginTop:1}}>{s.curr}{s.price < 1000 ? s.price.toFixed(2) : s.price.toFixed(0)}<span style={{marginLeft:4,color:s.change_pct>=0?"var(--emerald)":"var(--rose)"}}>{s.change_pct>=0?"+":""}{s.change_pct.toFixed(1)}%</span></div>}
        </div>
        <div><span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:600,color:recColor,background:recBg,padding:"2px 5px",borderRadius:4}}>{s.rec}</span></div>
        {/* CV column */}
        <div style={{textAlign:"center"}}>
          {hasCv
            ? <span title="Conviction Score" style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.cvScore>=80?"var(--indigo)":s.cvScore>=70?"var(--emerald)":"var(--amber)"}}>{s.cvScore}</span>
            : <span style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:c}}>{s.trust}</span>
          }
        </div>
        {/* TECH column */}
        <div style={{textAlign:"center"}}>
          {hasCv
            ? <span title="Technical strength (MA, RSI, momentum)" style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.techScore>=70?"var(--emerald)":s.techScore>=50?"var(--amber)":"var(--rose)"}}>{s.techScore}</span>
            : <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>—</span>
          }
        </div>
        {/* ANAL column */}
        <div style={{textAlign:"center"}}>
          {hasCv
            ? <span title="Analyst conviction (coverage, targets, sentiment)" style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.anaScore>=70?"var(--emerald)":s.anaScore>=50?"var(--amber)":"var(--rose)"}}>{s.anaScore}</span>
            : <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>—</span>
          }
        </div>
        {/* Upside column — with directional triangle */}
        <div style={{textAlign:"center"}}>
          {(()=>{
            const isPos = s.potential && s.potential.startsWith("+");
            const isNeg = s.potential && s.potential.startsWith("-");
            return <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:600,
              color:isNeg?"var(--rose)":"var(--emerald)"}}>
              {isNeg?"↓":isPos?"↑":""}{s.potential}
            </span>;
          })()}
        </div>
        <div style={{textAlign:"center",display:"flex",flexDirection:"column",alignItems:"center",gap:2}}>
          <span style={{fontSize:8,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
          <button onClick={e=>{e.stopPropagation();onRemove(s.ticker,e);}} style={{fontSize:8,color:"var(--t3)",background:"none",border:"none",cursor:"pointer",padding:0,lineHeight:1}}>✕</button>
        </div>
      </div>
      {open&&(
        <div style={{padding:"8px 12px 10px",background:"rgba(91,114,248,.018)",borderBottom:"1px solid rgba(15,23,42,.05)",animation:"exIn .2s ease"}}>
          <div style={{height:2,borderRadius:1,background:s.grad,marginBottom:7}}/>
          {s.situationLabel && (()=>{const sc=situationColor(s.situationLabel);return(
            <div style={{display:"flex",alignItems:"flex-start",gap:8,marginBottom:9,padding:"7px 9px",borderRadius:7,background:sc.bg,border:`1px solid ${sc.c}22`}}>
              <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:sc.c,whiteSpace:"nowrap",paddingTop:1}}>{s.situationLabel}</span>
              {s.situationNote&&<span style={{fontSize:10,color:"var(--t2)",lineHeight:1.5}}>{s.situationNote}</span>}
            </div>
          );})()}
          {/* Price trend strip — shows 6M / 1Y price performance so the user
              can see whether the business quality (trust score) matches the
              stock's recent price trend. Good business + falling price =
              extended correction, not disqualifying but worth knowing. */}
          {(s.h6m !== 0 || s.h1y !== 0) && (
            <div style={{display:"flex",gap:6,marginBottom:9}}>
              <div style={{flex:1,background:"rgba(15,23,42,.03)",borderRadius:7,padding:"5px 8px",textAlign:"center",border:"1px solid rgba(15,23,42,.05)"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:2,textTransform:"uppercase",letterSpacing:.8}}>6M Return</div>
                <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.h6m>=0?"var(--emerald)":"var(--rose)"}}>{s.h6m>=0?"+":""}{s.h6m.toFixed(0)}%</div>
              </div>
              <div style={{flex:1,background:"rgba(15,23,42,.03)",borderRadius:7,padding:"5px 8px",textAlign:"center",border:"1px solid rgba(15,23,42,.05)"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:2,textTransform:"uppercase",letterSpacing:.8}}>1Y Return</div>
                <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.h1y>=0?"var(--emerald)":"var(--rose)"}}>{s.h1y>=0?"+":""}{s.h1y.toFixed(0)}%</div>
              </div>
            </div>
          )}
          {/* Conviction score section (when available) */}
          {hasCv&&(
            <div style={{marginBottom:9}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
                <span style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1.2}}>Conviction Score</span>
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:s.cvScore>=80?"var(--indigo)":s.cvScore>=70?"var(--emerald)":"var(--amber)"}}>{s.cvScore}/100</span>
                  {s.mixedSignals&&<span style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--amber)",background:"var(--amber2)",border:"1px solid #fcd34d",padding:"1px 6px",borderRadius:4}}>Mixed signals</span>}
                </div>
              </div>
              {/* 3-lens bars */}
              <div style={{display:"flex",gap:0,borderRadius:7,overflow:"hidden",border:"1px solid rgba(15,23,42,.06)"}}>
                {[
                  {l:"Fundamental",v:s.fundScore,c:"#5b72f8",w:"40%"},
                  {l:"Technical",v:s.techScore,c:"#059669",w:"30%"},
                  {l:"Analyst",v:s.anaScore,c:"#7c3aed",w:"30%"},
                ].map((p,j)=>(
                  <div key={j} style={{flex:1,padding:"5px 4px",textAlign:"center",background:"var(--card2)",borderRight:j<2?"1px solid rgba(15,23,42,.06)":"none"}}>
                    <div style={{fontFamily:"var(--mono)",fontSize:6,color:"var(--t3)",marginBottom:1}}>{p.l}</div>
                    <div style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,color:p.v>=70?p.c:p.v>=50?"var(--amber)":"var(--rose)"}}>{p.v}<span style={{fontSize:6,color:"var(--t3)"}}>/100</span></div>
                    <div style={{fontSize:6,color:"var(--t3)",marginBottom:1}}>{p.w} weight</div>
                    <div style={{height:2,background:"var(--t4)",borderRadius:1,overflow:"hidden"}}><div style={{height:"100%",background:p.v>=70?p.c:p.v>=50?"var(--amber)":"var(--rose)",width:`${p.v}%`}}/></div>
                  </div>
                ))}
              </div>
              {/* Filter count + toggle */}
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginTop:6}}>
                <span style={{fontSize:9,color:"var(--t3)"}}>
                  <span style={{color:"var(--emerald)",fontWeight:600}}>{s.filtersPassed} pass</span>
                  {s.filtersFailed>0&&<span style={{color:"var(--rose)",fontWeight:600,marginLeft:6}}>{s.filtersFailed} fail</span>}
                  {s.filtersUnknown>0&&<span style={{color:"var(--t3)",marginLeft:6}}>{s.filtersUnknown} unknown</span>}
                </span>
                <button onClick={e=>{e.stopPropagation();setShowFilters(v=>!v);}} style={{fontSize:9,color:"var(--indigo)",background:"none",border:"none",cursor:"pointer",padding:0}}>
                  {showFilters?"Hide":"Show"} all 35 filters
                </button>
              </div>
              {/* 35-filter breakdown */}
              {showFilters&&s.filterResults.length>0&&(
                <div style={{marginTop:6,borderRadius:7,border:"1px solid rgba(15,23,42,.06)",overflow:"hidden"}}>
                  {["fundamental","technical","analyst"].map(lens=>{
                    const lensFilters = s.filterResults.filter(f=>f.lens===lens);
                    if (!lensFilters.length) return null;
                    const lensLabel = lens==="fundamental"?"Fundamental (F=40%)":lens==="technical"?"Technical (F=30%)":"Analyst (F=30%)";
                    const lensColor = lens==="fundamental"?"#5b72f8":lens==="technical"?"#059669":"#7c3aed";
                    return (
                      <div key={lens}>
                        <div style={{padding:"4px 8px",background:lens==="fundamental"?"rgba(91,114,248,.06)":lens==="technical"?"rgba(5,150,105,.06)":"rgba(124,58,237,.06)",borderBottom:"1px solid rgba(15,23,42,.04)"}}>
                          <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:lensColor,textTransform:"uppercase",letterSpacing:1}}>{lensLabel}</span>
                        </div>
                        {lensFilters.map((f,j)=>(
                          <div key={f.id} style={{display:"flex",alignItems:"flex-start",gap:8,padding:"4px 8px",borderBottom:j<lensFilters.length-1?"1px solid rgba(15,23,42,.03)":"none",background:"var(--white)"}}>
                            <span style={{fontSize:8,width:10,flexShrink:0,color:f.status==="PASS"?"var(--emerald)":f.status==="FAIL"?"var(--rose)":"var(--t3)",fontWeight:700}}>{f.status==="PASS"?"✓":f.status==="FAIL"?"✗":"?"}</span>
                            <div style={{flex:1,minWidth:0}}>
                              <div style={{fontSize:8,color:f.status==="PASS"?"var(--t1)":"var(--t2)",lineHeight:1.3}}>{f.name}</div>
                              {f.value&&<div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginTop:1}}>{f.value}{f.threshold?` (need ${f.threshold})`:""}</div>}
                              {f.note&&f.status==="FAIL"&&<div style={{fontSize:7,color:"var(--rose)",marginTop:1,lineHeight:1.3}}>{f.note}</div>}
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {/* Original 3-pillar trust bars (shown only when no conviction data) */}
          {!hasCv&&(
            <div style={{display:"flex",gap:0,marginBottom:8,borderRadius:7,overflow:"hidden",border:"1px solid rgba(15,23,42,.06)"}}>
              {[{l:"Business",v:s.b,m:s.bm,c:"#5b72f8"},{l:"Smart $",v:s.s,m:s.sm,c:"#7c3aed"},{l:"Momentum",v:s.m,m:s.mm,c:"#059669"}].map((p,j)=>(
                <div key={j} style={{flex:1,padding:"5px 4px",textAlign:"center",background:"var(--card2)",borderRight:j<2?"1px solid rgba(15,23,42,.06)":"none"}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:1}}>{p.l}</div>
                  <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:p.c}}>{p.v}<span style={{fontSize:7,color:"var(--t3)"}}>/{p.m}</span></div>
                  <div style={{height:2,background:"var(--t4)",borderRadius:1,marginTop:2,overflow:"hidden"}}><div style={{height:"100%",background:p.c,width:`${p.v/p.m*100}%`}}/></div>
                </div>
              ))}
            </div>
          )}
          <div style={{marginBottom:8}}>
            {s.fullAnalysis
              ? <div style={{fontSize:10.5,color:"var(--t2)",lineHeight:1.75,borderLeft:"2.5px solid",borderLeftColor:c,paddingLeft:9}}>{s.fullAnalysis}</div>
              : s.sigs.slice(0,3).map((sig,j)=>(
                  <div key={j} style={{display:"flex",gap:6,fontSize:10,color:"var(--t2)",marginBottom:3,lineHeight:1.4}}>
                    <span style={{color:c,fontSize:7,flexShrink:0,marginTop:3}}>●</span>{sig}
                  </div>
                ))
            }
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:4,marginBottom:8}}>
            {[{l:"Upside",v:s.potential,c:"var(--emerald)"},{l:"Entry",v:s.entry,c:"var(--sky)"},{l:"Risk",v:s.risk,c:"var(--amber)"},{l:"When",v:s.horizon,c:"var(--t2)"}].map((st,j)=>(
              <div key={j} style={{background:"var(--card2)",borderRadius:6,padding:"4px 5px",textAlign:"center"}}>
                <div style={{fontFamily:"var(--mono)",fontSize:6,color:"var(--t3)",textTransform:"uppercase",marginBottom:2}}>{st.l}</div>
                <div style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:st.c,lineHeight:1.3}}>{st.v}</div>
              </div>
            ))}
          </div>
          {onSetAlert && <button onClick={e=>{e.stopPropagation();onSetAlert(s.ticker,0,null,null);}} style={{fontSize:10,padding:"6px 10px",borderRadius:7,border:"1px solid rgba(91,114,248,.2)",background:"rgba(91,114,248,.04)",color:"var(--indigo)",fontFamily:"var(--dm)",fontWeight:600,cursor:"pointer"}}>🔔 Set Alert</button>}
        </div>
      )}
    </div>
  );
}

function SmartPicksScreen({picksData, disq, accuracy, loading, onRefreshPicks, onTriggerScan, onSetAlert}) {
  const [exp,setExp] = useState(null);
  const [addQ,setAddQ] = useState("");
  const [addMsg,setAddMsg] = useState("");
  const [adding,setAdding] = useState(false);
  const [sectF,setSectF] = useState("All");
  const [trackedSet,setTrackedSet] = useState(new Set());
  const [scanMsg,setScanMsg] = useState("");

  const PD = picksData || {picks:[], sector_picks:{}, updated_at:null, scan_status:"idle"};
  const PICKS = PD.picks || [];
  const SECTOR_PICKS = PD.sector_picks || {};
  const DISQ = disq || [];
  const acc = accuracy || "—";
  const isScanning = PD.scan_status === "running";
  const updatedLabel = fmtUpdatedAt(PD.updated_at);
  const progressCurrent = PD.progress_current || 0;
  const progressTotal = PD.progress_total || 0;
  const scanProgressLabel = (isScanning && progressTotal > 0)
    ? `Scanning… ${progressCurrent} of ${progressTotal}`
    : "Scanning…";
  const hasData = PICKS.length > 0 || Object.keys(SECTOR_PICKS).length > 0;

  useEffect(()=>{
    getPicksUniverse().then(v=>setTrackedSet(new Set(v||[]))).catch(()=>{});
  }, [picksData]);

  // Current picks to show based on selected sector
  const currentPicks = sectF === "All" ? PICKS : (SECTOR_PICKS[sectF] || []);

  const handleAdd = (directTicker) => {
    const t = (directTicker || addQ).trim().toUpperCase();
    if (!t) return;
    if (!directTicker && (PICKS.some(p=>p.ticker===t) || DISQ.some(d=>d.ticker===t))) {
      setAddMsg(`${t} is already tracked`);
      return;
    }
    setAdding(true);
    addPicksUniverse(t)
      .then(()=>{
        setTrackedSet(prev=>new Set([...prev,t]));
        if (!directTicker) setAddQ("");
        setAddMsg(`${t} added — will appear when score ≥ 75`);
        if(onRefreshPicks) onRefreshPicks();
      })
      .catch(()=>setAddMsg("Could not add — check ticker spelling"))
      .finally(()=>setAdding(false));
  };

  const handleRemove = (ticker, e) => {
    e.stopPropagation();
    removePicksUniverse(ticker)
      .then(()=>{
        setTrackedSet(prev=>{ const n=new Set(prev); n.delete(ticker); return n; });
        if(onRefreshPicks) onRefreshPicks();
      })
      .catch(()=>{});
  };

  const handleTriggerScan = () => {
    setScanMsg("Scan started — results appear automatically when complete");
    if(onTriggerScan) onTriggerScan();
  };

  // Count picks per sector for badge display
  const sectorCount = (s) => (SECTOR_PICKS[s] || []).length;

  return (
    <div className="pad" style={{paddingTop:12}}>

      {/* Header */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:10}}>
        <div style={{display:"flex",alignItems:"center",gap:7}}>
          <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,color:"var(--t1)"}}>Smart Picks</span>
          <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--emerald)",background:"var(--emerald2)",border:"1px solid #a7f3d0",padding:"2px 7px",borderRadius:8,fontWeight:600}}>{acc} · 90d</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          {updatedLabel && !isScanning && (
            <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>Updated {updatedLabel}</span>
          )}
          {isScanning && (
            <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--indigo)",display:"flex",alignItems:"center",gap:4}}>
              <span style={{display:"inline-block",width:8,height:8,border:"1.5px solid var(--indigo)",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite"}}/>
              {scanProgressLabel}
            </span>
          )}
          <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{loading?"…":`${PICKS.length}`}</span>
          <button onClick={handleTriggerScan} disabled={isScanning}
            title="Start a fresh scan of the full universe"
            style={{fontFamily:"var(--mono)",fontSize:9,color:isScanning?"var(--t3)":"var(--indigo)",background:"none",border:"1px solid var(--t4)",borderRadius:6,padding:"2px 6px",cursor:isScanning?"default":"pointer",opacity:isScanning?.5:1}}>↻</button>
        </div>
      </div>

      {/* Last scan was rejected as degraded — say the picks are older than they look */}
      {PD.scan_note && !isScanning && (
        <div style={{fontFamily:"var(--dm)",fontSize:10,lineHeight:1.5,color:"var(--amber)",background:"var(--amber2)",border:"1px solid #fde68a",borderRadius:8,padding:"6px 10px",marginBottom:8}}>
          ⚠ {PD.scan_note}
        </div>
      )}

      {/* Scan message */}
      {scanMsg&&<div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--indigo)",marginBottom:8,paddingLeft:4}}>{scanMsg}</div>}

      {/* Add stock to picks universe */}
      <div style={{background:"var(--white)",borderRadius:"var(--rm)",padding:"10px 12px",marginBottom:10,border:"1px solid rgba(91,114,248,.1)",display:"flex",gap:8,alignItems:"center"}}>
        <input value={addQ} onChange={e=>{ setAddQ(e.target.value); setAddMsg(""); }}
          onKeyDown={e=>e.key==="Enter"&&handleAdd()}
          placeholder="Track a stock — e.g. NVDA, AXON…"
          style={{flex:1,border:"none",outline:"none",fontFamily:"var(--dm)",fontSize:12,color:"var(--t1)",background:"none"}}/>
        <button onClick={()=>handleAdd()} disabled={adding}
          style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,background:"linear-gradient(135deg,var(--indigo),var(--sky))",color:"#fff",border:"none",padding:"5px 11px",borderRadius:6,cursor:"pointer",opacity:adding?.6:1}}>
          {adding?"…":"+ Track"}
        </button>
      </div>
      {addMsg&&<div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--indigo)",marginBottom:8,paddingLeft:4}}>{addMsg}</div>}

      {/* First-run empty state — no data yet */}
      {!hasData && !loading && !isScanning && (
        <div style={{background:"var(--white)",borderRadius:12,padding:"24px 16px",textAlign:"center",marginBottom:12,border:"1px solid rgba(91,114,248,.1)"}}>
          <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,color:"var(--t1)",marginBottom:6}}>No picks yet</div>
          <div style={{fontFamily:"var(--dm)",fontSize:11,color:"var(--t2)",marginBottom:14,lineHeight:1.5}}>Tap the button to scan 400+ quality stocks and find the best opportunities across all 11 sectors.</div>
          <button onClick={handleTriggerScan}
            style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,background:"linear-gradient(135deg,var(--indigo),var(--sky))",color:"#fff",border:"none",padding:"8px 18px",borderRadius:8,cursor:"pointer"}}>
            Generate Picks
          </button>
        </div>
      )}

      {/* Scanning in progress banner */}
      {!hasData && isScanning && (
        <div style={{background:"var(--white)",borderRadius:12,padding:"20px",textAlign:"center",marginBottom:10,border:"1px solid rgba(91,114,248,.1)"}}>
          <span style={{display:"inline-block",width:14,height:14,border:"2px solid var(--indigo)",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite",marginRight:8,verticalAlign:"middle"}}/>
          <span style={{fontFamily:"var(--mono)",fontSize:11,color:"var(--t2)"}}>
            {progressTotal > 0
              ? `Scanning ${progressCurrent} of ${progressTotal} stocks — results appear automatically`
              : "Generating picks — results appear here automatically"}
          </span>
        </div>
      )}

      {/* Sector filter pills — All 11 GICS sectors always shown */}
      {(hasData || isScanning) && (
        <div style={{display:"flex",gap:5,marginBottom:8,overflowX:"auto",scrollbarWidth:"none",paddingBottom:2}}>
          {/* All pill */}
          <button onClick={()=>{setSectF("All");setExp(null);}}
            style={{padding:"3px 9px",borderRadius:14,border:"1.5px solid",cursor:"pointer",fontFamily:"var(--dm)",fontSize:9,fontWeight:600,whiteSpace:"nowrap",flexShrink:0,transition:"all .15s",
              borderColor:sectF==="All"?"var(--indigo)":"var(--t4)",
              background:sectF==="All"?"linear-gradient(135deg,var(--indigo),var(--sky))":"var(--white)",
              color:sectF==="All"?"#fff":"var(--t3)"}}>
            All {PICKS.length > 0 && <span style={{opacity:.7}}>({PICKS.length})</span>}
          </button>
          {/* 11 GICS sectors */}
          {ALL_GICS_SECTORS.map(s=>{
            const cnt = sectorCount(s);
            const active = sectF === s;
            const haspicks = cnt > 0;
            return (
              <button key={s} onClick={()=>{setSectF(s);setExp(null);}}
                style={{padding:"3px 9px",borderRadius:14,border:"1.5px solid",cursor:"pointer",fontFamily:"var(--dm)",fontSize:9,fontWeight:600,whiteSpace:"nowrap",flexShrink:0,transition:"all .15s",
                  borderColor:active?"var(--indigo)":"var(--t4)",
                  background:active?"linear-gradient(135deg,var(--indigo),var(--sky))":"var(--white)",
                  color:active?"#fff":"var(--t3)",
                  opacity:hasData&&!haspicks?.55:1}}>
                {SECTOR_SHORT[s]||s} {haspicks&&<span style={{opacity:.7}}>({cnt})</span>}
              </button>
            );
          })}
        </div>
      )}

      {/* Picks table */}
      {currentPicks.length > 0 && (
        <div style={{background:"var(--white)",borderRadius:12,boxShadow:"var(--shadow)",overflow:"hidden",marginBottom:10}}>
          {/* Section header when viewing a sector */}
          {sectF !== "All" && (
            <div style={{padding:"6px 12px",background:"rgba(15,23,42,.02)",borderBottom:"1px solid rgba(15,23,42,.05)"}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <div style={{width:3,height:10,borderRadius:1,background:"var(--indigo)",flexShrink:0}}/>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:10,color:"var(--t2)",textTransform:"uppercase",letterSpacing:.5}}>{sectF}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--indigo)",marginLeft:4}}>
                  {currentPicks.length >= 10 ? "Top 10" : `${currentPicks.length} pick${currentPicks.length!==1?"s":""}`}
                </span>
              </div>
              {currentPicks.length < 10 && (
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:3,paddingLeft:9}}>
                  Only {currentPicks.length} stock{currentPicks.length!==1?"s":""} in this sector {currentPicks.length!==1?"meet":"meets"} our criteria right now
                </div>
              )}
            </div>
          )}
          {/* Column headers */}
          <div style={{display:"grid",gridTemplateColumns:"1.4fr .95fr .48fr .48fr .48fr .65fr .4fr",padding:"4px 12px",background:"rgba(15,23,42,.015)",borderBottom:"1px solid rgba(15,23,42,.05)"}}>
            {["Stock","Rec","CV","TECH","ANAL","Upside",""].map((h,i)=>(
              <span key={i}
                title={h==="CV"?"Conviction Score — 35-filter composite":h==="TECH"?"Technical strength score (MA, RSI, momentum)":h==="ANAL"?"Analyst conviction score (coverage, targets, sentiment)":undefined}
                style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.6,textAlign:i>=2?"center":"left"}}>{h}</span>
            ))}
          </div>
          {currentPicks.map((s,i)=>(
            <PickRow key={s.ticker} s={s} expKey={`${sectF}:${i}`}
              exp={exp} setExp={setExp}
              onSetAlert={onSetAlert} onRemove={handleRemove} trackedSet={trackedSet}/>
          ))}
        </div>
      )}

      {/* Empty state for sector with no picks */}
      {sectF !== "All" && hasData && currentPicks.length === 0 && (
        <div style={{background:"var(--white)",borderRadius:12,padding:"16px",textAlign:"center",color:"var(--t3)",fontSize:11,fontFamily:"var(--mono)",marginBottom:10}}>
          No qualifying picks in {sectF} right now
        </div>
      )}

      {/* Blocked — quiet section */}
      {DISQ.length > 0 && (
        <>
          <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}>
            <div style={{width:3,height:10,borderRadius:1,background:"var(--rose)",flexShrink:0}}/>
            <span style={{fontFamily:"var(--dm)",fontWeight:500,fontSize:10,color:"var(--t3)"}}>Blocked — AI signals won't fire on these</span>
            <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--rose)",marginLeft:"auto",background:"var(--rose2)",padding:"1px 6px",borderRadius:6}}>{DISQ.length}</span>
          </div>
          <div style={{background:"var(--white)",borderRadius:10,overflow:"hidden",border:"1px solid rgba(225,29,72,.09)"}}>
            {DISQ.map((d,i)=>(
              <div key={i} style={{padding:"9px 12px",borderBottom:i<DISQ.length-1?"1px solid rgba(15,23,42,.04)":"none"}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:"var(--rose)",width:40,flexShrink:0}}>{d.ticker}</span>
                  <span style={{fontSize:9,color:"var(--t3)",flex:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{d.reason}</span>
                  <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:600,color:"rgba(225,29,72,.4)",flexShrink:0}}>{d.score}</span>
                </div>
                {d.unblock_condition && (
                  <div style={{fontFamily:"var(--dm)",fontSize:8,color:"var(--t3)",marginTop:3,paddingLeft:48,fontStyle:"italic"}}>
                    Unblocks when: {d.unblock_condition}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

    </div>
  );
}

// ── ANALOGS TAB ──────────────────────────────────────
function AnalogsTab({onDetail, portfolioTickers, watchlistTickers}) {
  const [data, setData]             = useState(null);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState(null);
  const [activeFilter, setFilter]   = useState("All Themes");
  const [expandedKey, setExpandedKey] = useState(null);

  useEffect(() => {
    setLoading(true);
    getAnalogs()
      .then(d => { setData(d); setError(null); })
      .catch(() => setError("Could not load analogs. Please try again later."))
      .finally(() => setLoading(false));
  }, []);

  const FILTERS = ["All Themes","Tech","Healthcare","Defense","Energy","Finance","Materials","Consumer","Indian Markets","European Markets"];
  const ptSet = portfolioTickers || new Set();
  const wlSet = watchlistTickers || new Set();

  const resilLabel = lbl => {
    if (lbl === "RESILIENT")   return {c:"var(--emerald)", bg:"var(--emerald2)"};
    if (lbl === "NORMAL")      return {c:"var(--indigo)",  bg:"#eef2ff"};
    if (lbl === "VULNERABLE")  return {c:"var(--amber)",   bg:"var(--amber2)"};
    if (lbl === "FRAGILE")     return {c:"var(--rose)",    bg:"var(--rose2)"};
    return {c:"var(--t3)", bg:"var(--card2)"};
  };

  const riskColor = r => r === "speculative" ? "var(--violet)" : "var(--t2)";

  // ── Loading skeleton ──
  if (loading) return (
    <div className="pad" style={{paddingTop:14}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <div>
          <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15}}>Analogs</div>
          <div style={{fontSize:11,color:"var(--t2)",marginTop:2}}>Stocks sharing the setup of current winners</div>
        </div>
        <span style={{display:"inline-block",width:18,height:18,border:"2.5px solid var(--indigo)",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite"}}/>
      </div>
      {[1,2,3].map(i=>(
        <div key={i} style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadow)",marginBottom:12,padding:14,opacity:0.5+i*0.15}}>
          <div style={{height:12,width:"55%",background:"var(--t4)",borderRadius:6,marginBottom:8}}/>
          <div style={{height:9,width:"75%",background:"var(--t4)",borderRadius:4,marginBottom:12}}/>
          {[1,2].map(j=>(
            <div key={j} style={{height:44,background:"var(--card2)",borderRadius:8,marginBottom:6}}/>
          ))}
        </div>
      ))}
      <div style={{textAlign:"center",fontFamily:"var(--mono)",fontSize:10,color:"var(--t3)",marginTop:8}}>
        Fetching structural data across 33 themes…
      </div>
    </div>
  );

  if (error) return (
    <div className="pad" style={{paddingTop:40,textAlign:"center"}}>
      <div style={{fontSize:24,marginBottom:12}}>⚠️</div>
      <div style={{fontFamily:"var(--dm)",fontSize:13,color:"var(--t2)",lineHeight:1.5}}>{error}</div>
    </div>
  );

  if (!data) return null;

  const themes = (data.themes || []).filter(t =>
    activeFilter === "All Themes" || t.filter_pill === activeFilter
  );

  return (
    <div className="pad" style={{paddingTop:14}}>
      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
        <div>
          <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15}}>Analogs</div>
          <div style={{fontSize:11,color:"var(--t2)",marginTop:2}}>Stocks sharing the setup of current theme winners</div>
        </div>
        <span style={{fontFamily:"var(--mono)",fontSize:9,background:"#eef2ff",color:"var(--indigo)",border:"1px solid #c7d2fe",padding:"3px 10px",borderRadius:10,fontWeight:700}}>
          {themes.reduce((s,t)=>s+t.analogs.length,0)} matches
        </span>
      </div>

      {/* Filter pills */}
      <div className="pills" style={{marginBottom:14}}>
        {FILTERS.map(f=>(
          <button key={f} className={`pill${activeFilter===f?" on":""}`} onClick={()=>setFilter(f)}>{f}</button>
        ))}
      </div>

      {/* Theme sections */}
      {themes.map(theme => (
        <div key={theme.key} style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadow)",marginBottom:14,overflow:"hidden",border:"1px solid rgba(91,114,248,.06)"}}>
          {/* Theme header */}
          <div style={{padding:"12px 14px 10px",borderBottom:"1px solid rgba(15,23,42,.05)"}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:4}}>
              <span style={{fontSize:16}}>{theme.icon}</span>
              <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:13,color:"var(--t1)"}}>{theme.name}</span>
              {theme.risk_level==="speculative"&&(
                <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"var(--violet)",background:"rgba(124,58,237,.08)",border:"1px solid rgba(124,58,237,.2)",padding:"2px 7px",borderRadius:4}}>SPECULATIVE</span>
              )}
              {theme.early_winner_return_6m>10&&(
                <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"var(--emerald)",background:"var(--emerald2)",border:"1px solid #a7f3d0",padding:"2px 7px",borderRadius:4}}>
                  {theme.early_winner} +{theme.early_winner_return_6m}% 6M
                </span>
              )}
            </div>
            <div style={{fontSize:10,color:"var(--t2)",lineHeight:1.4}}>{theme.force}</div>
          </div>

          {/* Empty state */}
          {theme.analogs.length===0&&(
            <div style={{padding:"14px 16px",fontSize:11,color:"var(--t3)",fontStyle:"italic"}}>
              {theme.empty_reason||"No qualifying analogs found."}
            </div>
          )}

          {/* Analog rows */}
          {theme.analogs.map(a => {
            const rowKey = `${theme.key}:${a.ticker}`;
            const open = expandedKey === rowKey;
            const owned = ptSet.has(a.ticker);
            const onWl  = wlSet.has(a.ticker);
            const rl    = resilLabel(a.resilience?.label);
            const scoreColor = a.analog_score>=80?"var(--emerald)":a.analog_score>=65?"var(--indigo)":a.analog_score>=50?"var(--amber)":"var(--t3)";

            return (
              <div key={a.ticker} style={{borderBottom:"1px solid rgba(15,23,42,.04)"}}>
                {/* Compact row */}
                <div
                  onClick={()=>setExpandedKey(open?null:rowKey)}
                  style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",cursor:"pointer",background:open?"rgba(91,114,248,.025)":"transparent",transition:"background .15s"}}
                >
                  {/* Left: flag + ticker + name */}
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:2,flexWrap:"wrap"}}>
                      <span style={{fontSize:11}}>{a.flag}</span>
                      <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12,color:"var(--t1)"}}>{a.ticker}</span>
                      {a.analog_score>=80&&!a.already_moved&&(
                        <span style={{fontFamily:"var(--mono)",fontSize:6,fontWeight:700,color:"var(--emerald)",background:"var(--emerald2)",border:"1px solid #a7f3d0",padding:"2px 6px",borderRadius:3}}>⭐ STRONG MATCH</span>
                      )}
                      {a.already_moved&&(
                        <span style={{fontFamily:"var(--mono)",fontSize:6,fontWeight:700,color:"var(--amber)",background:"var(--amber2)",border:"1px solid #fcd34d",padding:"2px 6px",borderRadius:3}}>⚠️ ALREADY MOVED</span>
                      )}
                      {(a.trust_score||100)<65&&(
                        <span style={{fontFamily:"var(--mono)",fontSize:6,fontWeight:700,color:"var(--violet)",background:"rgba(124,58,237,.08)",border:"1px solid rgba(124,58,237,.2)",padding:"2px 6px",borderRadius:3}}>⚠️ SPECULATIVE</span>
                      )}
                      {owned&&(
                        <span style={{fontFamily:"var(--mono)",fontSize:6,fontWeight:700,color:"var(--indigo)",background:"#eef2ff",border:"1px solid #c7d2fe",padding:"2px 6px",borderRadius:3}}>⭐ YOU OWN</span>
                      )}
                      {!owned&&onWl&&(
                        <span style={{fontFamily:"var(--mono)",fontSize:6,fontWeight:700,color:"var(--sky)",background:"#e0f2fe",border:"1px solid #7dd3fc",padding:"2px 6px",borderRadius:3}}>⭐ WATCHLIST</span>
                      )}
                    </div>
                    <div style={{fontSize:9,color:"var(--t3)"}}>{a.name}</div>
                  </div>

                  {/* Right: price + analog score */}
                  <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:3,flexShrink:0}}>
                    {a.price>0&&(
                      <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:600,color:"var(--t1)"}}>{cu(a.ticker)}{a.price<1000?a.price.toFixed(2):a.price.toFixed(0)}</div>
                    )}
                    <div style={{display:"flex",alignItems:"center",gap:5}}>
                      <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:scoreColor}}>{a.analog_score}/100</span>
                      <span style={{fontSize:9,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
                    </div>
                  </div>
                </div>

                {/* Expanded panel */}
                {open&&(
                  <div style={{padding:"13px 14px 15px",background:"linear-gradient(180deg,rgba(91,114,248,.03),transparent)",animation:"exIn .2s ease"}}>

                    {/* Why it matches */}
                    <div style={{fontSize:11,color:"var(--t1)",lineHeight:1.6,marginBottom:12,paddingLeft:10,borderLeft:"3px solid var(--indigo)"}}>
                      {a.why_matches}
                      {a.prerevenue_ref&&(
                        <span style={{display:"block",fontSize:9,color:"var(--t3)",marginTop:3}}>Pre-revenue reference — fundamental match skipped, other dimensions weighted up.</span>
                      )}
                    </div>

                    {/* 5-dimension score bar */}
                    <div style={{marginBottom:12}}>
                      <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1,marginBottom:6}}>Analog Score Breakdown</div>
                      {[
                        {label:"Theme Match",  val:a.dim_theme,          max:100, note:"Sector alignment"},
                        {label:"Size Match",   val:a.dim_size,           max:100, note:"Company scale"},
                        {label:"Fundamentals", val:a.dim_fundamentals,   max:100, note:"Business profile", skip:a.dim_fundamentals==null},
                        {label:"Sentiment",    val:a.dim_sentiment,      max:100, note:"Coverage & inst."},
                        {label:"Technical",    val:a.dim_technical,      max:100, note:"Price setup"},
                      ].map(d => d.skip ? null : (
                        <div key={d.label} style={{display:"flex",alignItems:"center",gap:8,marginBottom:5}}>
                          <div style={{width:70,fontFamily:"var(--mono)",fontSize:8,color:"var(--t2)",flexShrink:0}}>{d.label}</div>
                          <div style={{flex:1,height:5,background:"rgba(15,23,42,.07)",borderRadius:3,overflow:"hidden"}}>
                            <div style={{height:"100%",width:`${d.val||0}%`,background:"linear-gradient(90deg,var(--indigo),var(--sky))",borderRadius:3,transition:"width .4s ease"}}/>
                          </div>
                          <div style={{width:28,fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:"var(--t1)",textAlign:"right"}}>{d.val!=null?d.val:"—"}</div>
                        </div>
                      ))}
                    </div>

                    {/* Move comparison */}
                    <div style={{display:"flex",gap:6,marginBottom:12}}>
                      <div style={{flex:1,background:"rgba(5,150,105,.06)",borderRadius:8,padding:"7px 9px",textAlign:"center",border:"1px solid rgba(5,150,105,.15)"}}>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:3}}>WINNER 6M</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:"var(--emerald)"}}>{a.move_ref_6m>=0?"+":""}{a.move_ref_6m}%</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginTop:1}}>{theme.early_winner}</div>
                      </div>
                      <div style={{flex:1,background:"rgba(91,114,248,.06)",borderRadius:8,padding:"7px 9px",textAlign:"center",border:"1px solid rgba(91,114,248,.15)"}}>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:3}}>THIS STOCK 6M</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:a.move_cand_6m>=0?"var(--emerald)":"var(--rose)"}}>{a.move_cand_6m>=0?"+":""}{a.move_cand_6m}%</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginTop:1}}>{a.ticker}</div>
                      </div>
                      {a.resilience?.score!=null&&(
                        <div style={{flex:1,background:rl.bg,borderRadius:8,padding:"7px 9px",textAlign:"center",border:`1px solid ${rl.c}22`}}>
                          <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:3}}>RESILIENCE</div>
                          <div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:rl.c}}>{a.resilience.score}</div>
                          <div style={{fontFamily:"var(--mono)",fontSize:7,color:rl.c,marginTop:1}}>{a.resilience.label}</div>
                        </div>
                      )}
                    </div>

                    {/* Resilience translation */}
                    {a.resilience?.translation&&(
                      <div style={{fontSize:10,color:"var(--t2)",lineHeight:1.5,marginBottom:12,padding:"7px 10px",background:"rgba(15,23,42,.03)",borderRadius:7}}>
                        {a.resilience.translation}
                      </div>
                    )}

                    {/* Already moved note */}
                    {a.already_moved&&(
                      <div style={{fontSize:10,color:"var(--amber)",background:"var(--amber2)",borderRadius:6,padding:"7px 10px",marginBottom:12,border:"1px solid rgba(217,119,6,.2)",fontWeight:600}}>
                        ⚠️ This stock has already started moving toward the reference winner's gain. Consider waiting for a pullback.
                      </div>
                    )}

                    {/* Trust score */}
                    {a.trust_score!=null&&(
                      <div style={{fontSize:10,color:"var(--t2)",marginBottom:12}}>
                        AI trust score: <span style={{fontFamily:"var(--mono)",fontWeight:700,color:tc(a.trust_score,a.grade)}}>{a.trust_score}/100</span>
                        {a.grade&&<span style={{marginLeft:5,color:"var(--t3)"}}>({a.grade})</span>}
                      </div>
                    )}

                    {/* Action buttons — no BUY button */}
                    <div style={{display:"flex",gap:7}}>
                      <button
                        onClick={()=>{ if(onDetail) onDetail({ticker:a.ticker,name:a.name,flag:a.flag,price:a.price,trust:a.trust_score||50,rec:"HOLD"}); }}
                        style={{flex:1,padding:"9px 6px",borderRadius:9,border:"none",background:"linear-gradient(135deg,var(--indigo),var(--sky))",color:"#fff",fontFamily:"var(--dm)",fontSize:11,fontWeight:700,cursor:"pointer"}}>
                        Full Analysis →
                      </button>
                      <button
                        onClick={()=>addToWatchlist(a.ticker).catch(()=>{})}
                        style={{flex:1,padding:"9px 6px",borderRadius:9,border:"1.5px solid var(--t4)",background:"var(--white)",color:"var(--t2)",fontFamily:"var(--dm)",fontSize:11,fontWeight:600,cursor:"pointer"}}>
                        + Watchlist
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}

      {themes.length===0&&(
        <div style={{textAlign:"center",padding:"40px 20px",color:"var(--t3)",fontSize:12}}>
          No themes match the selected filter.
        </div>
      )}

      {/* Footer note */}
      <div style={{textAlign:"center",padding:"4px 20px 8px",fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",lineHeight:1.5}}>
        Analog scores measure structural similarity — not buy recommendations.<br/>
        Refreshed hourly · Data from yfinance &amp; Finnhub
      </div>
    </div>
  );
}

// ── UNWIND (correlated-selloff) UI ───────────────────
function UnwindStockCard({s}){
  const r=s.reclaim||{};
  const statusColor=r.status==="confirmed"?"var(--emerald)":(r.status==="reclaimed_day1"||r.status==="testing")?"var(--amber)":"var(--t3)";
  const rr=s.recovery_resilience||{};
  return (
    <div style={{background:"var(--white)",borderRadius:9,padding:"9px 10px",marginBottom:7,border:"1px solid rgba(15,23,42,.06)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
        <div style={{display:"flex",alignItems:"center",gap:6}}>
          <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{s.ticker}</span>
          <span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:"var(--amber)",background:"var(--amber2)",padding:"1px 5px",borderRadius:3}}>WATCHING</span>
        </div>
        <div style={{fontFamily:"var(--mono)",fontSize:10,color:"var(--t2)"}}>${s.price}<span style={{marginLeft:5,color:(s.change_pct||0)>=0?"var(--emerald)":"var(--rose)"}}>{(s.change_pct||0)>=0?"+":""}{s.change_pct}%</span></div>
      </div>
      <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:3,lineHeight:1.5}}>
        was {s.frozen_rec}{s.frozen_score!=null?` ${s.frozen_score}`:""} · scores frozen
        {s.drawdown_from_52w_high_pct!=null?` · ${s.drawdown_from_52w_high_pct}% from 52w high`:""}
        {s.next_earnings!=null?` · earnings in ${s.next_earnings}d`:""}
      </div>
      {r.level!=null?(
        <div style={{marginTop:6,padding:"6px 8px",background:"rgba(15,23,42,.03)",borderRadius:6}}>
          <span style={{fontSize:9,color:"var(--t2)"}}>Reclaim level <span style={{fontFamily:"var(--mono)",fontWeight:700,color:"var(--t1)"}}>${r.level}</span> · now ${s.price}{r.pct_below!=null?` (${r.pct_below}% below)`:""}</span>
          <div style={{fontFamily:"var(--mono)",fontSize:8.5,fontWeight:700,color:statusColor,marginTop:3}}>{r.status_label}</div>
        </div>
      ):(
        <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:5}}>{r.status_label||"No overhead level"}</div>
      )}
      <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:5}}>
        Recovery resilience: {rr.score!=null?`${rr.score}/100 (${rr.label})`:(rr.label||"Insufficient history")}
        {rr.median_recovery_days!=null?` · median recovery ${rr.median_recovery_days}d`:""}
      </div>
      {s.safety_override&&<div style={{fontSize:9,color:"var(--rose)",marginTop:4}}>⚠️ {s.safety_override}</div>}
    </div>
  );
}

function ShockBanner({s}){
  const [open,setOpen]=useState(true);
  const selloff = s.kind==="selloff";
  const accent = selloff ? "var(--rose)" : "var(--amber)";
  const bg = selloff ? "rgba(225,29,72,.05)" : "rgba(217,119,6,.06)";
  const border = selloff ? "#fecdd3" : "#fcd34d";
  return (
    <div style={{margin:"10px 12px",borderRadius:12,overflow:"hidden",border:`1.5px solid ${border}`,background:bg}}>
      <div onClick={()=>setOpen(o=>!o)} style={{padding:"10px 12px",cursor:"pointer"}}>
        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}>
          <span style={{fontSize:14}}>⚡</span>
          <span style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:13,color:accent}}>{s.name}</span>
          <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t2)",background:"rgba(15,23,42,.05)",padding:"1px 6px",borderRadius:6}}>{s.affected_count} down today</span>
          <span style={{marginLeft:"auto",fontSize:10,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
        </div>
        <div style={{fontSize:10.5,color:"var(--t2)",lineHeight:1.5}}>{s.banner_copy}</div>
        <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:4}}>
          {selloff?"Sector-wide selloff":"Sharp same-day drop"} · avg {s.today_avg}% today{s.driver?` · ${s.driver}`:""}
        </div>
      </div>
      {open && (
        <div style={{padding:"0 12px 12px",display:"flex",flexDirection:"column",gap:6}}>
          {(s.stocks||[]).map(x=>(
            <div key={x.ticker} style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"var(--white)",borderRadius:8,padding:"7px 10px",border:"1px solid rgba(15,23,42,.06)"}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{x.ticker}</span>
                <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"var(--amber)",background:"var(--amber2)",padding:"1px 5px",borderRadius:3}}>WATCH</span>
              </div>
              <div style={{fontFamily:"var(--mono)",fontSize:10,color:"var(--t2)"}}>${x.price}<span style={{marginLeft:6,color:"var(--rose)",fontWeight:700}}>{x.change_pct}%</span><span style={{marginLeft:6,color:"var(--t3)",fontSize:8}}>{x.week_change>=0?"+":""}{x.week_change}% wk</span></div>
            </div>
          ))}
          <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",lineHeight:1.5,marginTop:2}}>
            Informational — a same-day correlated move. Doesn't change any recommendation; the −8% cap still applies to the sharpest drops.
          </div>
        </div>
      )}
    </div>
  );
}

function UnwindBanner({u}){
  const [open,setOpen]=useState(true);
  const st=u.stabilization||{criteria:[],met_count:0,total:4};
  const stabilized=st.stabilized;
  const accent=stabilized?"var(--emerald)":"var(--rose)";
  return (
    <div style={{margin:"10px 12px",borderRadius:12,overflow:"hidden",border:`1.5px solid ${stabilized?"#6ee7b7":"#fecdd3"}`,background:stabilized?"rgba(5,150,105,.05)":"rgba(225,29,72,.04)"}}>
      <div onClick={()=>setOpen(o=>!o)} style={{padding:"10px 12px",cursor:"pointer"}}>
        <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}>
          <span style={{fontSize:14}}>{u.icon}</span>
          <span style={{fontFamily:"var(--syne)",fontWeight:800,fontSize:13,color:accent}}>{u.name}</span>
          <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t2)",background:"rgba(15,23,42,.05)",padding:"1px 6px",borderRadius:6}}>{u.affected_count} stocks · ~{u.day_count}d</span>
          <span style={{marginLeft:"auto",fontSize:10,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
        </div>
        <div style={{fontSize:10.5,color:"var(--t2)",lineHeight:1.5}}>
          {stabilized?`✅ THEME STABILIZED · ${u.name} — 5 days flat-or-up · Dip signals resumed`:u.banner_copy}
        </div>
        <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginTop:4}}>
          5-day avg {u.theme_5d_avg>=0?"+":""}{u.theme_5d_avg}% · driver: {u.driver}
        </div>
      </div>
      {open&&(
      <div style={{padding:"0 12px 12px"}}>
        <div style={{background:"var(--white)",borderRadius:9,padding:"9px 10px",marginBottom:10,border:"1px solid rgba(15,23,42,.06)"}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
            <span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:"var(--t2)",letterSpacing:.5,textTransform:"uppercase"}}>Stabilization tracker</span>
            <span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:800,color:accent}}>{st.met_count} of {st.total} met</span>
          </div>
          {(st.criteria||[]).map((c,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:6,padding:"2px 0"}}>
              <span style={{fontSize:11}}>{c.met?"✅":"⬜"}</span>
              <span style={{fontSize:10,color:c.met?"var(--t1)":"var(--t3)",flex:1}}>{c.label}</span>
              <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>{c.detail}</span>
            </div>
          ))}
        </div>
        {(u.stocks||[]).map(s=><UnwindStockCard key={s.ticker} s={s}/>)}
      </div>)}
    </div>
  );
}

// ── STRATEGY SCREEN ──────────────────────────────────
// ── STRATEGY → FRAMEWORKS sub-tab ────────────────────
function FrameworksTab({onDetail}){
  const [data,setData] = useState(null);
  const [fwSel,setFwSel] = useState("garp");
  const [region,setRegion] = useState("All");
  useEffect(()=>{ getFrameworks().then(setData).catch(()=>{}); },[]);
  const FWS = [{k:"garp",label:"GARP"},{k:"f_score",label:"F-Score"},{k:"rule_of_40",label:"Rule of 40"},{k:"altman_distress",label:"Altman Z"}];
  const REGIONS = ["All","US","EU","India"];
  const flagOf = r => r==="US"?"🇺🇸":r==="EU"?"🇪🇺":r==="IN"?"🇮🇳":"";
  const list = (data && data[fwSel]) || [];
  const filtered = region==="All" ? list : list.filter(x=> region==="India"?x.region==="IN":x.region===region);
  const pill = a => ({padding:"3px 9px",borderRadius:14,border:"1.5px solid",cursor:"pointer",fontFamily:"var(--dm)",fontSize:9,fontWeight:600,whiteSpace:"nowrap",flexShrink:0,borderColor:a?"var(--indigo)":"var(--t4)",background:a?"linear-gradient(135deg,var(--indigo),var(--sky))":"var(--white)",color:a?"#fff":"var(--t3)"});
  const isDistress = fwSel==="altman_distress";
  const valColor = x => ["STRONG","SAFE","PASSES"].includes(x.verdict)?"var(--emerald)":["OK","SOLID"].includes(x.verdict)?"var(--indigo)":["DISTRESS","EXPENSIVE","WEAK","BELOW"].includes(x.verdict)?"var(--rose)":"var(--amber)";
  const emptyMsg = !data ? "Computing frameworks… (statement data — first load can take a minute)"
    : isDistress ? "✅ No stocks currently flag balance-sheet distress."
    : fwSel==="rule_of_40" ? "No SaaS-type stocks scored in this scan."
    : "No qualifying stocks in this view.";
  return (
    <div style={{padding:"10px 12px 14px"}}>
      <div style={{fontSize:9.5,color:"var(--t2)",lineHeight:1.5,background:"var(--card2)",borderRadius:8,padding:"8px 10px",marginBottom:10}}>
        Frameworks are analysis lenses, not recommendations. A stock can fail a framework and still be a reasonable holding.
      </div>
      <div style={{display:"flex",gap:5,marginBottom:8,overflowX:"auto",scrollbarWidth:"none"}}>
        {FWS.map(f=><button key={f.k} onClick={()=>setFwSel(f.k)} style={pill(fwSel===f.k)}>{f.label}{data&&data.counts?` (${data.counts[f.k]||0})`:""}</button>)}
      </div>
      <div style={{display:"flex",gap:5,marginBottom:10,overflowX:"auto",scrollbarWidth:"none"}}>
        {REGIONS.map(r=><button key={r} onClick={()=>setRegion(r)} style={pill(region===r)}>{r}</button>)}
      </div>
      {isDistress && <div style={{fontSize:9,color:"var(--rose)",marginBottom:8,lineHeight:1.5}}>⚠️ Informational risk view — flagged for balance-sheet distress. This does NOT change the app's recommendation.</div>}
      <div style={{background:"var(--white)",borderRadius:12,boxShadow:"var(--shadowsm)",overflow:"hidden"}}>
        {filtered.length===0 ? <div style={{padding:"28px 20px",textAlign:"center",color:"var(--t3)",fontSize:11,lineHeight:1.5}}>{emptyMsg}</div>
        : filtered.map((x,i)=>(
          <div key={x.ticker} onClick={()=>onDetail&&onDetail({ticker:x.ticker,name:x.name,flag:flagOf(x.region),price:0,trust:x.trust||50,rec:x.grade||"—"})}
            style={{display:"grid",gridTemplateColumns:"1.5fr .95fr .55fr",alignItems:"center",padding:"9px 12px",borderTop:i>0?"1px solid rgba(15,23,42,.04)":"none",cursor:"pointer",gap:6}}>
            <div style={{minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:5}}>
                <span style={{fontSize:11}}>{flagOf(x.region)}</span>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{x.ticker}</span>
              </div>
              <div style={{fontSize:8,color:"var(--t3)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{x.name}</div>
            </div>
            <div style={{textAlign:"center"}}><span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,color:valColor(x)}}>{x.label}</span></div>
            <div style={{textAlign:"right"}}><span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>T{x.trust!=null?x.trust:"—"}</span></div>
          </div>
        ))}
      </div>
      <div style={{textAlign:"center",padding:"8px 16px",fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",lineHeight:1.5}}>
        GARP by PEG (cheapest first) · F-Score &amp; Rule of 40 by score · Altman = distress-risk list.<br/>Trust (T) shown for context only — frameworks never change any recommendation.
      </div>
    </div>
  );
}

// ── STRATEGY → PULSE (Sector Rotation) sub-tab ────────────────────
function PulseTab({onDetail}){
  const [data,setData] = useState(null);
  const [loading,setLoading] = useState(true);
  const [openTheme,setOpenTheme] = useState(null);
  const [showHist,setShowHist] = useState(false);
  const [showHelp,setShowHelp] = useState(false);
  const load = ()=>{ setLoading(true); getRotation().then(d=>{setData(d);setLoading(false);}).catch(()=>setLoading(false)); };
  useEffect(load,[]);

  // Avanza dark palette (matches the My Stocks aesthetic).
  const BG="#111111", EXP="#0D0D0D", HOVER="#161616", T1="#F5F5F7", T2="#8E8E93",
        T3="#636366", DIV="rgba(255,255,255,.06)", POS="#4FA8F7", NEG="#FF6B9D",
        FONT="system-ui,-apple-system,'SF Pro Display',Inter,sans-serif";
  const num={fontVariantNumeric:"tabular-nums"};
  const pc = v => `${v>=0?"+":"−"}${Math.abs(v).toFixed(1)}%`;
  const col = v => v>=0?POS:NEG;
  const fmtDate = s => { if(!s) return ""; const d=new Date(s+"T00:00:00"); return isNaN(d)?s:d.toLocaleDateString(undefined,{month:"short",day:"numeric"}); };
  const joinNames = names => { const a=(names||[]).slice(0,3); if(a.length<=1) return a[0]||""; if(a.length===2) return `${a[0]} & ${a[1]}`; return `${a.slice(0,-1).join(", ")} & ${a[a.length-1]}`; };
  const strengthText = g => { const x=Math.abs(g||0); return x<3?"small — could be noise":x<=8?"moderate — worth watching":"big, clear rotation"; };
  const strengthWord = g => { const x=Math.abs(g||0); return x<3?"small":x<=8?"moderate":"big"; };
  // "23–24 Jul" (same month) or "30 Jul–2 Aug" (spanning months).
  const rangeStr = (s,e) => { const a=new Date(s+"T00:00:00"), b=new Date(e+"T00:00:00"); if(isNaN(a)||isNaN(b)) return `${s}–${e}`; const am=a.toLocaleDateString(undefined,{month:"short"}), bm=b.toLocaleDateString(undefined,{month:"short"}); return am===bm?`${a.getDate()}–${b.getDate()} ${bm}`:`${a.getDate()} ${am}–${b.getDate()} ${bm}`; };
  // Concise group noun for the headline sentence: shared lead word → "AI stocks";
  // single theme → its name; a clean family label; else "First & N more".
  const shortSide = (label,themes) => { const t=themes||[]; if(t.length===0) return label||"one group"; if(t.length===1) return t[0]; const lead=t.map(x=>x.split(/[ /]/)[0]); const counts={}; lead.forEach(w=>{counts[w]=(counts[w]||0)+1;}); const [top,n]=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]; if(n/t.length>=0.6) return `${top} stocks`; return (label && !label.includes("+"))?label:`${t[0]} & ${t.length-1} more`; };

  const det = (data && data.detection) || {};
  const state = data && data.state;
  const heatmap = (data && data.heatmap) || [];
  const wMain = (data && data.watch_main) || [];
  const wEarn = (data && data.watch_earnings) || [];
  const ended = (data && data.ended_regimes) || [];
  // A pair that has come and gone ≥2 times → surface a gentle recurrence note.
  const _pairGroups = {};
  ended.forEach(r=>{ const k=`${r.out_label}|${r.in_label}`; (_pairGroups[k]=_pairGroups[k]||[]).push(r); });
  const recurringPair = Object.values(_pairGroups).find(g=>g.length>=2);
  const pairs = (data && data.stock_pairs) || [];
  const sessLabel = (data && data.session_label) || "—";
  const fallback = data && data.data_fallback;

  const outNames = (det.out?.themes||[]).map(t=>t.name);
  const inNames  = (det.in?.themes||[]).map(t=>t.name);

  const sessColor = sessLabel==="PREMARKET"?"#FFD60A":sessLabel==="LIVE"?POS:T2;
  const asOf = data && data.as_of ? new Date(data.as_of).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}) : "";

  const card = {background:BG,borderRadius:14,overflow:"hidden"};
  const lbl = {fontSize:8,letterSpacing:1,textTransform:"uppercase",color:T3,fontWeight:700};
  const subtitle = t => <div style={{fontSize:9,color:T3,marginBottom:6,paddingLeft:2,lineHeight:1.4}}>{t}</div>;

  // Plain-language sides for the active banner.
  const SideLine = ({emoji,label,color,themes}) => (
    <div style={{marginBottom:6}}>
      <div style={{fontSize:10.5,fontWeight:700,color,marginBottom:2}}>{emoji} {label}</div>
      <div style={{fontSize:10,color:T1,...num,paddingLeft:16}}>
        {(themes||[]).slice(0,3).map(t=>`${t.name} ${pc(t.today_pct!=null?t.today_pct:t.avg_pct)}`).join(" · ")} <span style={{color:T3,fontSize:8.5}}>today</span>
      </div>
    </div>
  );

  // [How to read?] — plain explanations + one worked, clearly-fake sample per state.
  const ExampleBox = ({children}) => (
    <div style={{background:EXP,border:`1px dashed ${DIV}`,borderRadius:8,padding:"8px 10px",marginTop:6}}>
      <div style={{...lbl,color:"#FFD60A",marginBottom:4}}>Example · not live data</div>
      {children}
    </div>
  );

  return (
    <div style={{background:"#000",borderRadius:14,margin:"8px",padding:"12px 12px 16px",fontFamily:FONT}}>
      {/* 1 — HEADER */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:8}}>
        <div>
          <div style={{fontWeight:700,fontSize:15,color:T1}}>Pulse — Sector Rotation</div>
          <div style={{fontSize:9.5,color:T2,marginTop:3,display:"flex",alignItems:"center",gap:6}}>
            <span style={{...lbl,color:sessColor,fontSize:8.5}}>● {sessLabel}</span>
            <span style={{color:T3}}>{asOf}</span>
          </div>
        </div>
        <div style={{display:"flex",gap:6}}>
          <button onClick={()=>setShowHelp(!showHelp)} style={{background:showHelp?"#1e2a3a":HOVER,border:`1px solid ${DIV}`,color:showHelp?POS:T2,borderRadius:9,padding:"5px 10px",fontSize:9.5,fontWeight:600,cursor:"pointer",fontFamily:FONT}}>How to read?</button>
          <button onClick={load} disabled={loading} style={{background:HOVER,border:`1px solid ${DIV}`,color:T2,borderRadius:9,padding:"5px 10px",fontSize:9.5,fontWeight:600,cursor:"pointer",fontFamily:FONT}}>{loading?"…":"↻"}</button>
        </div>
      </div>

      {/* [How to read?] expandable — 3 labeled examples + section explanations */}
      {showHelp && (
        <div style={{...card,padding:"12px 14px",marginBottom:12,border:`1px solid ${DIV}`}}>
          <div style={{fontSize:11,fontWeight:700,color:T1,marginBottom:8}}>What this tab shows</div>

          <div style={{fontSize:9,color:T3,fontWeight:700,marginTop:2}}>WHEN THERE IS A ROTATION</div>
          <ExampleBox>
            <div style={{fontSize:10,color:NEG,fontWeight:700}}>🔴 SELLING: Semiconductors −3.2% today</div>
            <div style={{fontSize:10,color:POS,fontWeight:700,marginBottom:3}}>🟢 BUYING: Cybersecurity +1.8% today</div>
            <div style={{fontSize:9,color:T2,...num}}>Going on for: 3 days · gap 6.4% — moderate</div>
          </ExampleBox>
          <div style={{fontSize:9.5,color:T2,lineHeight:1.6,marginTop:5}}>Money is moving from one group of stocks to another — here, investors are selling chip stocks and buying cybersecurity stocks. Three days in a row makes it a pattern rather than a one-day wobble. What it does <b>not</b> mean: that chip stocks are bad or cybersecurity stocks are cheap. It only describes where money went.</div>

          <div style={{fontSize:9,color:T3,fontWeight:700,marginTop:12}}>WHEN THERE IS NO ROTATION</div>
          <ExampleBox><div style={{fontSize:10,color:T1,fontWeight:600}}>"No clear pattern today."</div></ExampleBox>
          <div style={{fontSize:9.5,color:T2,lineHeight:1.6,marginTop:5}}>Some themes are up, some down, but no consistent flow from one to another. This is normal — most days look like this. Use the heatmap below to see which themes are green and red today.</div>

          <div style={{fontSize:9,color:T3,fontWeight:700,marginTop:12}}>WHEN EVERYTHING FALLS (risk-off)</div>
          <ExampleBox><div style={{fontSize:10,color:NEG,fontWeight:700}}>🔴 Broad sell-off — 24 of 30 themes red.</div></ExampleBox>
          <div style={{fontSize:9.5,color:T2,lineHeight:1.6,marginTop:5}}>Almost everything is down together. This is <b>not</b> a rotation — money isn't moving between themes, it's leaving the market. Rotation signals are hidden on days like this because they'd be misleading.</div>

          <div style={{height:1,background:DIV,margin:"12px 0"}}/>
          <div style={{fontSize:9.5,color:T2,lineHeight:1.6}}><b style={{color:T1}}>Theme heatmap:</b> today's scoreboard. Each row is a theme, showing how its stocks moved on average today and what share of them are up. Green = up, pink = down.</div>
          <div style={{fontSize:9.5,color:T2,lineHeight:1.6,marginTop:6}}><b style={{color:T1}}>Past rotations:</b> a diary of finished rotations. Useful for spotting which pairs tend to trade off — but past patterns don't repeat on schedule.</div>
        </div>
      )}

      {fallback && (
        <div style={{background:"rgba(255,214,10,.08)",border:"1px solid rgba(255,214,10,.25)",borderRadius:10,padding:"7px 10px",marginBottom:10,fontSize:9.5,color:"#FFD60A",lineHeight:1.5}}>
          ⏳ Premarket data unavailable or thin — showing the most recent regular-session close.
        </div>
      )}

      {/* 2 — WHERE MONEY IS MOVING (banner) */}
      {subtitle("Where money is moving")}
      {loading && !data ? (
        <div style={{...card,padding:"22px 16px",textAlign:"center",color:T2,fontSize:11,marginBottom:12}}>Loading…</div>
      ) : state==="insufficient" ? (
        <div style={{...card,padding:"20px 16px",textAlign:"center",marginBottom:12}}>
          <div style={{color:T1,fontSize:12,fontWeight:600,marginBottom:4}}>Building history…</div>
          <div style={{color:T3,fontSize:9.5,lineHeight:1.5}}>Seeding daily theme history — a rotation needs at least 2 days of data. Check back shortly.</div>
        </div>
      ) : state==="risk_off" ? (
        <div style={{background:"rgba(255,107,157,.10)",border:`1px solid ${NEG}55`,borderRadius:14,padding:"14px 14px",marginBottom:12}}>
          <div style={{fontSize:12.5,fontWeight:700,color:NEG,marginBottom:5}}>🔴 Broad sell-off — {det.red} of {det.total} themes red.</div>
          <div style={{fontSize:10,color:T1,lineHeight:1.55}}>Almost everything is down together. This is <b>not</b> a rotation — money isn't moving between themes, it's leaving the market. Rotation signals are hidden on days like this because they'd be misleading.</div>
        </div>
      ) : state==="active" ? (
        <div style={{background:"linear-gradient(135deg,rgba(79,168,247,.10),rgba(255,107,157,.08))",border:`1px solid ${DIV}`,borderRadius:14,padding:"13px 14px",marginBottom:12}}>
          {/* IN ONE SENTENCE */}
          <div style={{...lbl,color:T3,marginBottom:4}}>In one sentence</div>
          <div style={{fontSize:11.5,color:T1,lineHeight:1.55,marginBottom:11}}>
            For the last {det.day_count} day{det.day_count===1?"":"s"}, investors have been selling <b style={{color:NEG}}>{joinNames(outNames)}</b> stocks and buying <b style={{color:POS}}>{joinNames(inNames)}</b> stocks instead.
          </div>
          <SideLine emoji="🔴" label="SELLING (money leaving)" color={NEG} themes={det.out?.themes}/>
          <SideLine emoji="🟢" label="BUYING (money arriving)" color={POS} themes={det.in?.themes}/>
          <div style={{height:1,background:DIV,margin:"8px 0"}}/>
          <div style={{fontSize:10,color:T2,lineHeight:1.7,...num}}>
            <div><span style={{color:T3}}>How strong:</span> gap of {det.today_gap!=null?Math.abs(det.today_gap).toFixed(1):"—"}% between sides today — <b style={{color:T1}}>{strengthText(det.today_gap)}</b></div>
            <div><span style={{color:T3}}>Going on for:</span> {det.day_count} day{det.day_count===1?"":"s"} (since {fmtDate(det.start_date)})</div>
            <div><span style={{color:T3}}>Total since it started:</span> +{det.divergence_cum}%</div>
          </div>
          <div style={{fontSize:9.5,color:"#FFD60A",marginTop:9,lineHeight:1.5,fontWeight:600}}>⚠️ This can reverse any day. It's a pattern, not a promise.</div>
        </div>
      ) : (
        <div style={{...card,padding:"18px 16px",marginBottom:12}}>
          <div style={{color:T1,fontSize:12,fontWeight:600,marginBottom:4}}>No clear pattern today.</div>
          <div style={{color:T2,fontSize:9.5,lineHeight:1.6}}>Some themes are up, some down, but no consistent flow from one to another. This is normal — most days look like this. Use the heatmap below to see which themes are green and red today.</div>
        </div>
      )}

      {/* 3 — SEE IT IN ACTUAL STOCKS (active only; Part 3) */}
      {state==="active" && (
        <div style={{marginBottom:12}}>
          <div style={{fontSize:11,fontWeight:700,color:T1,marginBottom:2}}>🔍 See it in actual stocks</div>
          {subtitle("Clearest opposite pairs today")}
          <div style={card}>
            {pairs.length===0 ? (
              <div style={{padding:"14px 16px",textAlign:"center",color:T3,fontSize:9.5,lineHeight:1.5}}>No clear stock pairs today — the rotation shows at theme level but individual stocks aren't moving cleanly opposite.</div>
            ) : pairs.map((p,i)=>(
              <div key={i} style={{padding:"10px 12px",borderTop:i>0?`1px solid ${DIV}`:"none"}}>
                <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
                  <span onClick={()=>onDetail&&onDetail({ticker:p.out_ticker,name:p.out_name||p.out_ticker,flag:"",price:0,trust:50,rec:"—"})} style={{cursor:"pointer",textAlign:"right",flex:1}}>
                    <span style={{fontSize:12,fontWeight:700,color:T1}}>{p.out_ticker}</span>
                    <span style={{fontSize:10,fontWeight:700,color:NEG,marginLeft:6,...num}}>{pc(p.out_today)}</span>
                  </span>
                  <span style={{fontSize:12,color:T3}}>↔</span>
                  <span onClick={()=>onDetail&&onDetail({ticker:p.in_ticker,name:p.in_name||p.in_ticker,flag:"",price:0,trust:50,rec:"—"})} style={{cursor:"pointer",flex:1}}>
                    <span style={{fontSize:12,fontWeight:700,color:T1}}>{p.in_ticker}</span>
                    <span style={{fontSize:10,fontWeight:700,color:POS,marginLeft:6,...num}}>{pc(p.in_today)}</span>
                  </span>
                </div>
                <div style={{textAlign:"center",fontSize:8.5,color:T3,marginTop:4,...num}}>moved opposite on {p.opposite_days} of last 10 days</div>
              </div>
            ))}
            <div style={{padding:"8px 12px",fontSize:8,color:T3,lineHeight:1.55,borderTop:`1px solid ${DIV}`}}>
              These pairs tend to move in opposite directions — when one falls, the other often rises. Not a rule: on market-wide sell-off days both can fall together.
            </div>
          </div>
        </div>
      )}

      {/* 4 — QUALITY WATCH (active only) */}
      {state==="active" && (
        <div style={{marginBottom:12}}>
          {subtitle("Quality stocks in the themes money is flowing into — research candidates, not buy signals")}
          <div style={card}>
            {wMain.length===0 ? (
              <div style={{padding:"16px",textAlign:"center",color:T3,fontSize:10}}>No names clear the quality gates in the IN theme right now.</div>
            ) : wMain.map((s,i)=>(
              <div key={s.ticker} onClick={()=>onDetail&&onDetail({ticker:s.ticker,name:s.name,flag:"",price:0,trust:s.trust||50,rec:"—"})}
                style={{display:"grid",gridTemplateColumns:"1.5fr .7fr .8fr",alignItems:"center",gap:6,padding:"9px 12px",borderTop:i>0?`1px solid ${DIV}`:"none",cursor:"pointer"}}>
                <div style={{minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:6}}>
                    <span style={{fontWeight:700,fontSize:12,color:T1}}>{s.ticker}</span>
                    {s.extended && <span style={{fontSize:8,color:"#FFD60A"}} title="More than 20% above its 50-day average">⚠️ extended</span>}
                    {s.earnings_unverified && <span style={{fontSize:7.5,color:T3}}>earnings date unverified</span>}
                  </div>
                  <div style={{fontSize:8,color:T3,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.name}</div>
                </div>
                <div style={{textAlign:"center"}}>{s.change_pct!=null ? <span style={{fontSize:9.5,fontWeight:700,color:col(s.change_pct),...num}}>{pc(s.change_pct)}<span style={{color:T3,fontSize:7.5,fontWeight:400}}> today</span></span> : <span style={{fontSize:9.5,color:T3}}>—</span>}</div>
                <div style={{textAlign:"right"}}><span style={{fontSize:9.5,color:T2,...num}}>Trust {s.trust!=null?s.trust:"—"}</span></div>
              </div>
            ))}
          </div>

          {/* ⏳ EARNINGS SOON */}
          {wEarn.length>0 && (
            <div style={{marginTop:8}}>
              <div style={{...lbl,color:"#FFD60A",marginBottom:5,paddingLeft:2}}>⏳ Earnings soon · excluded</div>
              <div style={card}>
                {wEarn.slice(0,3).map((s,i)=>(
                  <div key={s.ticker} onClick={()=>onDetail&&onDetail({ticker:s.ticker,name:s.name,flag:"",price:0,trust:s.trust||50,rec:"—"})}
                    style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"8px 12px",borderTop:i>0?`1px solid ${DIV}`:"none",cursor:"pointer"}}>
                    <div style={{display:"flex",alignItems:"center",gap:7,minWidth:0}}>
                      <span style={{fontWeight:700,fontSize:11.5,color:T1}}>{s.ticker}</span>
                      <span style={{fontSize:9,color:T3,...num}}>Trust {s.trust}</span>
                    </div>
                    <span style={{fontSize:9,color:"#FFD60A",...num}}>{s.earnings_label}</span>
                  </div>
                ))}
                {wEarn.length>3 && <div style={{padding:"6px 12px",fontSize:8.5,color:T3}}>+{wEarn.length-3} more</div>}
                <div style={{padding:"6px 12px",fontSize:8,color:T3,borderTop:`1px solid ${DIV}`}}>→ each re-eligible the day after it reports</div>
              </div>
            </div>
          )}

          <div style={{fontSize:8,color:T3,lineHeight:1.55,marginTop:8,padding:"0 2px"}}>
            Research candidates from existing quality scores — not buy signals. Rotations reverse without warning.
          </div>
        </div>
      )}

      {/* 5 — FULL THEME HEATMAP */}
      <div style={{marginBottom:10}}>
        <div style={{fontSize:11,fontWeight:700,color:T1,marginBottom:2}}>Theme heatmap</div>
        {subtitle("Today's scoreboard by theme — green is up, pink is down. Tap a theme to see its stocks.")}
        <div style={card}>
          {heatmap.length===0 ? (
            <div style={{padding:"16px",textAlign:"center",color:T3,fontSize:10}}>No theme data this session.</div>
          ) : heatmap.map((t,i)=>{
            const open = openTheme===t.theme;
            const bpct = Math.round((t.breadth||0)*100);
            return (
              <div key={t.theme} style={{borderTop:i>0?`1px solid ${DIV}`:"none"}}>
                <div onClick={()=>setOpenTheme(open?null:t.theme)} style={{display:"grid",gridTemplateColumns:"1.4fr 1fr .5fr",alignItems:"center",gap:8,padding:"8px 12px",cursor:"pointer",background:open?HOVER:"transparent"}}>
                  <span style={{fontSize:10.5,color:T1,fontWeight:500,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{t.name}</span>
                  <div style={{display:"flex",alignItems:"center",gap:6}}>
                    <div style={{flex:1,height:4,background:"rgba(255,255,255,.07)",borderRadius:2,overflow:"hidden"}}>
                      <div style={{width:`${bpct}%`,height:"100%",background:col(t.avg_pct)}}/>
                    </div>
                    <span style={{fontSize:7.5,color:T3,width:26,...num}}>{bpct}%</span>
                  </div>
                  <span style={{textAlign:"right",fontSize:10,fontWeight:700,color:col(t.avg_pct),...num}}>{pc(t.avg_pct)}</span>
                </div>
                {open && (
                  <div style={{background:EXP,padding:"6px 12px 10px"}}>
                    {(t.members||[]).map(m=>(
                      <div key={m.ticker} onClick={()=>onDetail&&onDetail({ticker:m.ticker,name:m.ticker,flag:"",price:0,trust:50,rec:"—"})}
                        style={{display:"flex",justifyContent:"space-between",padding:"3px 0",cursor:"pointer"}}>
                        <span style={{fontSize:9.5,color:T2}}>{m.ticker}</span>
                        <span style={{fontSize:9.5,fontWeight:600,color:col(m.pct),...num}}>{pc(m.pct)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 6 — PAST ROTATIONS (rich cards + recurrence note) */}
      <div>
        <div style={{fontSize:11,fontWeight:700,color:T1,marginBottom:2}}>Past rotations</div>
        {subtitle("What happened before — for context only")}
        <div onClick={()=>setShowHist(!showHist)} style={{...card,padding:"9px 12px",cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <span style={{fontSize:10,color:T2}}>{ended.length} finished rotation{ended.length===1?"":"s"} on record</span>
          <span style={{color:T3,fontSize:10}}>{showHist?"▲ hide":"▼ show"}</span>
        </div>
        {showHist && (
          <div style={{display:"flex",flexDirection:"column",gap:8,marginTop:6}}>
            {ended.length===0 ? (
              <div style={{...card,padding:"14px",textAlign:"center",color:T3,fontSize:9.5}}>No finished rotations logged yet.</div>
            ) : ended.map((r,i)=>(
              <div key={i} style={{...card,padding:"12px 14px"}}>
                <div style={{fontSize:9,color:T3,marginBottom:7,...num}}>{rangeStr(r.start,r.end)} · lasted {r.days} day{r.days===1?"":"s"}</div>
                <div style={{fontSize:12,color:T1,fontWeight:600,lineHeight:1.5,marginBottom:9}}>
                  <b style={{color:NEG}}>{shortSide(r.out_label,r.out_themes)}</b> fell while <b style={{color:POS}}>{shortSide(r.in_label,r.in_themes)}</b> rose
                </div>
                <div style={{display:"flex",gap:8,marginBottom:4}}>
                  <span style={{fontSize:9.5,color:NEG,fontWeight:700,flexShrink:0,width:34}}>🔴 Fell</span>
                  <span style={{fontSize:9.5,color:T2,lineHeight:1.55}}>{(r.out_themes||[]).join(" · ")}</span>
                </div>
                <div style={{display:"flex",gap:8,marginBottom:9}}>
                  <span style={{fontSize:9.5,color:POS,fontWeight:700,flexShrink:0,width:34}}>🟢 Rose</span>
                  <span style={{fontSize:9.5,color:T2,lineHeight:1.55}}>{(r.in_themes||[]).join(" · ")}</span>
                </div>
                <div style={{fontSize:9.5,color:T3,lineHeight:1.55,...num}}>On the strongest day, the two sides were {r.max_div}% apart — a {strengthWord(r.max_div)} rotation.</div>
              </div>
            ))}
            {recurringPair && (
              <div style={{background:"rgba(255,214,10,.06)",border:"1px solid rgba(255,214,10,.18)",borderRadius:12,padding:"10px 12px"}}>
                <div style={{fontSize:10,color:T1,lineHeight:1.6}}>
                  💡 This same pair has traded off {recurringPair.length===2?"twice":`${recurringPair.length} times`} ({recurringPair.map(r=>rangeStr(r.start,r.end)).join(" and ")}). Worth noticing — but it doesn't mean it will happen again.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── STRATEGY → CONTRACTED (RPO ÷ market cap) sub-tab ────────────────────
function ContractedTab({onDetail}){
  const [data,setData] = useState(null);
  const [showHelp,setShowHelp] = useState(false);
  const [showNA,setShowNA] = useState(false);
  useEffect(()=>{ getContractedRevenue().then(setData).catch(()=>{}); },[]);

  const ranked = (data&&data.ranked)||[];
  const unavail = (data&&data.unavailable)||[];
  const na = (data&&data.na_count)||0;
  const sym = c => c==="USD"?"$":c==="EUR"?"€":c==="GBP"?"£":"";
  const bn = (v,c)=> v!=null ? `${sym(c)}${(v/1e9).toFixed(1)}B${c&&!["USD","EUR","GBP"].includes(c)?" "+c:""}` : "—";
  const mmm = s => { if(!s) return "—"; const d=new Date(s+"T00:00:00"); return isNaN(d)?s:d.toLocaleDateString(undefined,{month:"short",year:"numeric"}); };
  const chip = {fontFamily:"var(--mono)",fontSize:7.5,fontWeight:700,padding:"1px 5px",borderRadius:3,background:"#eef2ff",color:"var(--indigo)",border:"1px solid #c7d2fe"};

  return (
    <div style={{padding:"10px 12px 14px"}}>
      {/* Plain-language explainer — required */}
      <div style={{fontSize:9.5,color:"var(--t2)",lineHeight:1.6,background:"var(--card2)",borderRadius:8,padding:"9px 11px",marginBottom:8}}>
        <b>Contracted future revenue ÷ market cap.</b> A screening metric — <b>not</b> a return forecast.
        It's already-won work (order book / backlog / software RPO) that will be recognised as revenue over
        several years — <b>not profit</b>. A high ratio can also reflect low margins, execution delays, or
        client payment risk — often exactly why the market values the company low.
        <span onClick={()=>setShowHelp(!showHelp)} style={{color:"var(--indigo)",cursor:"pointer",fontWeight:700}}> {showHelp?"Less":"How to read?"}</span>
      </div>
      {showHelp && (
        <div style={{fontSize:9,color:"var(--t2)",lineHeight:1.6,padding:"0 2px 8px"}}>
          <b>Metric variants</b> (all sourced from the one GAAP figure, RPO): <b>Backlog</b> — defence/aerospace ·
          <b> Order book</b> — engineering/construction · <b>RPO</b> — SaaS/software. The underlying number is the
          same disclosure; the label reflects the business model.<br/>
          <b>Source:</b> SEC EDGAR filings (US companies + foreign issuers that file a 20-F). <b>Order book for
          Indian companies, and ARR, are not published in free structured filings</b> — those are listed as not
          available, never estimated. Every figure shows its "as of" date; anything older than 6 months is flagged <b>stale</b>.
          Trust and recommendation state come from the shared engine, unchanged — no buy signals here.
        </div>
      )}

      {/* Ranked list */}
      <div style={{display:"grid",gridTemplateColumns:"1.5fr .6fr .9fr",fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5,padding:"0 12px 4px"}}>
        <span>Stock</span><span style={{textAlign:"center"}}>Ratio</span><span style={{textAlign:"right"}}>Contracted rev · as of</span>
      </div>
      <div style={{background:"var(--white)",borderRadius:12,boxShadow:"var(--shadowsm)",overflow:"hidden"}}>
        {!data ? <div style={{padding:"26px 20px",textAlign:"center",color:"var(--t3)",fontSize:11}}>Screening filings… (first load reads SEC EDGAR — can take a minute)</div>
        : ranked.length===0 ? <div style={{padding:"26px 20px",textAlign:"center",color:"var(--t3)",fontSize:11}}>No companies with structured contracted-revenue data in this universe yet.</div>
        : ranked.map((r,i)=>(
          <div key={r.ticker} onClick={()=>onDetail&&onDetail({ticker:r.ticker,name:r.name,flag:"",price:0,trust:r.trust||50,rec:r.grade||"—"})}
            style={{display:"grid",gridTemplateColumns:"1.5fr .6fr .9fr",alignItems:"center",gap:6,padding:"9px 12px",borderTop:i>0?"1px solid rgba(15,23,42,.04)":"none",cursor:"pointer"}}>
            <div style={{minWidth:0}}>
              <div style={{display:"flex",alignItems:"center",gap:5}}>
                <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{r.ticker}</span>
                <span style={chip}>{r.variant}</span>
              </div>
              <div style={{fontSize:8,color:"var(--t3)",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{r.name}{r.trust!=null?` · Trust ${r.trust}`:""}{r.health_label?` · ${r.health_label}`:""}</div>
            </div>
            <div style={{textAlign:"center"}}>
              <span style={{fontFamily:"var(--mono)",fontSize:13,fontWeight:700,color:"var(--indigo)"}}>{r.ratio!=null?`${r.ratio}×`:"—"}</span>
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:600,color:"var(--t1)"}}>{bn(r.rpo,r.rpo_ccy)}</div>
              <div style={{fontSize:7.5,color:"var(--t3)"}}>
                as of {mmm(r.rpo_as_of)}{r.stale && <span style={{color:"var(--amber)",fontWeight:700}}> · STALE</span>}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Not-available / N/A section */}
      <div style={{marginTop:10}}>
        <div onClick={()=>setShowNA(!showNA)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 4px",cursor:"pointer"}}>
          <span style={{fontFamily:"var(--mono)",fontSize:8.5,color:"var(--t3)",textTransform:"uppercase",letterSpacing:.5}}>Not available / not applicable</span>
          <span style={{color:"var(--t3)",fontSize:10}}>{showNA?"▲":"▼"} {unavail.length}+{na}</span>
        </div>
        {showNA && (
          <div style={{background:"var(--white)",borderRadius:12,boxShadow:"var(--shadowsm)",overflow:"hidden"}}>
            <div style={{padding:"8px 12px",fontSize:9,color:"var(--t2)",lineHeight:1.5,borderBottom:"1px solid rgba(15,23,42,.04)"}}>
              <b>{na}</b> stocks show <b>N/A</b> — business models with no contracted forward revenue (banks, retail, consumer, most pharma). The rows below have a model that <i>could</i> have contracted revenue, but it isn't in free structured filings:
            </div>
            {unavail.length===0 ? <div style={{padding:"12px",textAlign:"center",color:"var(--t3)",fontSize:9.5}}>None.</div>
            : unavail.map((r,i)=>(
              <div key={r.ticker} style={{padding:"7px 12px",borderTop:i>0?"1px solid rgba(15,23,42,.04)":"none"}}>
                <div style={{display:"flex",alignItems:"center",gap:5}}>
                  <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:11}}>{r.ticker}</span>
                  <span style={{fontSize:8,color:"var(--t3)"}}>{r.name}</span>
                </div>
                <div style={{fontSize:8.5,color:"var(--t3)",lineHeight:1.4,marginTop:1}}>{r.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{textAlign:"center",padding:"9px 16px 2px",fontFamily:"var(--mono)",fontSize:7.5,color:"var(--t3)",lineHeight:1.5}}>
        Source: SEC EDGAR (RPO, ASC 606 / IFRS 15). Screening metric, not a forecast. Figures go stale — always check the "as of" date.
      </div>
    </div>
  );
}

function StrategyScreen({strategyData, onDetail}) {
  const [tab,setTab] = useState(0);
  const [exp,setExp] = useState(null);
  const [playbookCache,setPlaybookCache] = useState({});
  const [loadingKey,setLoadingKey] = useState(null);
  const SD = strategyData || {myStocks:[], watchlist:[], smartPicks:[], dipBuys:[], unwindThemes:[], sectorShocks:[]};
  // The 4 "what to do with stocks" tabs. The analytical screeners (Analogs,
  // Frameworks, Pulse, Contracted) now live under the Elite screen.
  const tabs = ["My Stocks","Watchlist","Smart Picks","Dip Buys"];
  const _tierOrder = {"A":0,"B":1,"C":2};
  const lists = [(SD.myStocks||[]).map(mapStrategy), (SD.watchlist||[]).map(mapStrategy), (SD.smartPicks||[]).map(mapStrategy),
    (SD.dipBuys||[]).map(mapStrategy).sort((a,b)=>(_tierOrder[a.dip_tier]||1)-(_tierOrder[b.dip_tier]||1)||(b.quality_score||0)-(a.quality_score||0)),
  ];
  const items = lists[tab] || [];
  const total = (SD.myStocks||[]).length+(SD.watchlist||[]).length+(SD.smartPicks||[]).length+(SD.dipBuys||[]).length;

  // For Dip Buys tab: always show all 3 grade sections even when empty.
  // Build a displayItems array that injects grade-header and empty-grade
  // sentinel objects so all three sections are always visible.
  const displayItems = tab !== 3 ? items : (()=>{
    // Unwind-affected stocks are shown under their Unwind banner, not in the
    // grade sections — so they are excluded here to avoid duplication.
    const gradeA = items.filter(x=>x.dip_tier==="A" && !x.unwind);
    const gradeB = items.filter(x=>x.dip_tier==="B" && !x.unwind);
    const gradeC = items.filter(x=>x.dip_tier==="C" && !x.unwind);
    return [
      {_isGradeHeader:true, tier:"A", count:gradeA.length},
      ...(gradeA.length>0 ? gradeA : [{_isEmptyGrade:true, tier:"A"}]),
      {_isGradeHeader:true, tier:"B", count:gradeB.length},
      ...(gradeB.length>0 ? gradeB : [{_isEmptyGrade:true, tier:"B"}]),
      {_isGradeHeader:true, tier:"C", count:gradeC.length},
      ...(gradeC.length>0 ? gradeC : [{_isEmptyGrade:true, tier:"C"}]),
    ];
  })();

  const handleExpand = (s, i) => {
    const expKey = s.situation_type === "dip_buy" ? s.ticker : i;
    const wasOpen = exp === expKey;
    setExp(wasOpen ? null : expKey);
    // Dip Buys show inline evidence — no AI playbook call needed
    if (!wasOpen && s.situation_type !== "dip_buy") {
      const key = `${s.ticker}:${s.situation_type}`;
      if (!playbookCache[key]) {
        setLoadingKey(key);
        getStrategyPlaybook(s.ticker, {
          situation_type: s.situation_type,
          current_price: s.current_price,
          change_pct: s.change_pct,
          trust_score: s.trust_score,
          grade: s.grade,
          business_score: s.business_score,
          smart_money_score: s.smart_money_score,
          momentum_score: s.momentum_score,
          pnl_pct: s.pnl_pct,
          pnl_sek: s.pnl_sek,
          shares: s.shares,
          buy_price: s.buy_price,
          name: s.name,
          is_speculative: s.is_speculative,
        }).then(res => {
          if (res?.playbook) setPlaybookCache(c=>({...c,[key]:res.playbook}));
        }).catch(()=>{}).finally(()=>setLoadingKey(null));
      }
    }
  };

  return (
    <div className="pad" style={{paddingTop:14}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
        <div>
          <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15}}>Strategy Centre</div>
          <div style={{fontSize:11,color:"var(--t2)",marginTop:2}}>Signals and context for each stock — right now</div>
        </div>
        <span style={{fontFamily:"var(--mono)",fontSize:9,background:"#eef2ff",color:"var(--indigo)",border:"1px solid #c7d2fe",padding:"3px 10px",borderRadius:10,fontWeight:700}}>{total} active</span>
      </div>
      <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadow)",overflow:"hidden"}}>
        <div style={{display:"flex",borderBottom:"1px solid var(--t4)"}}>
          {tabs.map((t,i)=>(
            <button key={i} onClick={()=>{setTab(i);setExp(null);}} style={{flex:1,padding:"10px 4px",border:"none",background:"transparent",fontFamily:"var(--dm)",fontSize:10,fontWeight:700,cursor:"pointer",color:tab===i?"var(--indigo)":"var(--t3)",borderBottom:tab===i?"2.5px solid var(--indigo)":"2.5px solid transparent",transition:"all .2s",display:"flex",flexDirection:"column",alignItems:"center",gap:3}}>
              {t}
              <span style={{fontFamily:"var(--mono)",fontSize:9,background:tab===i?"#eef2ff":"transparent",color:tab===i?"var(--indigo)":"var(--t3)",padding:"1px 5px",borderRadius:8,fontWeight:700}}>{lists[i].length}</span>
            </button>
          ))}
        </div>
        {/* Tier 4b — Unwind banners at the top of the Dip Buys tab. Affected
            stocks are grouped here under one banner per theme, forced to WATCH,
            with a live stabilization tracker and per-stock reclaim levels. */}
        {tab===3&&(SD.unwindThemes||[]).map(u=><UnwindBanner key={u.theme_key} u={u}/>)}
        {tab===3&&(SD.sectorShocks||[]).map(s2=><ShockBanner key={s2.theme_key} s={s2}/>)}
        {tab!==3&&items.length===0&&(
          <div style={{padding:"30px 20px",textAlign:"center",color:"var(--t3)",fontSize:12}}>No situations detected</div>
        )}
        {displayItems.map((s,i)=>{
          // ── Grade header sentinel ──────────────────────────────────────────
          if(s._isGradeHeader){
            const tier=s.tier;
            const tierColor=tier==="A"?"var(--emerald)":tier==="B"?"var(--amber)":"var(--sky)";
            const tierBg=tier==="A"?"rgba(5,150,105,.07)":tier==="B"?"rgba(217,119,6,.07)":"rgba(14,165,233,.07)";
            const tierBorder=tier==="A"?"#6ee7b7":tier==="B"?"#fcd34d":"#7dd3fc";
            const tierDesc=tier==="A"?"All 28 filters pass · Trust ≥ 78":tier==="B"?"Quality business in correction":"Trust 70–77 · Solid setup";
            return(
              <div key={`gh-${tier}`} style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 14px 7px",background:tierBg,borderTop:`1.5px solid ${tierBorder}`,borderBottom:`1px solid ${tierBorder}66`,marginTop:i>0?6:0}}>
                <div style={{display:"flex",alignItems:"center",gap:8}}>
                  <span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:800,color:tierColor,letterSpacing:1.5}}>GRADE {tier}</span>
                  <span style={{fontFamily:"var(--dm)",fontSize:9,color:"var(--t3)"}}>{tierDesc}</span>
                </div>
                <span style={{fontFamily:"var(--mono)",fontSize:9,fontWeight:700,color:tierColor}}>{s.count} stock{s.count!==1?"s":""}</span>
              </div>
            );
          }
          // ── Empty grade sentinel ───────────────────────────────────────────
          if(s._isEmptyGrade){
            return(
              <div key={`ge-${s.tier}`} style={{padding:"12px 16px",textAlign:"center",color:"var(--t3)",fontSize:10,fontStyle:"italic",borderBottom:"1px solid rgba(15,23,42,.04)"}}>
                No stocks qualify for Grade {s.tier} today
              </div>
            );
          }
          // ── Regular stock row ──────────────────────────────────────────────
          const isDip = s.situation_type==="dip_buy";
          const open = isDip ? exp===s.ticker : exp===i;
          const key=`${s.ticker}:${s.situation_type}`;
          const playbook=playbookCache[key];
          const loading=loadingKey===key;
          const qs = s.quality_score||0;
          return (
            <div key={s.ticker+s.situation_type}>
              <div onClick={()=>handleExpand(s,i)} style={{display:"flex",alignItems:"center",gap:10,padding:"12px 14px",borderBottom:"1px solid rgba(15,23,42,.04)",cursor:"pointer",background:open?(isDip?"rgba(217,119,6,.04)":"rgba(91,114,248,.025)"):"transparent",transition:"background .15s"}}>
                <span style={{fontSize:18,flexShrink:0}}>{s.icon}</span>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3,flexWrap:"wrap"}}>
                    <span style={{fontSize:12}}>{s.flag}</span>
                    <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:14}}>{s.ticker}</span>
                    <span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:s.col,background:s.col==="var(--rose)"?"var(--rose2)":s.col==="var(--amber)"?"var(--amber2)":s.col==="var(--emerald)"?"var(--emerald2)":"#eef2ff",padding:"2px 8px",borderRadius:4}}>{s.label}</span>
                    {isDip&&qs>0&&(
                      <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"#92400e",background:"#fef3c7",border:"1px solid #fcd34d",padding:"2px 7px",borderRadius:4}}>{qs}/100</span>
                    )}
                    {isDip&&s.dip_tier&&(
                      <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,
                        color:s.dip_tier==="A"?"var(--emerald)":s.dip_tier==="B"?"var(--amber)":"var(--sky)",
                        background:s.dip_tier==="A"?"var(--emerald2)":s.dip_tier==="B"?"var(--amber2)":"rgba(14,165,233,.1)",
                        border:`1px solid ${s.dip_tier==="A"?"#6ee7b7":s.dip_tier==="B"?"#fcd34d":"#7dd3fc"}`,
                        padding:"2px 7px",borderRadius:4}}>
                        GRADE {s.dip_tier}
                      </span>
                    )}
                    {isDip&&s.on_watchlist&&(
                      <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"var(--indigo)",background:"#eef2ff",border:"1px solid #c7d2fe",padding:"2px 7px",borderRadius:4}}>ON WATCHLIST</span>
                    )}
                    {isDip&&s.is_smart_pick&&(
                      <span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"#065f46",background:"#d1fae5",border:"1px solid #6ee7b7",padding:"2px 7px",borderRadius:4}}>⭐ SMART PICK</span>
                    )}
                  </div>
                  {(s.current_price||0) > 0 && <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)",marginBottom:2}}>{cu(s.ticker)}{(s.current_price<1000?(s.current_price).toFixed(2):(s.current_price).toFixed(0))}<span style={{marginLeft:5,color:(s.change_pct||0)>=0?"var(--emerald)":"var(--rose)"}}>{(s.change_pct||0)>=0?"+":""}{(s.change_pct||0).toFixed(1)}%</span>{isDip&&s.week_change!=null&&<span style={{marginLeft:6,fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)"}}>{s.week_change>=0?"+":""}{(s.week_change||0).toFixed(1)}% wk</span>}</div>}
                  <div style={{fontSize:11,color:"var(--t2)",lineHeight:1.4}}>{s.summary}</div>
                </div>
                <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:5,flexShrink:0}}>
                  <span style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:actionColor(s.action),background:actionBg(s.action),padding:"3px 9px",borderRadius:5,border:`1px solid ${actionColor(s.action)}33`,whiteSpace:"nowrap"}}>{actionLabel(s.action)}</span>
                  <span style={{fontSize:10,color:"var(--t3)"}}>{open?"▲":"▼"}</span>
                </div>
              </div>
              {open&&isDip&&(
                <div style={{padding:"13px 14px 15px",background:"linear-gradient(180deg,rgba(217,119,6,.04),transparent)",borderBottom:"1px solid rgba(15,23,42,.04)",animation:"exIn .2s ease"}}>
                  {/* Quality score bar */}
                  {qs>0&&(
                    <div style={{marginBottom:12}}>
                      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                        <span style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1.2}}>Quality Score</span>
                        <span style={{fontFamily:"var(--mono)",fontSize:10,fontWeight:700,color:"var(--amber)"}}>{qs}/100</span>
                      </div>
                      <div style={{height:5,background:"#fef3c7",borderRadius:3,overflow:"hidden"}}>
                        <div style={{height:"100%",width:`${qs}%`,background:"linear-gradient(90deg,var(--amber),#f59e0b)",borderRadius:3,transition:"width .4s ease"}}/>
                      </div>
                    </div>
                  )}
                  {/* Key metrics strip */}
                  <div style={{display:"flex",gap:6,marginBottom:12,flexWrap:"wrap"}}>
                    {s.trust_score>0&&<div style={{flex:1,minWidth:60,background:"rgba(217,119,6,.06)",borderRadius:8,padding:"6px 8px",textAlign:"center"}}><div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginBottom:2}}>TRUST</div><div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:"var(--amber)"}}>{s.trust_score}</div></div>}
                    {s.rsi!=null&&<div style={{flex:1,minWidth:60,background:"rgba(217,119,6,.06)",borderRadius:8,padding:"6px 8px",textAlign:"center"}}><div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginBottom:2}}>RSI</div><div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:s.rsi<40?"var(--emerald)":s.rsi<55?"var(--amber)":"var(--t2)"}}>{(s.rsi).toFixed(0)}</div></div>}
                    {s.pct_above_ma200!=null&&<div style={{flex:1,minWidth:60,background:"rgba(217,119,6,.06)",borderRadius:8,padding:"6px 8px",textAlign:"center"}}><div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginBottom:2}}>vs MA200</div><div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:(s.pct_above_ma200||0)>=0?"var(--emerald)":"var(--rose)"}}>{(s.pct_above_ma200||0)>=0?"+":""}{(s.pct_above_ma200||0).toFixed(1)}%</div></div>}
                    {s.analyst_count>0&&<div style={{flex:1,minWidth:60,background:"rgba(217,119,6,.06)",borderRadius:8,padding:"6px 8px",textAlign:"center"}}><div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",marginBottom:2}}>ANALYSTS</div><div style={{fontFamily:"var(--mono)",fontSize:12,fontWeight:700,color:"var(--t1)"}}>{(s.analyst_buy_pct||0).toFixed(0)}% buy</div></div>}
                  </div>
                  {/* Evidence text */}
                  <div style={{fontSize:12,color:"var(--t1)",lineHeight:1.7,marginBottom:12,borderLeft:`3px solid ${s.dip_tier==="A"?"var(--emerald)":s.dip_tier==="C"?"var(--sky)":"var(--amber)"}`,paddingLeft:10}}>
                    {s.evidence||s.summary}
                  </div>
                  {/* Grade B context note */}
                  {s.dip_tier==="B"&&(
                    <div style={{marginBottom:12,padding:"9px 11px",background:"rgba(217,119,6,.07)",borderRadius:8,border:"1px solid rgba(217,119,6,.2)"}}>
                      <div style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:"var(--amber)",marginBottom:4,textTransform:"uppercase",letterSpacing:.8}}>Grade B — Quality business in correction</div>
                      <div style={{fontSize:10.5,color:"var(--t2)",lineHeight:1.55}}>The short-term pullback signal is valid, but the long-term trend is still broken. This is higher risk than Grade A. If you enter, use a smaller position and a tighter stop loss.</div>
                    </div>
                  )}
                  {/* Grade C context note */}
                  {s.dip_tier==="C"&&(
                    <div style={{marginBottom:12,padding:"7px 10px",background:"rgba(14,165,233,.06)",borderRadius:8,border:"1px solid rgba(14,165,233,.2)"}}>
                      <div style={{fontFamily:"var(--mono)",fontSize:8,fontWeight:700,color:"var(--sky)",marginBottom:3,textTransform:"uppercase",letterSpacing:.8}}>Grade C — Solid setup, moderate conviction</div>
                      <div style={{fontSize:10.5,color:"var(--t2)",lineHeight:1.55}}>All signals aligned but trust score is moderate (70-77). Treat as a decent opportunity rather than a high-conviction entry.</div>
                    </div>
                  )}
                  {/* Overlap badges */}
                  {(s.on_watchlist||s.is_smart_pick)&&(
                    <div style={{marginBottom:12,padding:"8px 10px",background:"rgba(91,114,248,.05)",borderRadius:8,border:"1px solid rgba(91,114,248,.15)"}}>
                      {s.is_smart_pick&&<div style={{fontSize:11,color:"var(--indigo)",fontWeight:600,marginBottom:s.on_watchlist?4:0}}>⭐ Also a Smart Pick — top-tier quality confirmed by separate screen</div>}
                      {s.on_watchlist&&<div style={{fontSize:11,color:"var(--indigo)"}}>On your watchlist — you were already tracking this name</div>}
                    </div>
                  )}
                  {/* Analyst target if available */}
                  {s.analyst_target>0&&(
                    <div style={{fontSize:11,color:"var(--t2)",marginBottom:12}}>
                      Analyst target: <span style={{fontFamily:"var(--mono)",fontWeight:700,color:"var(--emerald)"}}>{cu(s.ticker)}{s.analyst_target.toFixed(0)}</span>
                      {s.current_price>0&&<span style={{color:"var(--t3)",marginLeft:4}}>(+{((s.analyst_target/s.current_price-1)*100).toFixed(0)}% upside)</span>}
                    </div>
                  )}
                  {/* Days to earnings warning */}
                  {s.days_to_earnings!=null&&s.days_to_earnings<=14&&s.days_to_earnings>0&&(
                    <div style={{fontSize:11,color:"var(--amber)",background:"var(--amber2)",borderRadius:6,padding:"6px 10px",marginBottom:12,fontWeight:600}}>
                      ⚠ Earnings in {s.days_to_earnings} days — consider waiting or sizing down
                    </div>
                  )}
                  <button
                    onClick={()=>{ if(onDetail) onDetail({ticker:s.ticker, name:s.name||s.ticker, flag:s.flag||"🇺🇸", price:s.current_price||0, trust:s.trust_score||50, rec:"BUY"}); }}
                    style={{width:"100%",padding:"10px",borderRadius:9,border:"none",background:"var(--emerald)",color:"#fff",fontFamily:"var(--dm)",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                    View Full Analysis →
                  </button>
                </div>
              )}
              {open&&!isDip&&(
                <div style={{padding:"13px 14px 15px",background:"linear-gradient(180deg,rgba(91,114,248,.03),transparent)",borderBottom:"1px solid rgba(15,23,42,.04)",animation:"exIn .2s ease"}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1.5,marginBottom:8}}>SIGNALS &amp; CONTEXT</div>
                  {loading?(
                    <div style={{fontSize:11,color:"var(--t3)",fontStyle:"italic",marginBottom:13,display:"flex",alignItems:"center",gap:8}}>
                      <span style={{display:"inline-block",width:10,height:10,border:"2px solid var(--indigo)",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.8s linear infinite"}}/>
                      Analysing your situation…
                    </div>
                  ):(
                    <div style={{fontSize:12,color:"var(--t1)",lineHeight:1.7,marginBottom:13,borderLeft:"3px solid "+(s.col||"var(--indigo)"),paddingLeft:10}}>
                      {playbook||s.summary}
                    </div>
                  )}
                  {/* Price trend strip — only shown for smart picks rows that
                      carry h6m_change / h1y_change from the backend. Shows the
                      6M and 1Y price return alongside the trust score so the
                      user can distinguish "good business" from "good entry". */}
                  {(s.h6m_change !== undefined && (s.h6m_change !== 0 || s.h1y_change !== 0)) && (
                    <div style={{display:"flex",gap:6,marginBottom:10}}>
                      <div style={{flex:1,background:"rgba(15,23,42,.03)",borderRadius:7,padding:"5px 8px",textAlign:"center",border:"1px solid rgba(15,23,42,.05)"}}>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:2,textTransform:"uppercase",letterSpacing:.8}}>6M Return</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.h6m_change>=0?"var(--emerald)":"var(--rose)"}}>{s.h6m_change>=0?"+":""}{(s.h6m_change||0).toFixed(0)}%</div>
                      </div>
                      <div style={{flex:1,background:"rgba(15,23,42,.03)",borderRadius:7,padding:"5px 8px",textAlign:"center",border:"1px solid rgba(15,23,42,.05)"}}>
                        <div style={{fontFamily:"var(--mono)",fontSize:7,color:"var(--t3)",marginBottom:2,textTransform:"uppercase",letterSpacing:.8}}>1Y Return</div>
                        <div style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:s.h1y_change>=0?"var(--emerald)":"var(--rose)"}}>{s.h1y_change>=0?"+":""}{(s.h1y_change||0).toFixed(0)}%</div>
                      </div>
                    </div>
                  )}
                  <button
                    onClick={()=>{ if(onDetail) onDetail({ticker:s.ticker, name:s.name||s.ticker, flag:s.flag||"🇺🇸", price:s.current_price||0, trust:s.trust_score||50, rec:s.action==="EXIT"?"SELL":s.action==="BUY"?"BUY":"HOLD"}); }}
                    style={{width:"100%",padding:"10px",borderRadius:9,border:"none",background:s.action==="EXIT"||s.action==="WAIT"?"var(--rose)":s.action==="BUY"||s.action==="STRONG BUY"?"var(--emerald)":"var(--indigo)",color:"#fff",fontFamily:"var(--dm)",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                    View Full Analysis →
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── ELITE / MUST-OWN SCREEN ──────────────────────────
function EliteScreen({eliteData, strategyData, onDetail}){
  const [exp,setExp] = useState(null);
  const [sectF,setSectF] = useState("All");
  const [eTab,setETab] = useState(0);
  const ETABS = ["Must-Own","Analogs","Frameworks","Pulse","Contracted"];
  const _sd = strategyData || {myStocks:[], watchlist:[]};
  const portfolioTickers = new Set((_sd.myStocks||[]).map(s=>s.ticker));
  const watchlistTickers = new Set((_sd.watchlist||[]).map(s=>s.ticker));
  const sectors = (eliteData && eliteData.sectors) || [];
  const total = (eliteData && eliteData.total) || 0;
  const allStocks = sectors.flatMap(s=>s.stocks||[]);
  const currentStocks = sectF==="All" ? allStocks : ((sectors.find(s=>s.sector===sectF)||{}).stocks || []);
  const pill = (active) => ({padding:"3px 9px",borderRadius:14,border:"1.5px solid",cursor:"pointer",fontFamily:"var(--dm)",fontSize:9,fontWeight:600,whiteSpace:"nowrap",flexShrink:0,transition:"all .15s",borderColor:active?"var(--indigo)":"var(--t4)",background:active?"linear-gradient(135deg,var(--indigo),var(--sky))":"var(--white)",color:active?"#fff":"var(--t3)"});

  return (
    <div className="pad" style={{paddingTop:14}}>
      <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15,marginBottom:10}}>⭐ Elite</div>
      {/* Sub-tabs: Must-Own screener + the analysis lenses (moved from Strategy). */}
      <div style={{display:"flex",gap:5,marginBottom:12,overflowX:"auto",scrollbarWidth:"none",paddingBottom:2}}>
        {ETABS.map((t,i)=>(
          <button key={i} onClick={()=>{setETab(i);setExp(null);}} style={pill(eTab===i)}>{t}</button>
        ))}
      </div>
      {eTab===1 && <AnalogsTab onDetail={onDetail} portfolioTickers={portfolioTickers} watchlistTickers={watchlistTickers}/>}
      {eTab===2 && <FrameworksTab onDetail={onDetail}/>}
      {eTab===3 && <PulseTab onDetail={onDetail}/>}
      {eTab===4 && <ContractedTab onDetail={onDetail}/>}
      {eTab===0 && !sectors.length && (
        <div style={{textAlign:"center",padding:"50px 20px",color:"var(--t3)",fontSize:12,lineHeight:1.6}}>
          Scanning the universe for must-own stocks…<br/>
          <span style={{fontSize:10}}>Come back in a moment — this runs in the background.</span>
        </div>
      )}
      {eTab===0 && sectors.length>0 && (<>
      <div style={{fontSize:11,color:"var(--t2)",marginBottom:8}}>Excellent across every dimension{total>0?` · ${total} stocks`:""}</div>
      {/* Sector filter pills — side by side, horizontal scroll (like Smart Picks) */}
      <div style={{display:"flex",gap:5,marginBottom:10,overflowX:"auto",scrollbarWidth:"none",paddingBottom:2}}>
        <button onClick={()=>{setSectF("All");setExp(null);}} style={pill(sectF==="All")}>All ({total})</button>
        {sectors.map(sec=>(
          <button key={sec.sector} onClick={()=>{setSectF(sec.sector);setExp(null);}} style={pill(sectF===sec.sector)}>
            {SECTOR_SHORT[sec.sector]||sec.sector} ({sec.count})
          </button>
        ))}
      </div>
      {/* Stocks for the selected sector — clean list, tap to expand checklist */}
      <div style={{background:"var(--white)",borderRadius:"var(--r)",boxShadow:"var(--shadow)",overflow:"hidden"}}>
        {currentStocks.map((s,i)=>{
          const sopen = exp===s.ticker;
          const cc = tc(s.trust);
          return (
            <div key={s.ticker} style={{borderTop:i>0?"1px solid rgba(15,23,42,.05)":"none"}}>
              <div onClick={()=>setExp(sopen?null:s.ticker)} style={{display:"grid",gridTemplateColumns:"1.7fr .48fr .52fr .6fr .3fr",alignItems:"center",padding:"9px 14px",cursor:"pointer",gap:6}}>
                <div style={{minWidth:0}}>
                  <span style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{s.ticker}</span>
                  <div style={{fontSize:8,color:"var(--t3)",marginTop:1,whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{s.name}</div>
                </div>
                <div style={{textAlign:"center"}}><span style={{fontFamily:"var(--mono)",fontSize:7,fontWeight:700,color:"var(--gold)",background:"#fffbeb",padding:"1px 5px",borderRadius:3}}>{s.met_count}/6</span></div>
                <div style={{textAlign:"center"}}><span title="Conviction" style={{fontFamily:"var(--mono)",fontSize:11,fontWeight:700,color:"var(--violet)"}}>{s.conviction}</span></div>
                <div style={{textAlign:"center"}}>{(s.upside_pct!=null&&s.upside_pct>0)?<span style={{fontFamily:"var(--mono)",fontSize:10,color:"var(--emerald)"}}>+{s.upside_pct}%</span>:<span style={{fontFamily:"var(--mono)",fontSize:9,color:cc}}>{s.trust}</span>}</div>
                <div style={{textAlign:"right",fontSize:11,color:"var(--t3)"}}>{sopen?"▲":"▼"}</div>
              </div>
              {sopen && (
                <div style={{padding:"2px 14px 14px"}}>
                  <div style={{display:"flex",gap:10,marginBottom:9,fontFamily:"var(--mono)",fontSize:9,color:"var(--t2)",flexWrap:"wrap"}}>
                    <span>Trust <b style={{color:cc}}>{s.trust}</b></span>
                    <span>Conviction <b style={{color:"var(--violet)"}}>{s.conviction}</b></span>
                    {s.analyst_target && <span>Target <b>${s.analyst_target}</b></span>}
                    {s.price>0 && <span>Now ${s.price}</span>}
                    <span style={{color:"var(--t3)"}}>· {SECTOR_SHORT[s.sector]||s.sector}</span>
                  </div>
                  <div style={{background:"var(--card2)",borderRadius:9,padding:"9px 11px",marginBottom:10}}>
                    {(s.criteria||[]).map((c,ci)=>(
                      <div key={ci} style={{display:"flex",alignItems:"flex-start",gap:7,padding:"3px 0"}}>
                        <span style={{fontSize:11}}>{c.met?"✅":"⬜"}</span>
                        <div style={{flex:1,minWidth:0}}>
                          <span style={{fontSize:11,fontWeight:600,color:c.met?"var(--t1)":"var(--t3)"}}>{c.label}</span>
                          <div style={{fontSize:9,color:"var(--t3)",lineHeight:1.4}}>{c.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button onClick={()=>{if(onDetail)onDetail({ticker:s.ticker,name:s.name,flag:"🇺🇸",price:s.price,trust:s.trust,rec:"BUY"});}}
                    style={{width:"100%",padding:"10px",borderRadius:9,border:"none",background:"linear-gradient(135deg,var(--violet),var(--indigo))",color:"#fff",fontFamily:"var(--dm)",fontSize:12,fontWeight:700,cursor:"pointer"}}>
                    Full Analysis →
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {currentStocks.length===0 && <div style={{padding:"30px 20px",textAlign:"center",color:"var(--t3)",fontSize:12}}>No must-own stocks in this sector.</div>}
      </div>
      <div style={{textAlign:"center",padding:"8px 20px 12px",fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",lineHeight:1.5}}>
        Must-own = strong across fundamentals, smart money, balance sheet, sentiment &amp; growth.<br/>
        Institutional signal is directional (free-tier data). Research, not advice.
      </div>
      </>)}
    </div>
  );
}

// ── APP ──────────────────────────────────────────────
// ── ADMIN PANEL (owner only) ─────────────────────────────────────────────────

// Firebase timestamps arrive as "2026-09-08T21:05:04+00:00". Do not reuse
// fmtUpdatedAt here — it appends a "Z" that turns this offset form into an
// Invalid Date.
function adminAgo(iso) {
  if (!iso) return null;
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return null;
  const m = Math.floor((Date.now() - dt.getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d < 30 ? `${d}d ago` : adminDate(iso);
}
function adminDate(iso) {
  if (!iso) return "—";
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return "—";
  return dt.toLocaleDateString(undefined, {day:"numeric", month:"short", year:"numeric"});
}
const PROVIDER_LABEL = {"password":"Email", "google.com":"Google"};

function AdminPanel({onClose}) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    getAdminUsers()
      .then(d => setData(d || {count:0, users:[]}))
      .catch(e => setErr(String((e && e.message) || e)));
  }, []);

  const users = (data && data.users) || [];
  const lbl = {fontFamily:"var(--mono)", fontSize:9, color:"var(--t3)", textTransform:"uppercase", letterSpacing:.5};

  return (
    <div className="alert-panel-overlay" onClick={onClose}>
      <div className="alert-panel-box" onClick={e=>e.stopPropagation()}>
        <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 14px"}}/>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:4}}>
          <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15,color:"var(--t1)"}}>Who's using StockPulse</div>
          <button onClick={onClose} style={{background:"var(--card2)",border:"none",borderRadius:7,padding:"4px 8px",fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",cursor:"pointer"}}>Close</button>
        </div>

        {!data && !err && (
          <div style={{textAlign:"center",padding:"28px 0",fontFamily:"var(--mono)",fontSize:11,color:"var(--t3)"}}>Loading…</div>
        )}

        {err && (
          <div style={{marginTop:12,padding:"12px 14px",background:"var(--rose2)",border:"1.5px solid #fecdd3",borderRadius:12}}>
            <div style={{fontFamily:"var(--dm)",fontSize:12,fontWeight:600,color:"var(--rose)",marginBottom:4}}>
              {err.includes("403") ? "This account is not the owner"
                : (err.includes("503") || err.includes("500")) ? "Firebase would not return the account list"
                : "Could not load accounts"}
            </div>
            <div style={{fontFamily:"var(--dm)",fontSize:11,color:"var(--t2)",lineHeight:1.5}}>
              {err.includes("403")
                ? "OWNER_UID in Railway is either unset or set to a different account than the one you are signed in with. If you have signed in with both Google and email, they are separate accounts with separate UIDs."
                : (err.includes("503") || err.includes("500"))
                ? "The service account needs the Firebase Authentication Admin role in Google Cloud IAM. The exact error is below."
                : err}
            </div>
            <div style={{marginTop:8,fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{err}</div>
          </div>
        )}

        {data && (
          <>
            <div style={{...lbl, marginBottom:14}}>
              {data.count} account{data.count===1?"":"s"} · {data.active_since_restart||0} active since last deploy
            </div>
            {users.map(u => {
              const seen = adminAgo(u.last_request);
              const signed = adminAgo(u.last_sign_in);
              return (
                <div key={u.uid} style={{background:"var(--white)",borderRadius:12,border:"1px solid rgba(15,23,42,.06)",padding:"10px 12px",marginBottom:8}}>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8}}>
                    <div style={{fontFamily:"var(--dm)",fontSize:12,fontWeight:600,color:"var(--t1)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>
                      {u.email || u.uid.slice(0,12)+"…"}
                    </div>
                    <div style={{display:"flex",gap:5,flexShrink:0}}>
                      {u.is_owner && <span style={{fontFamily:"var(--mono)",fontSize:8,padding:"2px 6px",borderRadius:5,background:"var(--emerald2)",color:"var(--emerald)"}}>YOU</span>}
                      {u.disabled && <span style={{fontFamily:"var(--mono)",fontSize:8,padding:"2px 6px",borderRadius:5,background:"var(--rose2)",color:"var(--rose)"}}>DISABLED</span>}
                    </div>
                  </div>
                  <div style={{display:"flex",justifyContent:"space-between",gap:8,marginTop:5}}>
                    <div style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>
                      {(u.providers||[]).map(p=>PROVIDER_LABEL[p]||p).join(" · ") || "—"} · joined {adminDate(u.created_at)}
                    </div>
                    <div style={{fontFamily:"var(--mono)",fontSize:9,color:seen?"var(--emerald)":"var(--t3)",flexShrink:0}}>
                      {seen ? `active ${seen}` : signed ? `signed in ${signed}` : "never signed in"}
                    </div>
                  </div>
                </div>
              );
            })}
            <div style={{marginTop:10,fontFamily:"var(--dm)",fontSize:10,color:"var(--t3)",lineHeight:1.5}}>
              "Active" is real API use and resets whenever the backend restarts, so it reads empty right after a deploy. "Signed in" comes from Firebase and only updates on a fresh sign-in — a returning user on a live session will not move it.
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function App() {
  // Auth state: undefined = loading, null = signed out, object = signed in
  const [user, setUser] = useState(undefined);
  useEffect(() => onAuthStateChanged(auth, async u => {
    setUser(u || null);  // Render immediately — never block on network
    if (u) {
      // Fire auth/me in background — triggers migration, does not block UI
      try {
        const token = await u.getIdToken();
        const r = await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await r.json();
        setIsOwner(!!(d && d.is_owner));
      } catch (_) {}
    } else {
      setIsOwner(false);
    }
  }), []);

  const [tab,setTab] = useState(0);
  const [sel,setSel] = useState(null);
  const [showEarnings,setShowEarnings] = useState(false);
  const [alertSubject,setAlertSubject] = useState(null); // {ticker,price,entryLow,entryHigh} or null
  const [showBellPanel,setShowBellPanel] = useState(false);
  const [showSignOutConfirm,setShowSignOutConfirm] = useState(false);
  const [isOwner,setIsOwner] = useState(false);
  const [showAdmin,setShowAdmin] = useState(false);

  // ── Real data state ──
  const [portfolio, setPortfolio] = useState({positions:[], summary:{}});
  const [watchlistRaw, setWatchlistRaw] = useState([]);
  const [market, setMarket] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [picksData, setPicksData] = useState({picks:[], sector_picks:{}, updated_at:null, scan_status:"idle", tickers_scanned:0, tickers_ok:0, progress_current:0, progress_total:0});
  const [picksLoading, setPicksLoading] = useState(false);
  const [disq, setDisq] = useState([]);
  const [accuracy, setAccuracy] = useState("—");
  const [strategyData, setStrategyData] = useState({myStocks:[],watchlist:[],smartPicks:[],dipBuys:[],unwindThemes:[],sectorShocks:[]});
  const [eliteData, setEliteData] = useState({sectors:[],total:0});
  const [earnings, setEarnings] = useState([]);
  const [priceAlerts, setPriceAlerts] = useState([]);
  const loadPriceAlerts = () => getPriceAlerts().then(v=>setPriceAlerts(v||[])).catch(()=>{});
  const handleSetAlert = (ticker, price, entryLow, entryHigh) => setAlertSubject({ticker, price: price||0, entryLow, entryHigh});
  const refreshData = () => {
    Promise.allSettled([getPortfolio(), getWatchlist()]).then(([pR, wR]) => {
      if(pR.status==="fulfilled") setPortfolio(pR.value||{positions:[],summary:{}});
      if(wR.status==="fulfilled") setWatchlistRaw(wR.value||[]);
    });
  };

  useEffect(() => {
    if (!user) return; // Don't fetch until authenticated
    // Keep-alive ping every 10 min so Railway never sleeps mid-session
    const ping = setInterval(() => fetch(`${BASE}/api/ping`).catch(()=>{}), 10*60*1000);

    // PRIORITY 1 — critical for Home screen (load first, update state immediately)
    getMarket().then(v => { if(v) setMarket(v); }).catch(()=>{});
    getAlerts().then(v => { setAlerts(v||[]); }).catch(()=>{});
    getPortfolio().then(v => { setPortfolio(v||{positions:[],summary:{}}); }).catch(()=>{});

    // PRIORITY 2 — Stocks screen (start together with P1, resolve slightly later)
    getWatchlist().then(v => { setWatchlistRaw(v||[]); }).catch(()=>{});
    getEarnings().then(v => { setEarnings((v||[]).map(mapEarnings)); }).catch(()=>{});
    getAccuracy().then(v => { setAccuracy(v?.accuracy_pct!=null?`${v.accuracy_pct}%`:"—"); }).catch(()=>{});
    loadPriceAlerts();

    // PRIORITY 3 — Smart Picks + Strategy (heavy, load in background after page is visible)
    setTimeout(() => {
      getDisqualified().then(v => { setDisq((v||[]).map(mapDisq)); }).catch(()=>{});
      setPicksLoading(true);
      getPicks().then(v => {
        if (v) {
          setPicksData({
            picks: (v.picks||[]).map(mapPick),
            sector_picks: Object.fromEntries(
              Object.entries(v.sector_picks||{}).map(([s,arr])=>[s,(arr||[]).map(mapPick)])
            ),
            updated_at: v.updated_at||null,  scan_note:v.scan_note||null,
            scan_status: v.scan_status||"idle",
            tickers_scanned: v.tickers_scanned||0,
            tickers_ok: v.tickers_ok||0,
            progress_current: v.progress_current||0,
            progress_total: v.progress_total||0,
          });
          // If scan was already running when the page loaded, start polling automatically
          if(v.scan_status === "running") {
            const autoPoll = setInterval(()=>{
              getPicksStatus().then(s=>{
                setPicksData(prev=>({...prev, scan_status:s.scan_status||prev.scan_status,
                  progress_current:s.progress_current||prev.progress_current,
                  progress_total:s.progress_total||prev.progress_total}));
                if(s.scan_status==="complete"||s.scan_status==="error"){
                  clearInterval(autoPoll);
                  if(s.scan_status==="complete"){
                    getPicks().then(v2=>{if(v2)setPicksData({
                      picks:(v2.picks||[]).map(mapPick),
                      sector_picks:Object.fromEntries(Object.entries(v2.sector_picks||{}).map(([k,a])=>[k,(a||[]).map(mapPick)])),
                      updated_at:v2.updated_at||null,  scan_note:v2.scan_note||null, scan_status:"complete",
                      tickers_scanned:v2.tickers_scanned||0, tickers_ok:v2.tickers_ok||0,
                      progress_current:v2.tickers_scanned||0, progress_total:v2.tickers_scanned||0,
                    });}).catch(()=>{});
                  }
                }
              }).catch(()=>{});
            },15000);
          }
        }
      }).catch(()=>{}).finally(()=>setPicksLoading(false));
    }, 500);
    setTimeout(() => {
      getStrategy().then(v => {
        if(v) setStrategyData({
          myStocks: v.my_stocks || [],
          watchlist: v.watchlist || [],
          smartPicks: v.smart_picks || [],
          dipBuys: v.dip_buys || [],
          unwindThemes: v.unwind_themes || [],
          sectorShocks: v.sector_shocks || [],
        });
      }).catch(()=>{});
    }, 1000);
    setTimeout(() => {
      getElite().then(v => { if(v) setEliteData({sectors: v.sectors || [], total: v.total || 0}); }).catch(()=>{});
    }, 1400);

    return () => clearInterval(ping);
  }, [user?.uid]);

  // ── Derived data ──
  const earningsByTicker = Object.fromEntries(earnings.map(e=>[e.ticker, e.date]));
  const positions = portfolio.positions || [];
  const urgent = positions.filter(p=>p.group==="urgent").map(p=>mapPosition(p, earningsByTicker));
  const watch  = positions.filter(p=>p.group==="watch").map(p=>mapPosition(p, earningsByTicker));
  const good   = positions.filter(p=>p.group==="good").map(p=>mapPosition(p, earningsByTicker));
  const allPositions = [...urgent, ...watch, ...good];

  const wlReady = watchlistRaw.filter(w=>w.wl_group==="ready").map(mapWatchlistItem);
  const wlWatch = watchlistRaw.filter(w=>w.wl_group==="watching").map(mapWatchlistItem);
  const wlAvoid = watchlistRaw.filter(w=>w.wl_group==="avoid").map(mapWatchlistItem);

  const unreadCount = (alerts||[]).filter(a=>!a.is_read).length;

  // ── Badges ──
  const stratTotal = (strategyData.myStocks||[]).length+(strategyData.watchlist||[]).length+(strategyData.smartPicks||[]).length+(strategyData.dipBuys||[]).length;
  const urgentCount = urgent.length;

  const screens = [
    <HomeScreen positions={allPositions} summary={portfolio.summary} earnings={earnings} market={market} onEarnings={()=>setShowEarnings(true)}/>,
    <StocksScreen urgent={urgent} watch={watch} good={good} wlReady={wlReady} wlWatch={wlWatch} wlAvoid={wlAvoid} onDetail={setSel} onAdd={refreshData} onSetAlert={handleSetAlert}/>,
    <SmartPicksScreen picksData={picksData} disq={disq} accuracy={accuracy} loading={picksLoading} onSetAlert={handleSetAlert} onRefreshPicks={()=>{
      setPicksLoading(true);
      getPicks().then(v=>{
        if(v) setPicksData({
          picks:(v.picks||[]).map(mapPick),
          sector_picks:Object.fromEntries(Object.entries(v.sector_picks||{}).map(([s,arr])=>[s,(arr||[]).map(mapPick)])),
          updated_at:v.updated_at||null,  scan_note:v.scan_note||null,
          scan_status:v.scan_status||"idle",
          tickers_scanned:v.tickers_scanned||0,
          tickers_ok:v.tickers_ok||0,
          progress_current:v.progress_current||0,
          progress_total:v.progress_total||0,
        });
      }).catch(()=>{}).finally(()=>setPicksLoading(false));
    }} onTriggerScan={()=>{
      refreshPicksScan().catch(()=>{});
      // Show spinner immediately — don't wait for first poll
      setPicksData(prev=>({...prev, scan_status:"running"}));
      // Poll every 15s: update live progress and auto-load when complete
      const poll = setInterval(()=>{
        getPicksStatus().then(s=>{
          // Update progress on every tick (not just on completion)
          setPicksData(prev=>({...prev,
            scan_status: s.scan_status||prev.scan_status,
            progress_current: s.progress_current||prev.progress_current,
            progress_total: s.progress_total||prev.progress_total,
          }));
          if(s.scan_status==="complete"||s.scan_status==="error"){
            clearInterval(poll);
            if(s.scan_status==="complete"){
              // Auto-load fresh picks — user never needs to manually refresh
              getPicks().then(v=>{
                if(v) setPicksData({
                  picks:(v.picks||[]).map(mapPick),
                  sector_picks:Object.fromEntries(Object.entries(v.sector_picks||{}).map(([s2,arr])=>[s2,(arr||[]).map(mapPick)])),
                  updated_at:v.updated_at||null,  scan_note:v.scan_note||null,
                  scan_status:"complete",
                  tickers_scanned:v.tickers_scanned||0,
                  tickers_ok:v.tickers_ok||0,
                  progress_current:v.tickers_scanned||0,
                  progress_total:v.tickers_scanned||0,
                });
              }).catch(()=>{});
            }
          }
        }).catch(()=>{});
      },15000);
    }}/>,
    <StrategyScreen strategyData={strategyData} onDetail={setSel}/>,
    <EliteScreen eliteData={eliteData} strategyData={strategyData} onDetail={setSel}/>,
  ];
  const tabDefs = [
    {icon:"🏠",label:"Home",badge:urgentCount},
    {icon:"📊",label:"Stocks",badge:0},
    {icon:"🎯",label:"Picks",badge:0},
    {icon:"🧭",label:"Strategy",badge:stratTotal},
    {icon:"⭐",label:"Elite",badge:0},
  ];
  // Auth guards
  if (user === undefined) return (
    <div style={{minHeight:"100vh",background:"linear-gradient(180deg,#eaf2ff,#f8faff)",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <style>{CSS}</style>
      <div style={{textAlign:"center"}}>
        <div style={{fontSize:32,marginBottom:12}}>⚡</div>
        <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:16,color:"#0f172a"}}>StockPulse</div>
        <div style={{fontFamily:"var(--mono)",fontSize:10,color:"#94a3b8",marginTop:6}}>Loading…</div>
      </div>
    </div>
  );
  if (!user) return <AuthScreen />;

  return (
    <div className="app">
      <style>{CSS}</style>
      <div className="hdr">
        <div className="hdr-row">
          <div className="brand">
            <div className="brand-icon">⚡</div>
            <div>
              <div className="brand-name">StockPulse</div>
              <div className="brand-sub">AI Intelligence</div>
              <div style={{display:"flex",gap:4,marginTop:2}}>
                {["🇺🇸","🇪🇺","🇮🇳"].map(f=><span key={f} style={{fontSize:10,lineHeight:1}}>{f}</span>)}
              </div>
            </div>
          </div>
          <div className="hdr-right">
            <div className="bell" onClick={()=>setShowBellPanel(true)} style={{cursor:"pointer"}}>🔔{unreadCount>0&&<div className="bell-b">{unreadCount}</div>}</div>
            <button onClick={()=>setShowSignOutConfirm(true)} style={{width:36,height:36,borderRadius:10,background:"rgba(255,255,255,.18)",border:"1px solid rgba(255,255,255,.28)",display:"flex",alignItems:"center",justifyContent:"center",cursor:"pointer",fontSize:15,color:"#fff",flexShrink:0}} title="Account">👤</button>
          </div>
        </div>
      </div>
      <div className="tabs-wrap">
        <div className="tabs">
          {tabDefs.map((t,i)=>(
            <button key={i} className={`tab${tab===i?" active":""}`} onClick={()=>setTab(i)}>
              <div className="tab-ink"/>
              <span className="tab-icon">{t.icon}</span>
              <span className="tab-label">{t.label}{t.badge>0&&<span className="tab-badge">{t.badge}</span>}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="screen" key={tab}>
        {screens[tab]}
        <div style={{textAlign:"center",padding:"8px 20px 16px",fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",lineHeight:1.6,letterSpacing:.2}}>
          StockPulse shows signals and historical patterns — not financial advice.<br/>Always do your own research before making any investment decision.
        </div>
      </div>
      {sel&&(
        <StockDetail
          ticker={sel.ticker}
          name={sel.name}
          flag={sel.flag||"🇺🇸"}
          price={typeof sel.price==="number"?sel.price:0}
          trust={sel.trust||50}
          rec={sel.rec||"HOLD"}
          onClose={()=>setSel(null)}
        />
      )}
      {showEarnings&&<EarningsIntel earnings={earnings} onClose={()=>setShowEarnings(false)}/>}
      {alertSubject&&(
        <PriceAlertModal
          ticker={alertSubject.ticker}
          currentPrice={alertSubject.price}
          entryLow={alertSubject.entryLow}
          entryHigh={alertSubject.entryHigh}
          onClose={()=>setAlertSubject(null)}
          onSaved={loadPriceAlerts}
        />
      )}
      {showAdmin&&<AdminPanel onClose={()=>setShowAdmin(false)}/>}
      {showSignOutConfirm&&(
        <div className="alert-panel-overlay" onClick={()=>setShowSignOutConfirm(false)}>
          <div className="alert-panel-box" onClick={e=>e.stopPropagation()} style={{maxHeight:"unset",paddingBottom:24}}>
            <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 18px"}}/>
            <div style={{fontSize:16,fontFamily:"var(--syne)",fontWeight:700,color:"var(--t1)",marginBottom:6}}>Sign out?</div>
            <div style={{fontSize:13,color:"var(--t2)",marginBottom:isOwner?16:24,lineHeight:1.5}}>You'll need to sign in again to access your portfolio and watchlist.</div>
            {isOwner&&(
              <button onClick={()=>{setShowSignOutConfirm(false);setShowAdmin(true);}} style={{width:"100%",padding:"11px 0",marginBottom:16,borderRadius:10,border:"1.5px solid var(--t4)",background:"var(--white)",fontFamily:"var(--dm)",fontSize:13,fontWeight:600,color:"var(--indigo)",cursor:"pointer"}}>👥  Who's using StockPulse</button>
            )}
            <div style={{display:"flex",gap:10}}>
              <button onClick={()=>setShowSignOutConfirm(false)} style={{flex:1,padding:"11px 0",borderRadius:10,border:"1.5px solid var(--t4)",background:"#fff",fontFamily:"var(--dm)",fontSize:14,fontWeight:600,color:"var(--t2)",cursor:"pointer"}}>Cancel</button>
              <button onClick={()=>{setShowSignOutConfirm(false);signOut(auth);}} style={{flex:1,padding:"11px 0",borderRadius:10,border:"none",background:"var(--rose)",fontFamily:"var(--dm)",fontSize:14,fontWeight:700,color:"#fff",cursor:"pointer"}}>Sign Out</button>
            </div>
          </div>
        </div>
      )}
      {showBellPanel&&(
        <div className="alert-panel-overlay" onClick={()=>setShowBellPanel(false)}>
          <div className="alert-panel-box" onClick={e=>e.stopPropagation()}>
            <div style={{width:36,height:4,background:"var(--t4)",borderRadius:2,margin:"0 auto 14px"}}/>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:14}}>
              <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:15}}>Notifications</div>
              <div style={{display:"flex",gap:8,alignItems:"center"}}>
                <span style={{fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)"}}>{priceAlerts.filter(a=>a.is_active).length} price alerts active</span>
                <button onClick={()=>setShowBellPanel(false)} style={{background:"var(--card2)",border:"none",borderRadius:7,padding:"4px 8px",fontFamily:"var(--mono)",fontSize:9,color:"var(--t3)",cursor:"pointer"}}>Close</button>
              </div>
            </div>
            {alerts.length===0&&priceAlerts.length===0&&(
              <div style={{textAlign:"center",padding:"20px 0",fontFamily:"var(--mono)",fontSize:11,color:"var(--t3)"}}>No notifications</div>
            )}
            {priceAlerts.filter(a=>a.is_active).length>0&&(
              <>
                <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1,marginBottom:8}}>Active Price Alerts</div>
                {priceAlerts.filter(a=>a.is_active).map((a,i)=>(
                  <div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"9px 12px",background:"var(--white)",borderRadius:9,marginBottom:6,border:"1px solid var(--t4)"}}>
                    <span style={{fontSize:14}}>🔔</span>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:12}}>{a.ticker}</div>
                      <div style={{fontSize:10,color:"var(--t2)",marginTop:1}}>{a.alert_name||a.alert_type.replace(/_/g," ")}</div>
                    </div>
                    <button onClick={()=>deletePriceAlert(a.id).then(loadPriceAlerts).catch(()=>{})}
                      style={{fontSize:10,color:"var(--rose)",background:"var(--rose2)",border:"1px solid #fca5a5",borderRadius:6,padding:"3px 8px",cursor:"pointer",fontFamily:"var(--mono)"}}>✕</button>
                  </div>
                ))}
              </>
            )}
            {alerts.length>0&&(
              <>
                <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:12,marginBottom:8}}>
                  <div style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--t3)",textTransform:"uppercase",letterSpacing:1}}>Notifications</div>
                  <button onClick={()=>deleteAllAlerts().then(()=>getAlerts().then(v=>setAlerts(v||[]))).catch(()=>{})}
                    style={{fontFamily:"var(--mono)",fontSize:8,color:"var(--rose)",background:"var(--rose2)",border:"1px solid #fca5a5",borderRadius:6,padding:"3px 8px",cursor:"pointer"}}>Clear all</button>
                </div>
                {alerts.map((a,i)=>(
                  <div key={i} style={{padding:"9px 12px",background:"var(--white)",borderRadius:9,marginBottom:6,border:`1px solid ${a.is_read?"var(--t4)":"#c7d2fe"}`}}>
                    <div style={{display:"flex",alignItems:"center",gap:7}}>
                      <span style={{fontSize:13}}>{a.alert_type==="urgent"?"🚨":a.alert_type==="price_alert"?"🔔":"💡"}</span>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{fontFamily:"var(--syne)",fontWeight:700,fontSize:11}}>{a.ticker||"System"}</div>
                        <div style={{fontSize:10,color:"var(--t2)",marginTop:1,lineHeight:1.4}}>{a.message}</div>
                      </div>
                      <button onClick={()=>deleteAlert(a.id).then(()=>getAlerts().then(v=>setAlerts(v||[]))).catch(()=>{})}
                        style={{fontSize:10,color:"var(--rose)",background:"var(--rose2)",border:"1px solid #fca5a5",borderRadius:6,padding:"3px 8px",cursor:"pointer",fontFamily:"var(--mono)",flexShrink:0}}>✕</button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
