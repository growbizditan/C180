import * as F from './fb.js';
const { auth, db } = F, $ = i => document.getElementById(i), FILES = ['pos-days.csv', 'pos-items.csv', 'exp.csv', 'pl.csv', 'buys.csv', 'compare.json'];
const HEAD = { 'pos-days.csv': 'date,bills', 'pos-items.csv': '', 'exp.csv': 'date,cat', 'pl.csv': 'key,amount', 'buys.csv': 'date,from', 'compare.json': '{' };
let reg = false, opened = false, busy = false, stop = null;
// 012-345 6789、+60 12…、6012… 都算同一个号码
export const phoneOf = s => { let d = String(s).replace(/\D/g, ''); if (/^0[1-9]/.test(d)) d = '6' + d; else if (/^1\d{8,9}$/.test(d)) d = '60' + d; return /^\d{10,15}$/.test(d) ? d : ''; };
const show = (box, m) => { document.body.classList.toggle('locked', box !== 'app'); $('gate').hidden = box === 'app'; for (const b of ['form', 'wait']) $('g-' + b).hidden = b !== box; if (m !== undefined) $('g-msg').textContent = m; };
const ERR = { 'auth/email-already-in-use': '这个电话号码已经注册过，请登录 This number is already registered, please log in', 'auth/invalid-credential': '电话号码或密码不对 Wrong phone number or password', 'auth/user-disabled': '这个账号已停用 This account is disabled', 'auth/too-many-requests': '试太多次了，请过几分钟再试 Too many tries, please wait a few minutes', 'auth/network-request-failed': '连不上网络，请再试 No connection, please try again', 'auth/weak-password': '密码太简单 Password is too weak' };
const say = e => $('g-msg').textContent = ERR[e?.code] || '没有成功，请再试 Something went wrong, please try again';

function mode(r) {
  reg = r; $('g-nameRow').hidden = $('g-pw2Row').hidden = !r; $('g-name').required = $('g-pw2').required = r;
  $('g-pw').autocomplete = r ? 'new-password' : 'current-password';
  $('g-go').textContent = r ? '注册 Register' : '登录 Log in'; $('g-swap').textContent = r ? '已经注册过？登录 Log in' : '第一次来？注册 Register'; $('g-msg').textContent = '';
}
$('g-swap').onclick = () => mode(!reg);
$('g-form').onsubmit = async e => {
  e.preventDefault(); const p = phoneOf($('g-phone').value), pw = $('g-pw').value, name = $('g-name').value.trim();
  if (!p) return $('g-msg').textContent = '电话号码不对，例如 012-345 6789 Check the phone number';
  if (reg && !name) return $('g-msg').textContent = '请填名字 Enter your name';
  if (reg && pw.length < 8) return $('g-msg').textContent = '密码最少 8 个字 Password needs at least 8 characters';
  if (reg && pw !== $('g-pw2').value) return $('g-msg').textContent = '两次密码不一样 The passwords do not match';
  $('g-go').disabled = busy = true; $('g-msg').textContent = '请等一下 Please wait…';
  try {
    const u = (await (reg ? F.createUserWithEmailAndPassword : F.signInWithEmailAndPassword)(auth, p + '@c180.invalid', pw)).user;
    await profile(u, p, name); $('g-pw').value = $('g-pw2').value = ''; $('g-msg').textContent = ''; busy = false; enter(u);
  } catch (x) { say(x); } finally { busy = false; $('g-go').disabled = false; }
};
async function profile(u, p, name) {
  const r = F.doc(db, 'users', u.uid); if ((await F.getDoc(r)).exists()) return;
  await F.setDoc(r, { name: (name || p).slice(0, 40), phone: p, status: 'pending', role: 'member', at: F.serverTimestamp() });
}
const out = async () => { stop?.(); await F.signOut(auth); location.reload(); };
$('g-out').onclick = $('m-out').onclick = out;

