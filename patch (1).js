const fs = require('fs'), vm = require('vm');
const path = require('path');
const SRC = process.argv[2] || 'server.js', OUT = process.argv[3] || 'server.patched.js';   // usage: node patch.js <original server.js> <output>
let raw = fs.readFileSync(SRC, 'utf8');
const rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
if (raw.includes('nbActivity: {}')) throw new Error('This server file is already patched. Nothing to do.');

function swap(text, a, b, label, count = 1) {
  const n = text.split(a).length - 1;
  if (n !== count) throw new Error('anchor "' + label + '" found ' + n + ' times, expected ' + count);
  return text.split(a).join(b);
}

// ---------------- 1. the two big embedded pages: edit the real strings, then write them back out ----------------
const lines = raw.split('\n');
const i11 = lines.findIndex(l => l.startsWith('let INDEX = ')), iIntro = lines.findIndex(l => l.startsWith('const INTRO = '));
if (i11 < 0 || iIntro < 0) throw new Error('could not find INDEX / INTRO lines');
const ev = line => { const c = {}; vm.createContext(c); vm.runInContext(line.replace(/^(let|const) /, 'var '), c); return c.INDEX !== undefined ? c.INDEX : c.INTRO; };
const ser = (kw, name, s) => kw + ' ' + name + ' = ' + JSON.stringify(s) + ';';
let INDEX = ev(lines[i11]), INTRO = ev(lines[iIntro]);
// round-trip check: writing the string back out must give the identical string
if (ev(ser('let', 'INDEX', INDEX)) !== INDEX || ev(ser('const', 'INTRO', INTRO)) !== INTRO) throw new Error('round trip failed');

// --- intro: both ENTER NEBULA and SKIP end up in enter(); remember that we just came from the intro ---
INTRO = swap(INTRO, "function enter() {\n    try { document.cookie", "function enter() {\n    try { sessionStorage.setItem('nbOnb', '1'); } catch (e) {}\n    try { document.cookie", 'intro enter()');

// --- app page ---
INDEX = swap(INDEX, '@media (max-width:640px){#social,#cloud{padding-left:84px}}\n</style>', '@media (max-width:640px){#social,#cloud{padding-left:84px}}\n' + rd('cl_css.css') + '</style>', 'css end');
INDEX = swap(INDEX, "for (const id of ['nbBlockU', 'nbGiftU', 'nbRoleU'])", "for (const id of ['nbBlockU', 'nbGiftU', 'nbRoleU', 'nbAdjU', 'nbActU'])", 'pick ids');
INDEX = swap(INDEX, "  const redo = () => nbOpenAdmin(true);\n", "  const redo = () => nbOpenAdmin(true);\n  if (await nbXAdmin(act, b, val)) return;\n", 'admin click delegate');
INDEX = swap(INDEX, "  const m = nb.me; if (!m || m.role === 'user') return;\n  const rb = await nbApi('/admin/blocked', {});", "  const m = nb.me; if (!m || m.role === 'user') return;\n  nbXLists();\n  const rb = await nbApi('/admin/blocked', {});", 'nbLists hook');
// guests who skipped can pick a name later from the Account box
INDEX = swap(INDEX, 'Create an account to keep your credits on any device and so admins can find you by name.</div>', 'Create an account to keep your credits on any device and so admins can find you by name.</div>${m.onboard === \'skipped\' ? \'<div class="nb-small"><button class="gl-link" data-nb="uname">Choose a username</button> (no password needed)</div>\' : \'\'}', 'account box');
// settings: tell people about logging
INDEX = swap(INDEX, '<div class="line"><span>Nebula is made for ages 11 and up.</span></div>', '<div class="line"><span>Nebula is made for ages 11 and up.</span></div>\n    <div class="line"><span>Nebula keeps a record of activity inside Nebula (apps you open, searches, pages you open here) so admins can keep it safe. It never records passwords or private messages.</span></div>', 'settings about');
// admin panel sections
const ULTRA_SECS = `<div class="nb-sec"><div class="nb-h">Adjust credits</div>
      <div class="nb-small">A positive number adds credits (800). A negative number removes them (-9000). Balances never go below zero, and every change is saved in the log.</div>
      <div class="nb-row"><input class="field" id="nbAdjU" placeholder="Username" autocapitalize="off" spellcheck="false" aria-label="Username to adjust"><input class="field" id="nbAdjN" type="text" inputmode="text" autocomplete="off" placeholder="800 or -9000" style="max-width:130px" aria-label="Credits to add or remove"></div>
      <div class="nb-row"><input class="field" id="nbAdjR" placeholder="Reason (saved in the log)" maxlength="200" aria-label="Reason"><button class="pill sm" data-nb="adjust">Apply</button></div>
      <div class="nb-msg" id="nbAdjMsg"></div><div id="nbAdjConfirm"></div>
      <div class="nb-h" style="margin-top:12px">Recent adjustments</div><div class="nb-list" id="nbCredLog"></div></div>
      <div class="nb-sec"><div class="nb-h">User activity</div>
      <div class="nb-small">What a person did inside Nebula: apps opened, searches and addresses typed, pages opened, games started. Pick someone under People, or type a username.</div>
      <div class="nb-row"><input class="field" id="nbActU" placeholder="Username" autocapitalize="off" spellcheck="false" aria-label="Username to view"></div>
      <div class="nb-row"><input class="field" id="nbActQ" placeholder="Search their history (e.g. youtube.com)" spellcheck="false" aria-label="Search history"></div>
      <div class="nb-row"><select class="field" id="nbActT" aria-label="Type"><option value="">All activity</option><option value="app">Apps opened</option><option value="search">Searches</option><option value="visit">Pages opened</option><option value="game">Games</option><option value="buy">Purchases</option></select><select class="field" id="nbActA" aria-label="App"><option value="">All apps</option></select></div>
      <div class="nb-row"><input class="field" id="nbActF" type="date" aria-label="From date"><input class="field" id="nbActTo" type="date" aria-label="To date"></div>
      <div class="nb-row"><button class="pill sm" data-nb="actview">View activity</button></div>
      <div class="nb-msg" id="nbActMsg"></div><div class="nb-list" id="nbActList"></div></div>
      `;
