// 纯计算：菜单解析、比价、订货、报告。浏览器和 node 都能用。
const Logic = (() => {
  const ALIAS = [
    [/bunga\s*kubis|白菜花|椰菜花|花菜/i, '白菜花'], [/broc+oli|西兰花/i, '西兰花'], [/batang\s*sup|西芹/i, '西芹'],
    [/(halia|hlaia)\s*tua|老姜/i, '老姜'], [/limau\s*nipis|酸柑|青柠/i, '酸柑'], [/api\s*hijau|青米椒/i, '青米椒'], [/api\s*merah|红米椒/i, '红米椒'],
    [/ketumb[ae]r|芫茜|芫荽|香菜/i, '芫茜'], [/lemon|柠檬/i, '柠檬'], [/sawi\s*panjang|菜心/i, '菜心'],
    [/sawi\s*jepun|小白菜/i, '小白菜'], [/yau\s*mak\s*tam|油麦胆/i, '油麦胆'], [/salad\s*bulat|玻璃生菜/i, '玻璃生菜'],
    [/terung\s*panjang|长茄子/i, '长茄子'], [/orange|橙/i, '橙']
  ];
  const ORIGIN = [[/thai|泰国|🇹🇭/i, '泰国'], [/s\.?\s*africa|南非/i, '南非'], [/vtn|vietnam|越南/i, '越南'], [/china|中国/i, '中国']];
  const U = { kg: ['kg', 1], g: ['kg', .001], gm: ['kg', .001], l: ['L', 1], ltr: ['L', 1], ml: ['L', .001] };
  const unit = u => U[u.toLowerCase()] || ['pcs', 1];
  const UN = '(kg|gm|g|ml|ltr|l|pcs|pc|nos|no|biji|btl|bottles?|cans?|tins?|pkts?|支|罐|瓶|包|粒|个)(?=box|ctn|[^a-z]|$)';
  const r4 = n => Math.round(n * 1e4) / 1e4, r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;

  function parseLine(line) {
    const s = line.replace(/\[[^\]]*\]\s*[^:]*:/, '').trim();
    const m = s.match(/rm\s*([\d,]+(?:\.\d+)?)/i);
    if (!m) return null;
    const price = +m[1].replace(/,/g, '');
    if (!(price > 0)) return null;
    const before = s.slice(0, m.index); let after = s.slice(m.index + m[0].length);
    let min = 0;
    const mm = after.match(/\(\s*(\d+(?:\.\d+)?)\s*kg\s*[⬆↑]\uFE0F?\s*\)?/i);   // (3kg⬆) = 3kg 起
    if (mm) { min = +mm[1]; after = after.replace(mm[0], ''); }
    const up = /[⬆↑]/.test(after), down = /[⬇↓]/.test(after);
    let qty = 0, base = '', loose = false;
    const per = after.match(new RegExp('^\\s*/\\s*(\\d*\\.?\\d*)\\s*' + UN, 'i'));
    if (per) { const [b, f] = unit(per[2]); base = b; qty = (+per[1] || 1) * f; loose = true; }
    else {
      const x = before.match(/(\d+)\s*[x×*]\s*\d+(?:\.\d+)?\s*(ml|l|gm|g|kg)/i);
      if (x) { qty = +x[1]; base = 'pcs'; }
      else {
        const all = [...before.matchAll(new RegExp('(\\d+(?:\\.\\d+)?)\\s*' + UN, 'gi'))].map(a => { const [b, f] = unit(a[2]); return { b, q: +a[1] * f }; });
        const p = all.find(a => a.b === 'pcs') || all[0];
        if (p) { qty = p.q; base = p.b; }
      }
      loose = qty === 1 && !/box|ctn|箱|盒/i.test(before);
    }
    const al = ALIAS.find(a => a[0].test(before));
    const zh = (before.replace(/泰国|南非|越南|中国|[箱盒支罐瓶包粒个]/g, '').match(/[\u4e00-\u9fff]+/g) || []).join('');
    const key = al ? al[1] : zh || before.replace(/\([^)]*\)|\d+\S*|box|ctn/gi, '').replace(/[^a-z\s]/gi, ' ').replace(/\s+/g, ' ').trim() || before.trim();
    const o = ORIGIN.find(a => a[0].test(before));
    return { item: key, origin: o ? o[1] : '', raw: s, qty: r4(qty), base, loose, min, price, up, down };
  }
  const parseList = t => t.split(/\r?\n/).map(parseLine).filter(Boolean);
  const unitPrice = r => r.base && r.qty > 0 ? r.price / r.qty : null;
  const sig = r => [r.item, r.origin, r.qty, r.base].join('|');

  // 每个供应商最新一张价单
  function latest(lists) {
    const by = {};
    for (const l of lists) if (!by[l.supplier] || l.date > by[l.supplier].date) by[l.supplier] = l;
    return Object.values(by);
  }
  // 按品项归组，单位相同才比较，最便宜排第一
  function compare(lists) {
    const g = {};
    for (const l of latest(lists)) {
      const prev = lists.filter(p => p.supplier === l.supplier && p.date < l.date).sort((a, b) => a.date < b.date ? 1 : -1)[0];
      for (const r of l.rows) {
        const old = prev && prev.rows.find(p => sig(p) === sig(r));
        const k = r.item + '|' + (r.base || '?');
        (g[k] ??= { item: r.item, base: r.base, opts: [] }).opts.push({ ...r, supplier: l.supplier, date: l.date, up$: unitPrice(r), diff: old ? r2(r.price - old.price) : null });
      }
    }
    return Object.values(g).map(x => {
      x.opts.sort((a, b) => (a.up$ ?? 1e9) - (b.up$ ?? 1e9));
      const v = x.opts.filter(o => o.up$ != null);
      x.best = v[0] || null; x.worst = v[v.length - 1] || null;
      x.save = v.length > 1 && x.worst.up$ > 0 ? 1 - x.best.up$ / x.worst.up$ : 0;
      x.suppliers = new Set(x.opts.map(o => o.supplier)).size;
      return x;
    }).sort((a, b) => a.item.localeCompare(b.item, 'zh'));
  }
  // 要 need（kg / pcs），每个选项实付多少；箱装要整箱，散装有起订量
  function buy(opts, need) {
    if (!(need > 0)) return [];
    return opts.filter(o => o.base && o.qty > 0).map(o => {
      const get = o.loose ? Math.max(need, o.min || 0) : Math.ceil(need / o.qty - 1e-9) * o.qty;
      return { o, get: r4(get), packs: o.loose ? null : Math.round(get / o.qty), cost: r2(get / o.qty * o.price), left: r4(get - need) };
    }).sort((a, b) => a.cost - b.cost || b.get - a.get);
  }

  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const toD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  function range(kind, day, shift = 0) {
    const d = toD(day);
    if (kind === 'week') { d.setDate(d.getDate() - (d.getDay() + 6) % 7 + 7 * shift); const e = new Date(d); e.setDate(e.getDate() + 6); return [iso(d), iso(e)]; }
    return [iso(new Date(d.getFullYear(), d.getMonth() + shift, 1)), iso(new Date(d.getFullYear(), d.getMonth() + shift + 1, 0))];
  }
  const COGS = ['食材', '饮料'], SKIP = '内部转账';
  const PAY = ['cash', 'card', 'ewallet', 'delivery'];
  function report(days, exps, [a, b]) {
    const D = days.filter(d => d.date >= a && d.date <= b).sort((x, y) => x.date < y.date ? -1 : 1);
    const E = exps.filter(e => e.date >= a && e.date <= b && e.cat !== SKIP);
    const add = (o, k, v) => { o[k] = r2((o[k] || 0) + v); };
    const pay = {}, cat = {}, sup = {}, day = {}; let pax = 0, sst = 0;
    for (const d of D) { for (const p of PAY) { add(pay, p, +d[p] || 0); add(day, d.date, +d[p] || 0); } add(day, d.date, -(+d.sst || 0)); sst += +d.sst || 0; pax += +d.pax || 0; }
    for (const e of E) { add(cat, e.cat, +e.amount); if (e.supplier) add(sup, e.supplier, +e.amount); }
    const got = r2(Object.values(pay).reduce((x, y) => x + y, 0)), sales = r2(got - sst);   // SST 是代收的税，不算收入
    const cogs = r2(COGS.reduce((x, c) => x + (cat[c] || 0), 0));
    const total = r2(Object.values(cat).reduce((x, y) => x + y, 0));
    const pc = n => sales > 0 ? n / sales : null;
    return { a, b, sales, got, sst: r2(sst), pay, pax, cat, sup, day, cogs, opex: r2(total - cogs), total, gp: r2(sales - cogs), np: r2(sales - total), cogsP: pc(cogs), gpP: pc(sales - cogs), npP: pc(sales - total), days: D.length, span: Math.round((toD(b) - toD(a)) / 864e5) + 1, nExp: E.length };
  }
  function parseDate(s) {
    s = (s || '').trim(); let m;
    if (m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)) return ok(+m[1], +m[2], +m[3]);
    if (m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/)) return ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);   // 日/月/年
    return null;
    function ok(y, mo, d) { const t = new Date(y, mo - 1, d); return t.getMonth() === mo - 1 && t.getDate() === d ? iso(t) : null; }
  }
  const num = s => { const t = String(s ?? '').replace(/rm|,|\s/gi, ''); return t === '' || t === '-' ? 0 : /^\(.+\)$/.test(t) ? -t.slice(1, -1) : +t; };
  function parseTable(text, kind) {
    const good = [], bad = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const c = line.split('\t').map(x => x.trim()), date = parseDate(c[0]);
      const n = kind === 'days' ? c.slice(1, 7).map(num) : [num(c[4])];
      if (!date || n.some(isNaN) || (kind === 'exp' && !(n[0]))) { bad.push(line); continue; }
      good.push(kind === 'days' ? { date, cash: n[0] || 0, card: n[1] || 0, ewallet: n[2] || 0, delivery: n[3] || 0, pax: n[4] || 0, sst: n[5] || 0 }
        : { date, cat: c[1] || '其他', supplier: c[2] || '', desc: c[3] || '', amount: n[0], method: c[5] || '', ref: c[6] || '' });
    }
    return { good, bad };
  }
  const costs = t => csv(t).map(e => ({ date: e.date, cat: e.cat, supplier: e.supplier, desc: e.desc, amount: +e.amount, method: '', ref: '' }));
  const addDays = (s, n) => { const d = toD(s); d.setDate(d.getDate() + n); return iso(d); };
  const net = d => r2(PAY.reduce((s, p) => s + (+d[p] || 0), 0) - (+d.sst || 0));
  const csv = t => { const [h, ...r] = t.trim().split(/\r?\n/).map(l => l.split(',')); return r.map(c => Object.fromEntries(h.map((k, i) => [k, c[i]]))); };
  const posDays = t => csv(t).map(d => ({ date: d.date, cash: +d.cash, card: +d.card, ewallet: +d.qr, delivery: 0, pax: +d.pax, sst: +d.sst, bills: +d.bills, discount: +d.discount, service: +d.service }));
  const posItems = t => csv(t).map(i => ({ ...i, qty: +i.qty, gross: +i.gross }));
  // 手动记的同一天优先
  const merge = (pos, own) => { const s = new Set(own.map(d => d.date)); return [...pos.filter(d => !s.has(d.date)), ...own]; };
  const TIERS = ['小盘 3.80', '中盘 6.80', '大盘 9.80', '黑盘 12.80', '白大盘 18.80'];
  function stats(days, items, month) {
    const D = days.filter(d => d.date.startsWith(month) && net(d) > 0), I = items.filter(i => i.month.startsWith(month));
    const sum = f => r2(D.reduce((s, d) => s + (+f(d) || 0), 0)), sales = sum(net), pax = sum(d => d.pax), bills = sum(d => d.bills);
    const group = (L, f) => { const o = {}; for (const i of L) { const k = f(i), x = o[k] ??= { k, qty: 0, gross: 0 }; x.qty += i.qty; x.gross = r2(x.gross + i.gross); } return Object.values(o).sort((a, b) => b.gross - a.gross); };
    const gross = r2(I.reduce((s, i) => s + i.gross, 0)), t = group(I.filter(i => TIERS.includes(i.name)), i => i.name), plates = t.reduce((s, x) => s + x.qty, 0);
    return { month, open: D.length, sales, pax, bills, sst: sum(d => d.sst), discount: sum(d => d.discount), service: sum(d => d.service), perDay: D.length ? sales / D.length : 0, paxDay: D.length ? pax / D.length : 0, perPax: pax ? sales / pax : 0, perBill: bills ? sales / bills : 0,
      gross, plates, platesPax: pax ? plates / pax : 0, tiers: TIERS.map(n => t.find(x => x.k === n)).filter(Boolean), cats: group(I, i => i.cat), top: c => group(I.filter(i => c.includes(i.cat)), i => i.name + (i.size ? ' ' + i.size : '')),
      wd: [1, 2, 3, 4, 5, 6, 0].map(w => { const x = D.filter(d => toD(d.date).getDay() === w); return { w, n: x.length, avg: x.length ? x.reduce((s, d) => s + net(d), 0) / x.length : 0 }; }) };
  }
  // 收据实付价：S = Pasar Borong Selayang，DK = DK 88
  const SEL = 'Pasar Borong Selayang';
  const buys = t => csv(t).map(b => ({ ...b, pack: +b.pack || 0, qty: +b.qty, amount: +b.amount, u: +b.amount / +b.qty }));
  // 每样最近一次的价钱；同一天有两档，取便宜的
  const last = (B, from) => { const o = {}; for (const b of B) if (b.from === from) { const x = o[b.item]; if (!x || b.date > x.date || b.date === x.date && b.u < x.u) o[b.item] = b; } return o; };
  // 把收据价当成价单，DK 价单里已有的品项以价单为准
  function withBuys(lists, B) {
    if (!B.length) return lists;
    const row = b => ({ item: b.item, origin: '', raw: b.date + (b.stall ? ' ' + b.stall : ''), stall: b.stall, qty: b.pack || 1, base: b.unit, loose: !b.pack, min: 0, price: r2(b.u * (b.pack || 1)), at: b.date });
    const sel = Object.values(last(B, 'S')).map(row), dkR = Object.values(last(B, 'DK')).map(row);
    const cur = latest(lists).find(l => /^dk/i.test(l.supplier)), day = r => r.map(x => x.at).sort().at(-1);
    const dk = cur ? { ...cur, rows: [...cur.rows, ...dkR.filter(r => !cur.rows.some(x => x.item === r.item && x.base === r.base))] } : { supplier: 'DK', date: day(dkR), rows: dkR };
    return [...lists.filter(l => l !== cur), dk, { supplier: SEL, date: day(sel), rows: sel }];
  }
  // DK 对 Selayang：最近价相差 5% 以内算差不多；最近价和平均价结论相反，就要看当天
  function versus(lists, B) {
    const all = withBuys(lists, B), dk = all.find(l => /^dk/i.test(l.supplier) && l === latest(all).find(x => x.supplier === l.supplier)), s = last(B, 'S');
    return Object.values(s).map(b => {
      const o = dk.rows.filter(r => r.item === b.item && r.base === b.unit).sort((x, y) => (y.loose - x.loose) || unitPrice(x) - unitPrice(y)), d = o[0];
      if (!d) return null;
      const h = B.filter(x => x.from === 'S' && x.item === b.item), qty = h.reduce((n, x) => n + x.qty, 0), paid = h.reduce((n, x) => n + x.amount, 0);
      const du = unitPrice(d), avg = paid / qty, gap = 1 - b.u / du, ga = 1 - avg / du;
      const who = Math.abs(gap) <= .05 ? 'same' : gap > 0 ? (b.pack && d.loose ? 'sbox' : 'S') : ga > .05 ? 'day' : d.loose || b.pack ? 'DK' : 'box';
      return { item: b.item, unit: b.unit, pack: b.pack, even: b.pack && d.loose ? b.u * b.pack / du : 0, dk: du, dkAt: d.at || dk.date, box: d.loose ? 0 : d.qty, bulk: o.find(x => !x.loose && d.loose && unitPrice(x) < du), sel: b.u, selAt: b.date, stall: b.stall, avg, gap, who, qty, paid, saved: d.loose || b.pack ? r2(du * qty - paid) : 0 };
    }).filter(Boolean).sort((a, b) => b.gap - a.gap);
  }
  const hash = s => { let a = 5381, b = 52711; for (const c of s) { const x = c.codePointAt(0); a = (a * 33 ^ x) >>> 0; b = (b * 31 ^ x) >>> 0; } return a.toString(36) + b.toString(36); };
  return { parseLine, parseList, unitPrice, latest, compare, buy, range, report, parseDate, parseTable, iso, toD, hash, r2, net, posDays, posItems, buys, withBuys, versus, SEL, costs, addDays, merge, stats, PAY, SKIP, COGS };
})();
if (typeof module !== 'undefined') module.exports = Logic;