function enter(u) {
  stop?.();
  stop = F.onSnapshot(F.doc(db, 'users', u.uid), s => {
    const m = s.data(); if (!m) return profile(u, u.email.split('@')[0]).catch(say);
    if (m.status === 'ok') { if (!opened) open(m).catch(x => { opened = false; show('wait'); $('g-wait-t').textContent = '资料读不到，请刷新再试 Could not load the data, please refresh'; console.error(x.code || x.message); }); return; }
    if (opened) return location.reload();
    show('wait'); $('g-wait-t').textContent = m.status === 'off' ? '这个账号已停用，请联络管理员 This account is disabled, please contact the admin' : `${m.name}，你的申请已送出。管理员批准后，这一页会自动打开。 Your request is sent. This page opens once the admin approves it.`;
  }, say);
}
async function open(m) {
  opened = true;
  const got = await Promise.all(FILES.map(f => F.getDoc(F.doc(db, 'files', f)))), text = Object.fromEntries(got.map((s, i) => [FILES[i], s.data()?.text])), real = window.fetch.bind(window);
  window.fetch = (q, o) => FILES.includes(q) ? Promise.resolve(new Response(text[q] ?? '', { status: text[q] == null ? 404 : 200 })) : real(q, o);
  const D = p => F.doc(db, ...p.split('/'));
  window.claude = { use: async () => ({ doc: p => ({ set: v => F.setDoc(D(p), v), update: v => F.updateDoc(D(p), v), delete: () => F.deleteDoc(D(p)) }), collection: c => ({ add: v => F.addDoc(F.collection(db, c), v), onSnapshot: (f, e) => F.onSnapshot(F.collection(db, c), { includeMetadataChanges: true }, f, e) }) }) };
  $('m-who').textContent = m.name; $('m-adm').hidden = m.role !== 'admin'; $('m-bar').hidden = false; show('app');
  const s = document.createElement('script'); s.textContent = $('app').textContent; document.body.append(s);
  if (m.role === 'admin') admin();
}

function admin() {
  F.onSnapshot(F.collection(db, 'users'), s => {
    const o = { pending: 0, ok: 1, off: 2 }, L = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => o[a.status] - o[b.status] || a.name.localeCompare(b.name)), n = L.filter(x => x.status === 'pending').length;
    $('m-adm').textContent = '成员 Members' + (n ? ` (${n})` : '');
    $('m-list').replaceChildren(...L.map(x => {
      const li = document.createElement('li'), t = document.createElement('div'), b = document.createElement('b'), i = document.createElement('span');
      b.textContent = x.name; i.textContent = `+${x.phone} · ${x.role === 'admin' ? '管理员 Admin' : { pending: '等批准 Waiting', ok: '可以看 Approved', off: '已停用 Disabled' }[x.status]}`; i.className = 'tag'; t.append(b, document.createElement('br'), i); li.append(t);
      const act = (z, st, c) => { const k = document.createElement('button'); k.textContent = z; k.className = c; k.onclick = async () => { k.disabled = true; try { await F.updateDoc(F.doc(db, 'users', x.id), { status: st }); } catch { k.disabled = false; $('m-msg').textContent = '没有成功，请再试 Not saved, please try again'; } }; li.append(k); };
      if (x.role !== 'admin') { if (x.status !== 'ok') act(x.status === 'off' ? '恢复 Restore' : '批准 Approve', 'ok', ''); if (x.status !== 'off') act(x.status === 'ok' ? '停用 Disable' : '拒绝 Reject', 'off', 'q'); }
      return li;
    }));
  }, () => $('m-msg').textContent = '名单读不到 Could not load the list');
  $('m-adm').onclick = () => $('m-dlg').showModal(); $('m-x').onclick = () => $('m-dlg').close();
  $('m-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; const msg = t => $('m-msg').textContent = t;
    try {
      const t = await f.text(); if (!FILES.includes(f.name) || !t.startsWith(HEAD[f.name]) || t.trim().split('\n').length < 2) return msg(`${f.name}：不是这一页用的资料文件 Not a data file for this page`);
      if (t.length > 900000) return msg('文件太大 File is too big');
      await F.setDoc(F.doc(db, 'files', f.name), { text: t, at: F.serverTimestamp() }); msg(`${f.name} 已更新，刷新就会看到 Updated, refresh to see it`);
    } catch { msg('没有上传成功 Upload failed'); } finally { e.target.value = ''; }
  };
}
mode(false);
F.onAuthStateChanged(auth, u => { if (busy || opened) return; u ? enter(u) : show('form'); });