INDEX = swap(INDEX, '<div class="nb-sec"><div class="nb-h">People</div>', ULTRA_SECS + '<div class="nb-sec"><div class="nb-h">People</div>', 'ultra sections');
const REVIEW_SEC = '<div class="nb-sec"><div class="nb-h">Needs review</div><div class="nb-small">People who skipped choosing a username. Nothing happens automatically. You decide whether to block anyone.</div><div class="nb-list" id="nbReview"></div></div>';
INDEX = swap(INDEX, '`<div class="nb-sec"><div class="nb-h">Mirror links</div>', '`' + REVIEW_SEC + '<div class="nb-sec"><div class="nb-h">Mirror links</div>', 'review section');
// client logic block, placed before the game-time section
INDEX = swap(INDEX, '/* ---------- game time: start, count, and stop ---------- */', rd('cl_block.js') + '/* ---------- game time: start, count, and stop ---------- */', 'client block');

lines[i11] = ser('let', 'INDEX', INDEX); lines[iIntro] = ser('const', 'INTRO', INTRO);
raw = lines.join('\n');

// ---------------- 2. server code ----------------
raw = swap(raw, 'novaCfg: {}, savedAt: 0 }', 'novaCfg: {}, nbActivity: {}, nbCreditLog: {}, savedAt: 0 }', 'scStore literals', 2);
raw = swap(raw, "['novacfg', 'novaCfg']];", "['novacfg', 'novaCfg'], ['nbact', 'nbActivity'], ['nbcredlog', 'nbCreditLog']];", 'DB_MAPS');
raw = swap(raw, "unlimited: role === 'ultra',\n", "unlimited: role === 'ultra',\n    needsUsername: !!(a.guest && !a.onboard), onboard: a.onboard ? a.onboard.state : null, noticeNeeded: !a.noticeAck,\n", 'nbView');
raw = swap(raw, 'function nbHandle(req, res, url, sid) {', rd('srv_helpers.js') + 'function nbHandle(req, res, url, sid) {', 'helpers');
// a guest who already picked a name can later register that same name
raw = swap(raw, "/^user-[0-9a-f]{6}$/.test(name) || nbStore.accounts[name]) return json(409", "/^user-[0-9a-f]{6}$/.test(name) || (nbStore.accounts[name] && nbStore.accounts[name] !== a)) return json(409", 'register check 1');
raw = swap(raw, "if (!a.guest || nbStore.accounts[name]) return json(409", "if (!a.guest || (nbStore.accounts[name] && nbStore.accounts[name] !== a)) return json(409", 'register check 2');
raw = swap(raw, "b.length > (route === '/settings' ? 32768 : 8192)", "b.length > (route === '/settings' || route === '/activity' ? 32768 : 8192)", 'body limit');
raw = swap(raw, "    if (route === '/beat') {", rd('srv_user_routes.js') + "    if (route === '/beat') {", 'user routes');
raw = swap(raw, "      if (route === '/admin/role') {", rd('srv_admin_routes.js') + "      if (route === '/admin/role') {", 'admin routes');
// existing Gift tool: now also written to the credit log
raw = swap(raw, "t.balance = Math.min(1e12, t.balance + n); nbSave(); return json(200, { ok: true, user: { username: t.username, balance: Math.floor(t.balance) } });",
  "const gBefore = Math.floor(t.balance); t.balance = Math.min(1e12, t.balance + n); nbCreditLogAdd(a, t, Math.floor(t.balance) - gBefore, 'Gift', gBefore, Math.floor(t.balance), 'gift'); nbSave(); scSave(); return json(200, { ok: true, user: { username: t.username, balance: Math.floor(t.balance) } });", 'gift log');
// games started and purchases are recorded by the server itself (it already knows about them)
raw = swap(raw, "if (route === '/play/start') { const r = nbPlayStart(a, o.game); return", "if (route === '/play/start') { const r = nbPlayStart(a, o.game); if (r.ok) nbActAdd(a, [{ ty: 'game', app: o.game }], true); return", 'play start');
raw = swap(raw, "if (route === '/buy') { const r = nbBuy(a, String(o.item || '')); return", "if (route === '/buy') { const r = nbBuy(a, String(o.item || '')); if (r.ok && !r.note) nbActAdd(a, [{ ty: 'buy', app: String(o.item || '') }], true); return", 'buy');

fs.writeFileSync(OUT, raw);
console.log('patched ->', OUT, raw.length - fs.readFileSync(SRC, 'utf8').length, 'bytes added');
