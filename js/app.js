/**
 * app.js - 이번 대회 전용 관리/조회 UI
 */
(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const EV = Ranking.EVENTS;

  const state = {
    data: null, tab: 'home',
    playersRegion: '', playersGender: '', playersQ: '', editPlayer: null, editRegion: null,
    assignSub: 'A', indSub: 'M', teamSub: { scotch: 'rank', baker: 'rank' }, scoreGroup: '',
    dirtyPlayers: new Map(), dirtyTeams: new Map(), dirtyTimer: null, openRegion: '', uploads: [], scoreImport: null,
    previewPublic: false, q: '', searchId: '', pubAssignSub: '', pubAssignQ: '', rankTab: 'individual', rankGender: 'M', rankGroup: '', rankQ: '', pubAssignId: '', recGender: 'all', recGroup: '', recRegion: '', recQ: '', finance: null, finSub: 'payments'
  };

  // ===== 유틸 =====
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const medal = r => r <= 3 ? `<span class="rk rk-${r}">${r}</span>` : r;
  const genderBadge = g => `<span class="badge gender-${g === 'F' ? 'F' : 'M'}">${g === 'F' ? '여' : '남'}</span>`;
  const isAdmin = () => Store.isAdmin();
  const S = () => Ranking.mergeSettings(state.data.settings);
  const regionById = id => (state.data.regions || []).find(r => r.id === id);
  const regionName = id => { const r = regionById(id); return r ? r.name : '(미정)'; };
  const hostRegionName = () => { const s = S(); return s.hostRegion || (s.hostRegionId ? regionName(s.hostRegionId) : '(미정)'); };
  const playerById = id => (state.data.players || []).find(p => p.id === id);
  const teamById = id => (state.data.teams || []).find(t => t.id === id);
  const groupName = id => { const g = S().groups.find(x => x.id === id); return g ? g.name : (id || '미편성'); };
  const regionOptions = (sel, blank) => (blank ? `<option value="">${esc(blank)}</option>` : '') + (state.data.regions || []).map(r => `<option value="${esc(r.id)}" ${r.id === sel ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
  const groupOptions = (sel, blank) => (blank ? `<option value="">${esc(blank)}</option>` : '') + S().groups.map(g => `<option value="${esc(g.id)}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
  const stat = (v, l, d, hi) => `<div class="stat"><div class="l">${esc(l)}</div><div class="v ${hi ? 'hi' : ''}">${v}</div>${d ? `<div class="d">${esc(d)}</div>` : ''}</div>`;
  const ICON = {
    search: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    lanes: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><line x1="6" y1="4" x2="6" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/><line x1="18" y1="4" x2="18" y2="20"/></svg>',
    rank: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><rect x="4" y="12" width="4" height="8"/><rect x="10" y="7" width="4" height="13"/><rect x="16" y="3" width="4" height="17"/></svg>',
    user: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>',
    arrow: '<svg class="arr" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>',
    check: '<svg class="ok" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12l5 5 11-11"/></svg>'
  };
  const searchBox = (attr, value, placeholder, light) => `<label class="search-box ${light ? 'light' : ''}">${ICON.search.replace('width="21" height="21"', 'width="17" height="17"')}<input type="text" data-input="${attr}" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off" aria-label="${esc(placeholder)}"></label>`;
  const view = () => (isAdmin() && !state.previewPublic) ? 'admin' : 'public';
  const tableLanes = t => t ? `${2 * num(t) - 1}·${2 * num(t)}레인` : '';
  /** 설정의 레인 수로 정한 최대 테이블 번호 (레인 ÷ 2). 0 이면 제한 없음 */
  const maxTable = () => Math.floor(num(S().lanes) / 2);
  /** 자동 배정에 쓸 테이블 범위. 테이블당 인원(per)대로 나눠 볼링장 테이블 수를 넘으면, 쓸 수 있는 테이블 전부에 균등하게(일부 테이블은 per+1) 나눈다.
   *  반환 { tables, cap, note } 또는 시작 테이블부터 이미 범위 밖이면 null */
  function planTables(from, count, per, unit) {
    const max = maxTable(); const needed = Math.ceil(count / Math.max(1, per));
    if (max && from > max) { toast(`시작 테이블 ${from}번이 볼링장 테이블 수(${max}개, ${num(S().lanes)}레인)를 넘습니다. 설정의 레인 수를 확인하세요.`, true); return null; }
    const avail = max ? max - from + 1 : needed;
    const n = Math.min(needed, avail);
    const cap = Math.ceil(count / n);
    const note = cap > per ? ` 테이블이 ${needed - n}개 부족해 ${from}~${from + n - 1}번 테이블에 ${count % n ? `${cap}${unit}과 ${cap - 1}${unit}으로` : `${cap}${unit}씩`} 나눴습니다.` : '';
    return { tables: Lanes.laneRange(from, n), cap, note };
  }
  /** 테이블(lane)·테이블 내 순번(pos) → 실제 레인과 레인 내 순번. 테이블 인원의 앞 절반(올림)은 왼쪽 레인(2t-1), 나머지는 오른쪽 레인(2t).
   *  예: 1번 테이블 5명 → 1-1, 1-2, 1-3, 2-1, 2-2 */
  function laneOf(r, kind) {
    const t = num(r.lane); if (!t) return null;
    const d = state.data;
    const n = kind === 'team' ? d.teams.filter(x => x.event === r.event && num(x.lane) === t).length : d.players.filter(x => (x.group || '') === (r.group || '') && num(x.lane) === t).length;
    const p = num(r.pos); if (!p) return { table: t, lane: '', pos: '', text: `${2 * t - 1}·${2 * t}레인` };   // 순번이 없으면 테이블의 두 레인
    const half = Math.ceil(n / 2); const left = p <= half; const lane = left ? 2 * t - 1 : 2 * t; const pos = left ? p : p - half;
    return { table: t, lane, pos, text: `${lane}-${pos}` };
  }
  const tablePos = (r, kind) => { const l = laneOf(r, kind); return l ? l.text : '-'; };
  /** 관리자 배정 화면의 테이블 상자: 왼쪽 레인·오른쪽 레인을 두 열로 나란히 */
  function laneBox(table, list, labelFn, kind) {
    if (table === '미배정') return `<div class="lane-box"><div class="ln">미배정</div><ul class="lane-list">${list.map(r => `<li>${labelFn(r)}</li>`).join('')}</ul></div>`;
    const t = num(table); const cols = [[], []];
    list.forEach(r => { const l = laneOf(r, kind); cols[l && l.lane === 2 * t ? 1 : 0].push({ r, l }); });
    const col = (items, laneNo) => `<div class="lane-col"><div class="lane-col-h">${laneNo}레인</div><ul class="lane-list">${items.map(({ r, l }) => `<li><b>${l ? l.text : '-'}</b> ${labelFn(r)}</li>`).join('') || '<li class="muted">-</li>'}</ul></div>`;
    return `<div class="lane-box wide"><div class="ln">${t}번 테이블</div><div class="lane-cols">${col(cols[0], 2 * t - 1)}${col(cols[1], 2 * t)}</div></div>`;
  }
  const dirtyCount = () => state.dirtyPlayers.size + state.dirtyTeams.size;
  /** 총점에 1회 적용되는 값 표시: 조 보너스 + 개인 가감 */
  const onceText = p => { if (!p) return '-'; const b = Ranking.groupBonus(p.group, S()), a = num(p.adjust); const parts = []; if (b) parts.push('조 +' + b); if (a) parts.push((a > 0 ? '+' : '') + a); return parts.join(' ') || '-'; };
  const PUBLIC_TABS = ['home', 'search', 'assign', 'rank'];
  const ADMIN_TABS = ['home', 'players', 'assign', 'individual', 'scotch', 'baker', 'standings', 'pools', 'finance', 'settings'];
  const ADMIN_TITLES = { home: '대시보드', players: '선수 관리', assign: '조 편성 · 레인 배정', individual: '개인전 점수 · 집계', scotch: '스카치 더블', baker: '베이커', standings: '지역 종합', pools: '챔프전 · 사이드 (내기)', finance: '정산 · 입금 확인', settings: '설정' };
  const STATUS_LABEL = { ready: '준비중', live: '진행중', final: '확정' };
  const dayLabel = () => { const s = S(); const today = new Date().toISOString().slice(0, 10); const i = (s.dates || []).indexOf(today); return i >= 0 ? ' · ' + (i + 1) + '일차' : ''; };
  const fmtDate = d => { if (!d) return ''; const dt = new Date(d + 'T00:00:00'); if (isNaN(dt)) return d; return `${dt.getMonth() + 1}.${dt.getDate()}(${'일월화수목금토'[dt.getDay()]})`; };
  const evChips = ev => ['individual', 'scotch', 'baker', 'side', 'champ'].filter(k => ev && ev[k]).map(k => `<span class="ev ${k}">${{ individual: '개인', scotch: '스카치', baker: '베이커', side: '사이드', champ: '챔프' }[k]}</span>`).join('');
  const gamesOf = (r, n) => r.games.slice(0, n).map(g => `<td>${g == null ? '-' : g}</td>`).join('');
  const gameHeads = n => Array.from({ length: n }, (_, i) => `<th>G${i + 1}</th>`).join('');
  const results = () => Ranking.resultsOf(state.data);

  let toastTimer;
  function toast(msg, isErr) { const el = $('#toast'); el.textContent = msg; el.className = 'toast show' + (isErr ? ' error' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.className = 'toast', 2500); }
  function loading(on) { $('#loading').style.display = on ? 'flex' : 'none'; }
  async function run(fn, okMsg) {
    loading(true);
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) { console.error(e); toast(e.message || String(e), true); if (!Store.isAdmin()) { applyRole(); render(); } return undefined; }
    finally { loading(false); }
  }
  function download(filename, text, type) {
    const blob = new Blob([text], { type: type || 'text/plain;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function csv(rows) { return '﻿' + rows.map(r => r.map(v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\n'); }
  /** 결과 카드(또는 정산표)를 PNG 이미지로 저장. 표가 가로로 길어도 전체가 들어가도록 복제본을 넓게 펼쳐서 캡처한다 */
  async function captureImage(sel, name) {
    const src = $(sel); if (!src) return toast('저장할 내용이 없습니다.', true);
    if (typeof html2canvas !== 'function') return toast('이미지 모듈을 불러오지 못했습니다. 새로고침 후 다시 시도하세요.', true);
    const target = src.closest('.card, .statement') || src;
    const table = target.querySelector('table');
    const width = Math.max(target.clientWidth, (table ? table.scrollWidth : 0) + 48, 480);
    const clone = target.cloneNode(true);
    clone.querySelectorAll('.no-print, .h-actions, button, input, select, details').forEach(e => e.remove());
    clone.querySelectorAll('.table-scroll').forEach(e => { e.style.overflow = 'visible'; e.style.maxHeight = 'none'; });
    clone.style.margin = '0'; clone.style.maxWidth = 'none'; clone.style.width = '100%';
    const cap = document.createElement('p'); cap.style.cssText = 'margin:10px 0 0;text-align:right;font-size:12px;color:#777;';
    cap.textContent = `${S().name || '전국대회'} · ${new Date().toLocaleString('ko-KR')}`; clone.appendChild(cap);
    const wrap = document.createElement('div');
    wrap.style.cssText = `position:absolute;left:-100000px;top:0;width:${width}px;padding:16px;background:#fff;box-sizing:content-box;`;
    wrap.appendChild(clone); document.body.appendChild(wrap);
    toast('이미지 생성 중…');
    try {
      const canvas = await html2canvas(wrap, { scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true });
      const a = document.createElement('a'); a.download = `${name}.png`; a.href = canvas.toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove();
      toast('이미지를 저장했습니다.');
    } catch (e) { toast('이미지 생성 실패: ' + e.message, true); }
    finally { wrap.remove(); }
  }
  function tableCsv(sel, name) { const t = $(sel); if (!t) return; download(name + '.csv', csv([...t.querySelectorAll('tr')].map(tr => [...tr.children].filter(td => !td.querySelector('input,select,button')).map(td => td.textContent.trim()))), 'text/csv;charset=utf-8'); }

  // ===== 초기화 / 권한 =====
  async function init() {
    bindAdmin(); bindGlobal();
    const cached = Store.cachedAll();
    if (cached) {
      state.data = cached; applyRole(); render();
      try { state.data = await Store.loadAll(); await loadFinance(); if (!dirtyCount()) { applyRole(); render(); } }
      catch (e) { toast('최신 데이터를 가져오지 못해 이전에 받은 데이터를 표시합니다: ' + e.message, true); }
      return;
    }
    await reload(true); applyRole(); render();
  }
  /** 정산 데이터(관리자 전용) 로드. 실패하면 기본값으로 시작해 화면이 비지 않게 한다 */
  async function loadFinance() {
    if (!isAdmin()) { state.finance = null; return; }
    try { state.finance = await Store.loadFinance(); }
    catch (e) { toast('정산 데이터 로드 실패: ' + e.message, true); state.finance = Store.mergeFinance(null); }
  }
  async function reload(silent) {
    const fn = async () => { state.data = await Store.loadAll(); await loadFinance(); };
    if (silent) { try { await fn(); } catch (e) { state.data = { settings: {}, regions: [], players: [], teams: [], results: null }; toast('데이터 로드 실패: ' + e.message, true); } }
    else await run(fn);
  }
  function applyRole() {
    const s = S(); const admin = view() === 'admin';
    document.body.classList.toggle('is-admin', admin);
    document.body.classList.toggle('is-public', !admin);
    $('#side-title').textContent = s.name || '볼링 전국대회';
    if (s.name && s.name !== '전국대회') document.title = s.name;
    const st = $('#status-badge'); st.textContent = STATUS_LABEL[s.status] || s.status; st.className = 'badge ' + (s.status === 'final' ? 'final' : s.status === 'live' ? 'live' : 'upcoming');
    const mb = $('#mode-badge'); mb.textContent = Store.mode() === 'remote' ? '서버 연결' : '데모'; mb.className = 'mode-badge ' + Store.mode();
    const tabs = admin ? ADMIN_TABS : PUBLIC_TABS;
    if (!tabs.includes(state.tab)) state.tab = 'home';
    if (!isAdmin()) { state.indSub = state.indSub === 'score' ? 'M' : state.indSub; Object.keys(state.teamSub).forEach(k => { if (state.teamSub[k] === 'score') state.teamSub[k] = 'rank'; }); }
  }
  function openAdminModal() { $('#admin-error').textContent = ''; $('#admin-pin').value = ''; $('#admin-hint').textContent = Store.mode() === 'local' ? '데모 관리자 PIN: 0000' : ''; $('#admin-modal').style.display = 'flex'; $('#admin-pin').focus(); }
  function bindAdmin() {
    $('#admin-cancel').addEventListener('click', () => $('#admin-modal').style.display = 'none');
    $('#admin-modal').addEventListener('click', e => { if (e.target.id === 'admin-modal') $('#admin-modal').style.display = 'none'; });
    $('#admin-form').addEventListener('submit', async e => {
      e.preventDefault(); $('#admin-error').textContent = ''; loading(true);
      try { await Store.login($('#admin-pin').value); $('#admin-modal').style.display = 'none'; state.previewPublic = false; state.tab = 'home'; await reload(true); applyRole(); render(); toast('관리자로 로그인했습니다.'); }
      catch (err) { $('#admin-error').textContent = err.message; }
      finally { loading(false); }
    });
    $('#btn-logout').addEventListener('click', async () => { if (!(await guardDirty())) return; Store.logout(); state.editPlayer = null; state.editRegion = null; state.previewPublic = false; state.tab = 'home'; await reload(true); applyRole(); render(); toast('로그아웃했습니다.'); });
    $('#btn-preview-public').addEventListener('click', async () => { if (!(await guardDirty())) return; state.previewPublic = true; state.tab = 'home'; applyRole(); render(); });
    $('#btn-server').addEventListener('click', () => { const url = prompt('Apps Script 웹앱 URL을 입력하세요.\n비워두면 로컬 데모 모드로 동작합니다.', Store.getApiUrl()); if (url === null) return; Store.setApiUrl(url); location.reload(); });
  }
  function bindGlobal() {
    const nav = async e => { const b = e.target.closest('[data-tab]'); if (b) { if (!(await guardDirty())) return; state.tab = b.dataset.tab; render(); window.scrollTo(0, 0); } };
    $('#admin-nav').addEventListener('click', nav);
    $('#bottom-nav').addEventListener('click', nav);
    window.addEventListener('beforeunload', e => { if (dirtyCount()) { e.preventDefault(); e.returnValue = ''; } });
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('compositionstart', () => { state.composing = true; });
    document.addEventListener('compositionend', e => {
      state.composing = false;
      const attr = e.target && e.target.dataset && e.target.dataset.input;
      if (attr) { state.pendingRender = null; onInput({ target: e.target }); return; }
      // 검색창이 아닌 입력칸(예: 배정 저장 이름)에서 한글 조합이 끝났을 때는 화면을 다시 그리지 않는다.
      // (예전에는 검색창에서 남은 pendingRender 때문에 탭 전체가 다시 그려져 입력 중인 글자가 사라졌다)
      state.pendingRender = null;
    });
  }

  // ===== 렌더 =====
  function tabHtml(tab) {
    if (view() !== 'admin') {
      switch (tab) {
        case 'home': return renderPublicHome();
        case 'search': return renderSearch();
        case 'assign': return renderPublicAssign();
        case 'rank': return renderRank();
      }
      return '';
    }
    switch (tab) {
      case 'home': return renderAdminHome();
      case 'players': return renderPlayers();
      case 'assign': return renderAssign();
      case 'individual': return renderIndividual();
      case 'finance': case 'pools': if (!state.finance && isAdmin()) { loadFinance().then(render); return '<div class="card"><p class="empty">정산 데이터를 불러오는 중…</p></div>'; }
        return tab === 'finance' ? Finance.render(state) : Finance.renderPoolsTab(state);
      case 'scotch': case 'baker': return renderTeamEvent(tab);
      case 'standings': return renderStandings();
      case 'settings': return renderSettings();
    }
    return '';
  }
  function render() {
    const admin = view() === 'admin';
    $$('#admin-nav .side-item').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
    $$('#bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
    $$('.tab-content').forEach(sec => sec.classList.toggle('active', sec.id === 'tab-' + state.tab));
    if (admin) { $('#topbar-title').textContent = ADMIN_TITLES[state.tab] || ''; $('#topbar-sub').textContent = S().name || ''; }
    $('#tab-' + state.tab).innerHTML = tabHtml(state.tab);
  }
  /**
   * 검색어 입력 중 다시 그리기: 입력칸 DOM 노드는 그대로 두고 나머지만 교체한다.
   * (입력칸을 새로 만들면 한글 조합이 끊겨 "호ㅏㅇ" 처럼 입력된다)
   */
  function renderKeepingInput(attr) {
    const sec = $('#tab-' + state.tab); if (!sec) return;
    const ae = document.activeElement;
    if (ae && sec.contains(ae) && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.dataset.input !== attr) return;   // 다른 칸을 입력 중이면 그리지 않음
    const live = sec.querySelector(`[data-input="${attr}"]`);
    const tmp = document.createElement('div'); tmp.innerHTML = tabHtml(state.tab);
    const fresh = tmp.querySelector(`[data-input="${attr}"]`);
    const wasActive = live && document.activeElement === live;
    const selStart = live ? live.selectionStart : null, selEnd = live ? live.selectionEnd : null;
    if (live && fresh) fresh.replaceWith(live);
    sec.replaceChildren(...tmp.childNodes);
    if (wasActive) { live.focus({ preventScroll: true }); try { if (selStart != null) live.setSelectionRange(selStart, selEnd); } catch (e) { /* type=number 등 */ } }
  }
  const subtabs = (items, cur, action, attr) => `<div class="subtabs">${items.map(([k, l]) => `<button class="subtab ${cur === k ? 'active' : ''}" data-action="${action}" data-${attr}="${esc(k)}">${l}</button>`).join('')}</div>`;
  const statusBadge = () => { const st = S().status; return `<span class="badge ${st === 'final' ? 'final' : st === 'live' ? 'live' : 'upcoming'}">${{ ready: '준비중', live: '진행중', final: '확정' }[st] || st}</span>`; };

  // ===== 회원용 화면 =====
  const heroBadge = () => { const st = S().status; return `<span class="pill-status ${st}">${STATUS_LABEL[st] || st}${st === 'live' ? dayLabel() : ''}</span>`; };
  const adminEntry = () => isAdmin() ? `<button class="hero-admin" data-action="back-admin">관리자 화면</button>` : `<button class="hero-admin" data-action="open-admin">관리자</button>`;
  const groupOf = id => S().groups.find(g => g.id === id);
  const groupTime = g => g ? [g.day ? g.day + '일차' : '', g.time || ''].filter(Boolean).join(' ') : '';
  const groupDate = g => { const s = S(); if (!g || !g.day || !s.dates || !s.dates[g.day - 1]) return groupTime(g); return `${fmtDate(s.dates[g.day - 1])} ${g.time || ''}`.trim(); };

  function renderPublicHome() {
    const s = S(); const d = state.data; const pr = Ranking.progress(d);
    const dates = (s.dates || []).filter(Boolean);
    const pct = pr.individual.total ? Math.round(pr.individual.done / pr.individual.total * 100) : 0;
    const rules = (s.rulesNote || '').split('\n').filter(Boolean);
    const shown = state.rulesOpen ? rules : rules.slice(0, 3);
    return `<div class="hero hero-home">
      <div class="hero-top"><div class="brand-row"><div class="brand-mark sm">볼</div><span class="hero-sub">${esc(hostRegionName())} 주최</span></div><div class="row" style="gap:6px">${heroBadge()}<a class="hero-admin" href="qr.html" title="QR 안내문">QR</a>${adminEntry()}</div></div>
      <h1 class="hero-title">${esc(s.name)}</h1>
      <p class="hero-meta">${dates.map(fmtDate).join('–')}${s.venue ? ' · ' + esc(s.venue) : ''}</p>
      <div class="hero-panel"><div class="lbl"><span>개인전 진행률</span><b>${pr.individual.done} / ${pr.individual.total}명</b></div><div class="bar"><span style="width:${pct}%"></span></div></div>
    </div>
    <div class="page">
      <button class="quick" data-action="tab" data-tab="search"><div class="ic">${ICON.search}</div><div><div class="t">선수 검색 · 참가 확인</div><div class="d">이름으로 등록 종목 · 조 · 핸디 확인하기</div></div>${ICON.arrow}</button>
      <button class="quick" data-action="tab" data-tab="assign"><div class="ic">${ICON.lanes}</div><div><div class="t">레인 배정 확인</div><div class="d">내 레인 · 순번 · 시작 시간</div></div>${ICON.arrow}</button>
      <button class="quick" data-action="tab" data-tab="rank"><div class="ic">${ICON.rank}</div><div><div class="t">실시간 순위</div><div class="d">개인전 · 스카치 · 베이커 · 지역종합</div></div>${ICON.arrow}</button>
      <div class="card" style="margin:0"><h2 style="margin-bottom:8px">대회 안내</h2>
        ${s.schedule ? `<div class="schedule">${esc(s.schedule)}</div>` : ''}
        ${rules.length ? `<div class="schedule" style="margin-top:8px;border-top:1px solid var(--line-soft);padding-top:8px">${shown.map(esc).join('\n')}</div>${rules.length > 3 ? `<button class="rules-toggle" data-action="toggle-rules">${state.rulesOpen ? '접기' : `규정 전체 보기 (${rules.length - 3}줄 더)`}</button>` : ''}` : ''}
        ${!s.schedule && !rules.length ? '<p class="empty">안내 문구가 없습니다.</p>' : ''}</div>
      <a class="quick" href="qr.html"><div class="ic">QR</div><div><div class="t">QR 안내문</div><div class="d">이 화면으로 연결되는 QR · 인쇄 · PDF 내려받기</div></div>${ICON.arrow}</a>
    </div>`;
  }

  function findPlayers(q) { q = (q || '').trim(); if (!q) return []; const n = q.replace(/\s+/g, ''); return state.data.players.filter(p => p.name.replace(/\s+/g, '').includes(n)); }
  function resolvePlayer(q, chosenId) {
    const list = findPlayers(q);
    if (chosenId) { const c = list.find(p => p.id === chosenId); if (c) return { list, one: c }; }
    if (list.length === 1) return { list, one: list[0] };
    const exact = list.filter(p => p.name === q.trim()); if (exact.length === 1) return { list, one: exact[0] };
    return { list, one: null };
  }

  function renderSearch() {
    const s = S(); const d = state.data;
    let html = `<div class="hero"><div class="hero-eyebrow">${esc(s.name)}</div><h1 class="hero-title sm">선수 검색</h1>${searchBox('pub-q', state.q, '이름으로 검색')}</div><div class="page">`;
    if (!state.q.trim()) return html + `<div class="section-label">안내</div><div class="card" style="margin:0"><p class="small" style="color:var(--text-2);line-height:1.7">이름을 입력하면 참가 종목, 조, 레인, 핸디, 현재 순위를 확인할 수 있습니다.</p></div></div>`;
    const { list, one } = resolvePlayer(state.q, state.searchId);
    if (!one) {
      html += `<div class="section-label">검색 결과 ${list.length}명</div>`;
      html += list.length ? `<div class="card-list grid-tbl">${list.slice(0, 30).map(p => `<button class="gr" style="grid-template-columns:1fr auto;width:100%;background:none;border:none;border-bottom:1px solid var(--line-soft);text-align:left;font:inherit;cursor:pointer" data-action="pick-player" data-id="${esc(p.id)}"><span class="b">${esc(p.name)} <span class="dim" style="font-weight:400">· ${esc(regionName(p.regionId))} · ${p.gender === 'F' ? '여' : '남'}</span></span>${ICON.arrow}</button>`).join('')}</div>` : `<div class="card" style="margin:0"><p class="empty">"${esc(state.q)}" 이름의 선수가 없습니다.</p></div>`;
      return html + '</div>';
    }
    const p = one; const res = results(); const g = groupOf(p.group);
    const row = res.playerRows.find(r => r.playerId === p.id);
    const genderRows = p.gender === 'F' ? res.female : res.male; const gr = genderRows.find(r => r.playerId === p.id);
    const teamOf = ev => d.teams.find(t => t.event === ev && (t.members || []).includes(p.id));
    const teamRow = (ev, t) => t ? res[ev].find(r => r.teamId === t.id) : null;
    const evRow = (ev, on, title, sub) => `<div class="ev-row ${on ? '' : 'off'}"><div class="ic">${{ individual: '개인', scotch: '스카', baker: '베이', team5: '5인' }[ev]}</div><div><div class="t">${title}</div><div class="d">${sub}</div></div>${on ? ICON.check : ''}</div>`;
    const sc = teamOf('scotch'), bk = teamOf('baker'), t5 = teamOf('team5');
    const partner = t => (t.members || []).filter(id => id !== p.id).map(id => (playerById(id) || {}).name).filter(Boolean).join(', ');
    const ind = !p.events || p.events.individual !== false;
    html += `<div class="section-label">검색 결과</div>
      <div class="card id-card" style="margin:0"><div class="row between"><div class="name">${esc(p.name)}</div>${p.isRep ? '<span class="badge rep-badge" style="font-size:11.5px;padding:5px 10px">지역 대표</span>' : ''}</div>
        <div class="meta"><span>${esc(regionName(p.regionId))}${(regionById(p.regionId) || {}).guest ? ' <span class="badge guest-badge">게스트 · 순위 집계 제외</span>' : ''}</span><span>·</span><span>${p.gender === 'F' ? '여자' : '남자'}</span>${p.birthYear ? `<span>·</span><span>${p.birthYear}년생</span>` : ''}</div></div>
      <div class="card stack" style="margin:0"><h2 style="margin:0">참가 종목</h2>
        ${evRow('individual', ind, ind ? `개인전${g ? ' · ' + esc(g.name) : ''}` : '개인전', ind ? `${esc(groupDate(g)) || '조 미편성'}${row && row.lane ? ` · 레인 ${tablePos(row)}` : ''}${g && g.bonus ? ` · 조 보너스 +${g.bonus} (총점 1회)` : ''}` : '미신청')}
        ${evRow('scotch', !!sc, sc ? `스카치 더블 · ${esc(sc.name || partner(sc))}${sc.name ? ` (${esc(partner(sc))})` : ''}` : '스카치 더블', sc ? `${sc.lane ? `레인 ${tablePos(sc, 'team')}` : '레인 미배정'} · 팀 핸디 ${num(sc.handicap)}${num(sc.adjust) ? ` · 가감 ${num(sc.adjust)}` : ''}` : '미신청')}
        ${t5 ? evRow('team5', true, `5인조 · ${esc(t5.name || '')}${partner(t5) ? ` (${esc(partner(t5))})` : ''}`, `${t5.lane ? `레인 ${tablePos(t5, 'team')}` : '레인 미배정'} · 배정만 (점수 집계 없음)`) : ''}
        ${evRow('baker', !!bk, bk ? `베이커 · ${esc(bk.name || partner(bk))}${bk.name ? ` (${esc(partner(bk))})` : ''}` : '베이커', bk ? `${bk.lane ? `레인 ${tablePos(bk, 'team')}` : '레인 미배정'} · 팀 핸디 ${num(bk.handicap)}${num(bk.adjust) ? ` · 가감 ${num(bk.adjust)}` : ''}` : '미신청')}
      </div>
      <div class="card" style="margin:0"><h2 style="margin-bottom:10px">핸디 정보</h2>
        <div class="section-label" style="margin:0 0 6px">개인전</div><div class="tiles"><div class="tile"><div class="v hi">${num(p.handicap)}</div><div class="l">핸디 (게임당)</div></div><div class="tile"><div class="v">${g && g.bonus ? '+' + g.bonus : '0'}</div><div class="l">조 보너스 (총점 1회)</div></div><div class="tile"><div class="v">${num(p.adjust) || 0}</div><div class="l">총점 가감</div></div></div>
        ${[['scotch', sc], ['baker', bk]].filter(([, t]) => t).map(([ev, t]) => `<div class="section-label" style="margin:10px 0 6px">${EV[ev].name}${t.name ? ' · ' + esc(t.name) : ''}</div><div class="tiles"><div class="tile"><div class="v hi">${num(t.handicap)}</div><div class="l">팀 핸디 (게임당)</div></div><div class="tile"><div class="v">${num(t.adjust) || 0}</div><div class="l">팀 총점 가감</div></div><div class="tile"><div class="v" style="font-size:13px;font-family:var(--font-body);font-weight:700;line-height:1.3">${(t.members || []).map(id => playerById(id)).filter(Boolean).map(m => `${esc(m.name)} ${num(m.handicap)}`).join('<br>')}</div><div class="l">팀원 개인 핸디</div></div></div>`).join('')}
        <div class="muted" style="font-size:11px;margin-top:9px;color:var(--text-3)">게임당 핸디(여성·시니어·프로 등)는 매 게임 적용되고, 조 보너스와 가감은 총점에 한 번만 더해집니다. 팀 핸디는 팀 점수에 게임당 적용됩니다.</div></div>`;
    if (row && row.gamesPlayed > 0) {
      html += `<div class="card" style="margin:0"><h2 style="margin-bottom:10px">개인전 현재 성적</h2><div class="tiles"><div class="tile"><div class="v">${gr ? gr.rank : '-'}<span style="font-size:13px;font-family:var(--font-body);font-weight:700">위</span></div><div class="l">${p.gender === 'F' ? '여자' : '남자'} ${genderRows.length}명 중</div></div><div class="tile"><div class="v">${row.total}</div><div class="l">총점</div></div><div class="tile"><div class="v">${row.scratch}</div><div class="l">총핀</div></div></div><p class="muted" style="margin-top:8px">게임: ${row.games.map(x => x == null ? '-' : x).join(' / ')}</p></div>`;
    }
    [['scotch', sc], ['baker', bk]].forEach(([ev, t]) => { const tr = teamRow(ev, t); if (tr && tr.gamesPlayed > 0) html += `<div class="card" style="margin:0"><h2 style="margin-bottom:10px">${EV[ev].name} 현재 성적</h2><div class="tiles"><div class="tile"><div class="v">${tr.rank}<span style="font-size:13px;font-family:var(--font-body);font-weight:700">위</span></div><div class="l">${res[ev].length}팀 중</div></div><div class="tile"><div class="v">${tr.total}</div><div class="l">총점</div></div></div><p class="muted" style="margin-top:8px">게임: ${tr.games.map(x => x == null ? '-' : x).join(' / ')}</p></div>`; });
    return html + '</div>';
  }

  function renderPublicAssign() {
    const s = S(); const d = state.data;
    const subs = s.groups.map(g => [g.id, `개인전 ${g.name}`]).concat([['scotch', '스카치'], ['baker', '베이커'], ['team5', '5인조']]);
    if (!subs.some(x => x[0] === state.pubAssignSub)) state.pubAssignSub = subs[0][0];
    const q = state.pubAssignQ.trim();
    // 이름 검색 시 해당 선수의 조로 자동 전환
    let hit = null, cands = [];
    if (q) { const { one, list } = resolvePlayer(q, state.pubAssignId); cands = list; if (one) { hit = one; if (!EV[state.pubAssignSub] && one.group && s.groups.some(g => g.id === one.group) && state.pubAssignSub !== one.group) state.pubAssignSub = one.group; } }
    let html = `<div class="hero"><div><div class="hero-eyebrow">${esc(s.name)}</div><h1 class="hero-title sm">레인 배정</h1></div>
      <div class="chips">${subs.map(([k, l]) => `<button class="chip-nav ${state.pubAssignSub === k ? 'active' : ''}" data-action="pub-assign-sub" data-sub="${esc(k)}">${esc(l)}</button>`).join('')}</div>
      ${searchBox('pub-assign-q', state.pubAssignQ, '이름으로 내 레인 찾기')}</div><div class="page">`;
    const sub = state.pubAssignSub;
    if (q && !hit) html += cands.length ? `<div class="section-label">동명이인 · 선택하세요</div><div class="card-list grid-tbl">${cands.slice(0, 20).map(p => `<button class="gr" style="grid-template-columns:1fr auto;width:100%;background:none;border:none;border-bottom:1px solid var(--line-soft);text-align:left;font:inherit;cursor:pointer" data-action="pick-assign" data-id="${esc(p.id)}"><span class="b">${esc(p.name)} <span class="dim" style="font-weight:400">· ${esc(regionName(p.regionId))} · ${esc(groupName(p.group))}</span></span>${ICON.arrow}</button>`).join('')}</div>` : `<div class="card" style="margin:0"><p class="empty">"${esc(q)}" 이름의 선수가 없습니다.</p></div>`;
    if (EV[sub]) {
      const pr = Ranking.playerRows(d.players, d.regions, s);
      const rows = Ranking.teamRows(d.teams, sub, pr, d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || num(a.pos, 99) - num(b.pos, 99) || a.regionName.localeCompare(b.regionName, 'ko'));
      const mine = hit ? rows.find(r => r.memberIds.includes(hit.id)) : null;
      if (hit && !mine) html += `<div class="card" style="margin:0"><p class="empty">${esc(hit.name)} 선수는 ${EV[sub].name}에 등록되어 있지 않습니다.</p></div>`;
      if (mine) html += `<div class="result-card"><div class="cap">검색 결과 · ${esc(hit.name)}</div><div class="big">${mine.lane ? `<span class="n">${tablePos(mine, 'team')}</span><span class="u">${mine.pos ? '레인-순번' : '레인'}</span>` : '<span class="u">레인 미배정</span>'}</div><div class="facts"><div><div class="k">팀</div><div class="v">${esc(mine.name)}</div></div><div><div class="k">지역</div><div class="v">${esc(mine.regionName)}</div></div><div><div class="k">팀 핸디</div><div class="v">${mine.handicap}</div></div></div></div>`;
      html += `<div class="card grid-tbl" style="margin:0"><div class="row between" style="margin-bottom:10px"><b style="font-size:13.5px">${EV[sub].name} 팀 명단</b><span class="muted" style="color:var(--text-3)">${rows.length}팀</span></div>
        <div class="gh" style="grid-template-columns:44px 1fr 44px"><span>레인</span><span>팀 · 지역</span><span class="r">핸디</span></div>
        ${rows.map(r => `<div class="gr ${mine && r.teamId === mine.teamId ? 'hit' : ''}" style="grid-template-columns:44px 1fr 44px"><span class="b">${tablePos(r, 'team')}</span><span>${esc(r.name)}<div class="dim" style="font-size:11px">${esc(r.regionName)} · ${r.memberNames.map(esc).join(', ')}</div></span><span class="r">${r.handicap}</span></div>`).join('') || '<p class="empty">등록된 팀이 없습니다.</p>'}</div>`;
      return html + '</div>';
    }
    const g = groupOf(sub);
    const rows = Ranking.playerRows(d.players.filter(p => p.group === sub), d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || num(a.pos, 99) - num(b.pos, 99) || a.name.localeCompare(b.name, 'ko'));
    const mine = hit ? rows.find(r => r.playerId === hit.id) : null;
    if (hit && !mine) html += `<div class="card" style="margin:0"><p class="empty">${esc(hit.name)} 선수는 ${esc(g.name)}에 편성되어 있지 않습니다${hit.group ? ` (${esc(groupName(hit.group))})` : ' (조 미편성)'}.</p></div>`;
    if (mine) html += `<div class="result-card"><div class="cap">검색 결과 · ${esc(hit.name)}</div><div class="big">${mine.lane ? `<span class="n">${tablePos(mine)}</span><span class="u">${mine.pos ? '레인-순번' : '레인'}</span>` : '<span class="u">레인 미배정</span>'}</div><div class="facts"><div><div class="k">조</div><div class="v">${esc(g.name)}</div></div><div><div class="k">시작 시간</div><div class="v">${esc(groupDate(g) || '-')}</div></div><div><div class="k">핸디</div><div class="v">${mine.handicap}</div></div></div></div>`;
    html += `<div class="card grid-tbl" style="margin:0"><div class="row between" style="margin-bottom:10px"><b style="font-size:13.5px">${esc(g.name)} 전체 명단</b><span class="muted" style="color:var(--text-3)">${esc(groupTime(g))}${groupTime(g) ? ' · ' : ''}${rows.length}명</span></div>
      <div class="gh" style="grid-template-columns:52px 1fr 44px"><span>레인</span><span>이름 · 지역</span><span class="r">핸디</span></div>
      ${rows.map(r => `<div class="gr ${mine && r.playerId === mine.playerId ? 'hit' : ''}" style="grid-template-columns:52px 1fr 44px"><span class="b">${tablePos(r)}</span><span>${esc(r.name)} <span class="dim">· ${esc(r.regionName)}</span></span><span class="r">${r.handicap}</span></div>`).join('') || '<p class="empty">이 조에 편성된 선수가 없습니다.</p>'}</div>`;
    return html + '</div>';
  }

  function renderRank() {
    const s = S(); const d = state.data; const res = results();
    const tabs = [['individual', '개인전'], ['scotch', '스카치'], ['baker', '베이커'], ['standings', '지역종합'], ['records', '전체기록']];
    const t = state.rankTab; const q = state.rankQ.trim();
    const hitIds = q ? new Set(findPlayers(q).map(p => p.id)) : new Set();
    let html = `<div class="hero has-tabs"><div class="hero-eyebrow">${s.status === 'final' ? '최종 확정 결과' : (s.basis === 'scratch' ? '총핀 기준' : '핸디 포함 총점 기준')}</div><h1 class="hero-title sm">${s.status === 'final' ? '최종 순위' : '실시간 순위'}</h1>
      <div class="hero-tabs">${tabs.map(([k, l]) => `<button class="${t === k ? 'active' : ''}" data-action="rank-tab" data-tab2="${k}">${l}</button>`).join('')}</div></div><div class="page">`;
    const podiumList = (rows, nameFn, subFn, scoreFn, ptsFn, isHit) => rows.length ? `<div class="podium">${rows.map(r => `<div class="pod ${isHit && isHit(r) ? 'hit' : ''}"><span class="rk rk-${r.rank <= 3 ? r.rank : ''}" style="${r.rank > 3 ? 'background:var(--text-3)' : ''}">${r.rank}</span><div class="body"><div class="n">${nameFn(r)}</div><div class="c">${subFn(r)}</div></div><div><div class="s">${scoreFn(r)}</div>${ptsFn ? `<div class="p">${ptsFn(r)}</div>` : ''}</div></div>`).join('')}</div>` : '';
    const restList = (rows, nameFn, scoreFn, isHit) => rows.length ? `<div class="card-list grid-tbl rank-list">${rows.map(r => `<div class="gr ${isHit && isHit(r) ? 'hit' : ''}"><span class="no">${r.rank}</span><span>${nameFn(r)}</span><span class="sc">${scoreFn(r)}</span></div>`).join('')}</div>` : '';
    if (t === 'individual') {
      const gpts = state.rankGender === 'F' ? s.points.individualF : s.points.individualM;
      let rows = state.rankGender === 'M' ? res.male : state.rankGender === 'F' ? res.female : Ranking.individualRanking(res.playerRows);
      if (state.rankGroup) rows = Ranking.individualRanking(res.playerRows, r => (state.rankGender === 'all' || r.gender === state.rankGender) && r.group === state.rankGroup);
      rows = rows.filter(r => r.gamesPlayed > 0);
      const isHit = r => hitIds.has(r.playerId);
      html += `<div class="chips">${[['M', '남자'], ['F', '여자'], ['all', '전체']].map(([k, l]) => `<button class="subtab ${state.rankGender === k ? 'active' : ''}" data-action="rank-gender" data-g="${k}" style="margin:0">${l}</button>`).join('')}<select class="subtab" data-change="rank-group" style="margin:0;width:auto;min-width:88px;padding-right:26px"><option value="">전체 조</option>${s.groups.map(g => `<option value="${esc(g.id)}" ${state.rankGroup === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select></div>
        ${searchBox('rank-q', state.rankQ, '이름 검색으로 내 순위 찾기', true)}`;
      if (!rows.length) html += '<div class="card" style="margin:0"><p class="empty">아직 입력된 점수가 없습니다.</p></div>';
      else {
        const showPts = state.rankGender !== 'all' && !state.rankGroup;
        html += podiumList(rows.slice(0, 3), r => `${esc(r.name)}${r.isRep ? ' <span class="badge rep-badge">대표</span>' : ''}`, r => `${esc(r.regionName)} · ${esc(groupName(r.group))}${r.gamesPlayed < s.games.individual ? ` · ${r.gamesPlayed}G` : ''}`, r => r.score, showPts ? (r => `포인트 ${r.pts || '-'}`) : null, isHit);
        html += restList(rows.slice(3), r => `${esc(r.name)} <span class="dim">· ${esc(r.regionName)}</span>${r.gamesPlayed < s.games.individual ? ` <span class="dim">${r.gamesPlayed}G</span>` : ''}`, r => r.score, isHit);
      }
    } else if (t === 'scotch' || t === 'baker') {
      const rows = res[t].filter(r => r.gamesPlayed > 0 && !r.isGuest); const guests = res[t].filter(r => r.gamesPlayed > 0 && r.isGuest); const pts = s.points[t];
      const isHit = r => r.memberIds.some(id => hitIds.has(id));
      html += searchBox('rank-q', state.rankQ, '이름 검색으로 내 팀 찾기', true);
      if (!rows.length) html += `<div class="card" style="margin:0"><p class="empty">아직 입력된 ${EV[t].name} 점수가 없습니다.</p></div>`;
      else {
        html += podiumList(rows.slice(0, 3), r => esc(r.regionName), r => r.memberNames.map(esc).join(' · '), r => r.total, r => `포인트 ${r.pts || '-'}`, isHit);
        html += restList(rows.slice(3), r => `${esc(r.regionName)} <span class="dim">· ${r.memberNames.map(esc).join(', ')}</span>`, r => r.total, isHit);
      }
      if (guests.length) html += `<div class="section-label">게스트 지역 (순위 집계 제외)</div>` + restList(guests.map(r => ({ ...r, rank: '-' })), r => `${esc(r.regionName)} <span class="dim">· ${r.memberNames.map(esc).join(', ')}</span>`, r => r.total, isHit);
    } else if (t === 'records') {
      html += renderRecords(res);
    } else {
      const rows = res.standings; const br = r => `개인 남 ${r.male} · 여 ${r.female} · 3인조 ${r.reps} · 스카치 ${r.scotch} · 베이커 ${r.baker}`;
      html += `<p class="muted" style="color:var(--text-3)">배점: 개인전 남 ${s.points.individualM.join('/')} · 여 ${s.points.individualF.join('/')} · 3인조·스카치·베이커 ${s.points.reps.join('/')}</p>`;
      if (!rows.some(r => r.total > 0)) html += '<div class="card" style="margin:0"><p class="empty">아직 포인트가 없습니다.</p></div>';
      else {
        html += podiumList(rows.slice(0, 3), r => esc(r.regionName), br, r => r.total + '점', null);
        html += restList(rows.slice(3), r => `${esc(r.regionName)}<div class="dim" style="font-size:11px">${br(r)}</div>`, r => r.total + '점');
      }
      const reps = res.reps;
      html += `<div class="card grid-tbl" style="margin:0"><div class="row between" style="margin-bottom:10px"><b style="font-size:13.5px">3인조 (지역 대표 합계)</b><span class="muted" style="color:var(--text-3)">지역당 ${s.repCount}명</span></div>
        <div class="gh" style="grid-template-columns:30px 1fr 56px"><span>순위</span><span>지역 · 대표</span><span class="r">합계</span></div>
        ${reps.map(r => `<div class="gr" style="grid-template-columns:30px 1fr 56px"><span class="b">${r.rank}</span><span>${esc(r.regionName)}${r.short ? ' <span class="badge live">대표 부족</span>' : ''}<div class="dim" style="font-size:11px">${r.reps.map(x => esc(x.name) + '(' + x.score + ')').join(', ') || '-'}</div></span><span class="r b">${r.score}</span></div>`).join('')}</div>`;
    }
    return html + '</div>';
  }

  /** 회원용 전체 기록: 개인전 전원 게임별 점수 + 스카치·베이커 팀 기록 */
  function renderRecords(res) {
    const s = S(); const d = state.data; const n = s.games.individual;
    const q = state.recQ.trim(); const hitIds = q ? new Set(findPlayers(q).map(p => p.id)) : new Set();
    let rows = Ranking.individualRanking(res.playerRows, r => (state.recGender === 'all' || r.gender === state.recGender) && (!state.recGroup || r.group === state.recGroup) && (!state.recRegion || r.regionId === state.recRegion));
    const guests = Ranking.individualRanking(res.playerRows, r => r.isGuest && (state.recGender === 'all' || r.gender === state.recGender) && (!state.recGroup || r.group === state.recGroup) && (!state.recRegion || r.regionId === state.recRegion), true).map(r => ({ ...r, rank: '' }));
    rows = rows.concat(guests);
    const played = rows.filter(r => r.gamesPlayed > 0);
    const pending = rows.length - played.length;
    const chip = (k, cur, action, attr, label) => `<button class="subtab ${cur === k ? 'active' : ''}" data-action="${action}" data-${attr}="${k}" style="margin:0">${label}</button>`;
    const inc = s.scoresIncludeHandicap.individual;
    let html = `<div class="chips">${[['all', '전체'], ['M', '남자'], ['F', '여자']].map(([k, l]) => chip(k, state.recGender, 'rec-gender', 'g', l)).join('')}
        <select class="subtab" data-change="rec-group" style="margin:0;width:auto;min-width:88px;padding-right:26px"><option value="">전체 조</option>${s.groups.map(g => `<option value="${esc(g.id)}" ${state.recGroup === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
        <select class="subtab" data-change="rec-region" style="margin:0;width:auto;min-width:96px;padding-right:26px"><option value="">전체 지역</option>${d.regions.map(r => `<option value="${esc(r.id)}" ${state.recRegion === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
      ${searchBox('rec-q', state.recQ, '이름 검색', true)}
      <div class="card" style="margin:0"><h2>개인전 전체 기록 <span class="muted" style="font-weight:500;color:var(--text-3)">${played.length}명 입력${pending ? ` · ${pending}명 대기` : ''}</span><span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#rec-table" data-name="개인전전체기록">CSV</button></span></h2>
        <p class="muted small mb">${inc ? '게임 점수는 볼링장 출력값(핸디 포함), 총핀은 핸디를 뺀 값' : '게임 점수와 총핀은 핸디 제외 값'} · 총점 = 총핀 + 핸디×게임수 + 보너스·가감 · 순위 기준 ${s.basis === 'scratch' ? '총핀' : '총점'}</p>
        <div class="table-scroll"><table class="tbl" id="rec-table"><thead><tr><th>순위</th><th class="left">이름</th><th class="left">지역</th><th>조</th><th>레인</th><th>핸디/G</th>${gameHeads(n)}<th>총핀</th><th>보너스·가감</th><th>총점</th></tr></thead><tbody>
        ${played.map(r => `<tr class="${hitIds.has(r.playerId) ? 'me' : ''}"><td>${r.isGuest ? '<span class="badge guest-badge">게스트</span>' : r.rank <= 3 ? medal(r.rank) : r.rank}</td><td class="left"><b>${esc(r.name)}</b>${r.gender === 'F' ? ' <span class="badge gender-F">여</span>' : ''}${r.isRep ? ' <span class="badge rep-badge">대표</span>' : ''}</td><td class="left">${esc(r.regionName)}</td><td>${esc(groupName(r.group))}</td><td>${tablePos(r)}</td><td>${r.handicap}</td>${gamesOf(r, n)}<td>${r.scratch}</td><td>${r.onceTotal ? (r.onceTotal > 0 ? '+' : '') + r.onceTotal : '-'}</td><td class="strong">${r.total}</td></tr>`).join('') || `<tr><td colspan="${n + 10}" class="empty">아직 입력된 점수가 없습니다.</td></tr>`}
        </tbody></table></div></div>`;
    ['scotch', 'baker'].forEach(ev => {
      const tn = s.games[ev]; const trs = res[ev].filter(r => (!state.recRegion || r.regionId === state.recRegion) && (!q || r.memberIds.some(id => hitIds.has(id))));
      html += `<div class="card" style="margin:0"><h2>${EV[ev].name} 기록 <span class="muted" style="font-weight:500;color:var(--text-3)">${trs.filter(r => r.gamesPlayed > 0).length}/${trs.length}팀 입력</span></h2>
        <div class="table-scroll"><table class="tbl"><thead><tr><th>순위</th><th class="left">팀</th><th class="left">선수</th><th>레인</th><th>핸디/G</th>${gameHeads(tn)}<th>총핀</th><th>총점</th></tr></thead><tbody>
        ${trs.map(r => `<tr class="${r.memberIds.some(id => hitIds.has(id)) ? 'me' : ''}"><td>${r.gamesPlayed ? (r.rank <= 3 ? medal(r.rank) : r.rank) : '-'}</td><td class="left"><b>${esc(r.name)}</b></td><td class="left small">${r.memberNames.map(esc).join(', ')}</td><td>${tablePos(r, 'team')}</td><td>${r.handicap}</td>${gamesOf(r, tn)}<td>${r.scratch}</td><td class="strong">${r.gamesPlayed ? r.total : '-'}</td></tr>`).join('') || `<tr><td colspan="${tn + 7}" class="empty">등록된 팀이 없습니다.</td></tr>`}
        </tbody></table></div></div>`;
    });
    return html;
  }

  // ===== 관리자 대시보드 =====
  function renderAdminHome() {
    const s = S(); const d = state.data; const pr = Ranking.progress(d);
    const pct = pr.individual.total ? Math.round(pr.individual.done / pr.individual.total * 100) : 0;
    const allDone = pr.individual.done === pr.individual.total && pr.scotch.done === pr.scotch.total && pr.baker.done === pr.baker.total;
    const demoNotice = Store.mode() === 'local' ? `<div class="card" style="border-color:var(--orange-input-line);background:var(--orange-input)"><b>데모 모드</b> <span class="muted">— 지금 입력하는 데이터는 이 브라우저에만 저장되어 다른 기기(핸드폰 등)에서는 보이지 않습니다. Netlify에 배포된 주소(naverbowlfesta.netlify.app)에서 열면 자동으로 서버 모드가 되어 모든 기기가 같은 데이터를 봅니다.</span></div>` : '';
    const pubUrl = 'https://naverbowlfesta.netlify.app/';
    const qrCard = `<div class="card qr-card"><div class="row" style="gap:18px;align-items:center;flex-wrap:wrap"><img src="qr.svg" alt="회원용 페이지 QR" width="132" height="132" style="border:1px solid var(--line);border-radius:10px;background:#fff;padding:6px">
      <div style="flex:1;min-width:220px"><h2 style="margin:0 0 6px">회원용 QR 코드</h2><p class="muted small" style="margin:0 0 10px">카메라로 찍으면 회원 조회 화면(${esc(pubUrl)})이 열립니다. 안내문 페이지 주소는 ${esc(pubUrl)}qr.html 이며 회원 홈 화면에서도 열 수 있습니다.</p>
      <div class="row"><a class="btn btn-small btn-primary" href="qr.html" target="_blank">QR 안내문 페이지</a><a class="btn btn-small btn-outline" href="qr-poster.pdf" download="naverbowlfesta-qr.pdf">PDF 내려받기</a><a class="btn btn-small btn-outline" href="qr.png" download="naverbowlfesta-qr.png">PNG 내려받기</a><button class="btn btn-small btn-outline" data-action="copy-url">주소 복사</button></div></div></div></div>`;
    return demoNotice + qrCard + `<div class="stat-grid" style="margin-bottom:20px">
      ${stat(`${d.players.length}<small>명</small>`, '참가 선수', `${d.regions.length}개 지역 참가`)}
      ${stat(`${Math.floor((s.lanes || 0) / 2)}<small>테이블</small>`, '등록 레인', `${s.lanes || 0}레인 · 테이블당 ${s.perTable || 4}명 · ${d.players.filter(p => p.lane).length}명 배정됨`)}
      ${stat(`${pct}<small>%</small>`, '개인전 진행률', `${pr.individual.done}/${pr.individual.total}명 입력`, true)}
      ${stat(`${s.status === 'final' ? 1 : 0}<small>건</small>`, '확정된 결과', s.status === 'final' ? '최종 확정됨' : '최종 확정 전')}
    </div>
    <div class="card"><h2>결과 관리 ${statusBadge()}</h2>
      <div class="muted" style="margin-bottom:14px">개인전 ${pr.individual.done}/${pr.individual.total}명 · 스카치 ${pr.scotch.done}/${pr.scotch.total}팀 · 베이커 ${pr.baker.done}/${pr.baker.total}팀${allDone ? '' : ' · <span class="badge live">미입력 있음</span>'}</div>
      <div class="row">${s.status === 'final' ? '<button class="btn btn-outline" data-action="unfinalize">확정 해제</button>' : `${s.status !== 'live' ? '<button class="btn btn-secondary" data-action="set-status" data-status="live">대회 시작 (진행중)</button>' : ''}<button class="btn btn-success" data-action="finalize">최종 결과 확정</button>`}</div>
      <p class="muted" style="margin-top:12px;color:var(--text-3);font-size:11.5px">확정하면 순위와 포인트가 스냅샷으로 저장되어 이후 입력이 바뀌어도 결과가 유지됩니다.</p></div>
    <div class="quick-grid">
      <button class="quick" data-action="tab" data-tab="players"><div class="ic">${ICON.user}</div><div><div class="t">선수 등록하기</div><div class="d">참가 신청 · 핸디 입력</div></div></button>
      <button class="quick" data-action="tab" data-tab="assign"><div class="ic">${ICON.lanes}</div><div><div class="t">레인 배정하기</div><div class="d">조 편성 · 자동 배정</div></div></button>
      <button class="quick" data-action="go-score"><div class="ic">${ICON.rank}</div><div><div class="t">점수 입력하기</div><div class="d">게임 점수 · 실시간 집계</div></div></button>
    </div>`;
  }
  function podium(rows, nameFn, scoreFn, subFn) {
    if (!rows.length) return '<p class="empty">아직 결과가 없습니다.</p>';
    return `<div class="podium">${rows.map(r => `<div class="pod"><span class="rk rk-${r.rank}">${r.rank}</span><div class="body"><div class="n">${esc(nameFn(r))}</div><div class="c">${esc(subFn ? subFn(r) : '')}</div></div><div class="s">${esc(scoreFn(r))}</div></div>`).join('')}</div>`;
  }

  // ----- 선수 -----
  function renderPlayers() {
    const d = state.data; const s = S();
    let html = '';
    if (isAdmin()) {
      const er = state.editRegion;
      html += `<div class="card"><h2>지역 (${d.regions.length})</h2>
        <form data-form="save-region" data-id="${esc(er ? er.id || '' : '')}" class="form-row"><div class="form-group"><input type="text" name="name" placeholder="지역명" required value="${esc(er ? er.name : '')}"></div><div class="form-group"><input type="text" name="leader" placeholder="대표/연락 담당" value="${esc(er ? er.leader : '')}"></div><div class="form-group"><input type="text" name="note" placeholder="비고" value="${esc(er ? er.note : '')}"></div><div class="form-group" style="flex:0;align-self:center"><label class="checkbox-item" title="정식 가입 전 지역. 개인전·팀·지역 순위 집계에서 제외됩니다"><input type="checkbox" name="guest" ${er && er.guest ? 'checked' : ''}> 게스트</label></div><div class="form-group" style="flex:0"><div class="row"><button class="btn btn-small btn-primary" type="submit">${er ? '수정' : '추가'}</button>${er ? '<button class="btn btn-small btn-outline" type="button" data-action="cancel-region">취소</button>': ''}</div></div></form>
        <div class="row">${d.regions.map(r => `<span class="chip">${esc(r.name)}${r.guest ? ' <span class="badge guest-badge">게스트</span>' : ''} <small>${d.players.filter(p => p.regionId === r.id).length}명</small> <span data-action="edit-region" data-id="${esc(r.id)}" style="cursor:pointer;color:var(--primary-light);font-size:0.72rem">수정</span> <span class="x" data-action="del-region" data-id="${esc(r.id)}">×</span></span>`).join('')}</div></div>`;
      const ep = state.editPlayer; const ev = (ep && ep.events) || { individual: true };
      html += `<div class="card"><h2>${ep && ep.id ? '선수 수정' : '선수 등록'}</h2><form data-form="save-player" data-id="${esc(ep ? ep.id || '' : '')}">
        <div class="form-row"><div class="form-group"><label>이름</label><input type="text" name="name" required value="${esc(ep ? ep.name : '')}"></div><div class="form-group"><label>지역</label><select name="regionId" required>${regionOptions(ep ? ep.regionId : state.playersRegion, '선택')}</select></div><div class="form-group"><label>성별</label><select name="gender"><option value="M" ${ep && ep.gender === 'F' ? '' : 'selected'}>남</option><option value="F" ${ep && ep.gender === 'F' ? 'selected' : ''}>여</option></select></div></div>
        <div class="form-row"><div class="form-group"><label>생년 (동점 시 연장자 순)</label><input type="number" name="birthYear" placeholder="예: 1975" value="${esc(ep && ep.birthYear ? ep.birthYear : '')}"></div><div class="form-group"><label>핸디 (게임당)</label><input type="number" name="handicap" value="${esc(ep && ep.handicap != null ? ep.handicap : 0)}"></div><div class="form-group"><label>총점 가감 (예: 프로 -21)</label><input type="number" name="adjust" value="${esc(ep && ep.adjust ? ep.adjust : 0)}"></div><div class="form-group"><label>조</label><select name="group">${groupOptions(ep ? ep.group : '', '미편성')}</select></div></div>
        <p class="muted small mb">핸디(게임당)는 매 게임 적용됩니다: 여성 15, 시니어 1~5, 최고 20, 장애 7, 프로 감점 등을 합쳐 입력하세요(감점은 음수). 조 보너스(1조 +10 등)는 설정의 조별 값이 총점에 한 번만 자동으로 더해지고, 총점 가감은 그 외 총점 단위 가감(예: 프로 -21)에 씁니다.</p>
        <div class="form-group"><label>출전 종목 / 대표</label><div class="row">
          <label class="checkbox-item"><input type="checkbox" name="ev_individual" ${ev.individual !== false ? 'checked' : ''}> 개인전</label>
          <label class="checkbox-item"><input type="checkbox" name="ev_scotch" ${ev.scotch ? 'checked' : ''}> 스카치</label>
          <label class="checkbox-item"><input type="checkbox" name="ev_baker" ${ev.baker ? 'checked' : ''}> 베이커</label>
          <label class="checkbox-item"><input type="checkbox" name="ev_side" ${ev.side ? 'checked' : ''}> 사이드</label>
          <label class="checkbox-item"><input type="checkbox" name="ev_champ" ${ev.champ ? 'checked' : ''}> 챔프전</label>
          <label class="checkbox-item"><input type="checkbox" name="isRep" ${ep && ep.isRep ? 'checked' : ''}> <b>지역 대표</b></label></div></div>
        <div class="form-group"><label>비고</label><input type="text" name="note" value="${esc(ep ? ep.note : '')}"></div>
        <div class="row"><button class="btn btn-small btn-primary" type="submit">저장</button>${ep ? '<button class="btn btn-small btn-outline" type="button" data-action="cancel-player">취소</button>': ''}</div></form></div>`;
      html += renderUploadCard();
      html += `<div class="card"><h2>텍스트로 일괄 등록</h2><p class="muted small mb">한 줄에 한 명: <code>이름,지역,성별(남/여),생년,핸디,종목,대표</code><br>종목은 "개인 스카치 베이커" 중 출전하는 것을 띄어쓰기로 (비우면 개인전만). 대표는 "대표" 또는 O.<br>지역이 없으면 자동 생성됩니다. 엑셀 신청서 양식이 정해지면 파일 업로드로 바꿀 예정입니다.</p>
        <form data-form="import-players"><textarea name="csv" placeholder="홍길동,서울,남,1975,0,개인 스카치,대표&#10;김영희,서울,여,1980,15,개인 베이커"></textarea>
        <div class="row mt"><label class="checkbox-item"><input type="checkbox" name="replace"> 기존 선수·팀 전체 삭제 후 등록</label><button class="btn btn-small btn-primary" type="submit">가져오기</button></div></form></div>`;
    }
    const q = state.playersQ.trim();
    const rows = Ranking.playerRows(d.players, d.regions, s).filter(r => (!state.playersRegion || r.regionId === state.playersRegion) && (!state.playersGender || r.gender === state.playersGender) && (!q || r.name.includes(q)));
    rows.sort((a, b) => a.regionName.localeCompare(b.regionName, 'ko') || (b.isRep - a.isRep) || a.name.localeCompare(b.name, 'ko'));
    const pMap = new Map(d.players.map(p => [p.id, p]));
    html += `<div class="card"><h2>참가 선수 (${rows.length}/${d.players.length}) <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#players-table" data-name="참가선수">CSV</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      <div class="form-row mb"><div class="form-group"><select data-change="players-region">${regionOptions(state.playersRegion, '전체 지역')}</select></div><div class="form-group"><select data-change="players-gender"><option value="">남녀 전체</option><option value="M" ${state.playersGender === 'M' ? 'selected' : ''}>남자</option><option value="F" ${state.playersGender === 'F' ? 'selected' : ''}>여자</option></select></div><div class="form-group"><input type="text" data-input="players-q" placeholder="이름 검색" value="${esc(state.playersQ)}"></div></div>
      <p class="muted small mb">핸디는 게임당 적용(여성·시니어·프로 등) · 총점 가감 = 조 보너스(1조 +10 등) + 개인 가감, 총점에 한 번만 적용 · <span class="badge rep-badge">대표</span> 지역 대표 (지역당 ${s.repCount}명)</p>
      <div class="table-scroll"><table class="tbl" id="players-table"><thead><tr><th class="left">이름</th><th class="left">지역</th><th>성별</th><th>생년</th><th>핸디/게임</th><th>총점 가감</th><th>조</th><th>테이블</th><th class="left">종목</th>${isAdmin() ? '<th></th>': ''}</tr></thead><tbody>
      ${rows.map(r => { const p = pMap.get(r.playerId); return `<tr><td class="left"><b>${esc(r.name)}</b>${r.isRep ? ' <span class="badge rep-badge">대표</span>': ''}</td><td class="left">${esc(r.regionName)}</td><td>${genderBadge(r.gender)}</td><td>${r.birthYear || '-'}</td><td>${r.handicap}</td><td>${onceText(p)}</td><td>${esc(groupName(r.group))}</td><td>${tablePos(r)}</td><td class="left">${evChips(p.events)}</td>${isAdmin() ? `<td class="nowrap"><button class="btn btn-xs btn-outline" data-action="edit-player" data-id="${esc(p.id)}">수정</button> <button class="btn btn-xs btn-danger" data-action="del-player" data-id="${esc(p.id)}">삭제</button></td>` : ''}</tr>`; }).join('') || '<tr><td colspan="10" class="empty">선수가 없습니다.</td></tr>'}
      </tbody></table></div></div>`;
    return html;
  }

  // ----- 신청서 엑셀 업로드 -----
  function uploadHint(u) {
    const p = u.parsed; const name = (u.regionName || '').trim();
    const existing = name ? state.data.regions.find(r => r.name === name) : null;
    return `클럽명: <b>${esc(p.clubName || '-')}</b> · ${!name ? '<span class="form-error" style="display:inline">지역명을 입력하세요</span>' : existing ? `기존 지역 <b>${esc(existing.name)}</b>에 등록 (현재 ${state.data.players.filter(x => x.regionId === existing.id).length}명)` : '새 지역으로 추가'}`;
  }
  function renderUploadCard() {
    const s = S();
    const ups = state.uploads;
    let html = `<div class="card"><h2>참가 신청서 업로드 (엑셀)</h2>
      <p class="muted small mb">클럽별 참가 신청서(.xlsx)를 선택하면 클럽명, 개인전 선수(조·성별·핸디·사이드), 3인조 대표, 스카치·베이커 팀을 읽어 미리보기를 보여줍니다. 여러 파일을 한 번에 선택할 수 있습니다.</p>
      <div class="row"><label class="btn btn-small btn-primary" style="cursor:pointer">파일 선택 <input type="file" accept=".xlsx,.xls" multiple data-change="signup-files" style="display:none"></label><a class="btn btn-small btn-outline" href="docs/signup-template.xlsx" download="참가신청서_양식.xlsx">신청서 양식 내려받기</a></div>
      <p class="muted small mt">권장 양식: 한 줄에 선수 한 명(조·성명·성별·핸디·시니어핸디·총점가감·사이드·3인조), 스카치·베이커는 한 줄에 한 팀. 이전 대회 양식(45회·46회)도 읽을 수 있습니다.</p>`;
    if (typeof XLSX === 'undefined') html += `<p class="form-error mt">엑셀 읽기 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요.</p>`;
    ups.forEach((u, i) => {
      const p = u.parsed;
      if (!p) { html += `<div class="lane-box mt"><b>${esc(u.fileName)}</b><p class="form-error">${esc(u.error || '읽기 실패')}</p></div>`; return; }
      // (지역명 안내 문구는 uploadHint 로 생성, 입력 중에는 DOM 만 갱신해 버튼 클릭이 끊기지 않게 함)
      const groups = {}; p.players.forEach(x => { groups[x.group] = (groups[x.group] || 0) + 1; });
      const unknownGroups = Object.keys(groups).filter(g => !s.groups.some(x => x.name === g));
      html += `<div class="lane-box mt"><div class="row between"><b>${esc(u.fileName)}</b>${u.done ? '<span class="badge final">등록 완료</span>' : ''}</div>
        <div class="form-row mt"><div class="form-group" style="flex:0;align-self:flex-end"><label class="checkbox-item" title="정식 가입 전 지역. 개인전·팀·지역 순위 집계에서 제외"><input type="checkbox" data-upload-guest="${i}" ${u.guest ? 'checked' : ''} ${u.done ? 'disabled' : ''}> 게스트 지역</label></div><div class="form-group"><label>지역명 <span class="muted" style="font-weight:400">(팀명은 지역명+번호로 생성, 예: 청주 → 청주1, 청주2)</span></label><input type="text" list="region-names" data-upload-region="${i}" value="${esc(u.regionName || '')}" placeholder="예: 청주" ${u.done ? 'disabled' : ''}><datalist id="region-names">${Ranking.REGION_NAMES.map(n => `<option value="${esc(n)}">`).join('')}</datalist></div><div class="form-group" style="align-self:flex-end"><span class="small" data-upload-hint="${i}">${uploadHint(u)}</span></div></div>
        <p class="small">개인전 <b>${p.players.length}</b>명 (${Object.entries(groups).map(([g, n]) => esc(g) + ' ' + n + '명').join(', ') || '-'}) · 여성 ${p.players.filter(x => x.gender === 'F').length}명 · 사이드 ${p.players.filter(x => x.side).length}명 · 3인조 ${p.reps.length}명 · 스카치 ${p.scotch.length}팀 · 베이커 ${p.baker.length}팀</p>
        <p class="small muted">${p.players.map(x => esc(x.name) + (x.handicap ? '(' + x.handicap + ')' : '')).join(', ')}</p>
        ${unknownGroups.length ? `<p class="form-error">신청서의 조 이름 ${unknownGroups.map(esc).join(', ')} 이(가) 설정의 조(${s.groups.map(g => esc(g.name)).join(', ')})와 다릅니다. 순서대로 대응시켜 등록합니다.</p>` : ''}
        ${p.warnings.length ? `<div class="form-error small" style="text-align:left">${p.warnings.map(esc).join('<br>')}</div>` : ''}
        ${Finance.uploadFeeHtml(p, state.finance)}
        ${u.done ? '' : `<div class="row mt"><label class="checkbox-item"><input type="checkbox" data-upload-replace="${i}" ${u.replace !== false ? 'checked' : ''}> 이 클럽의 기존 선수·팀을 신청서 기준으로 교체</label><button class="btn btn-small btn-primary" data-action="signup-register" data-i="${i}">등록</button></div>`}
      </div>`;
    });
    if (ups.length) html += `<div class="row mt">${ups.some(u => u.parsed && !u.done) ? '<button class="btn btn-small btn-secondary" data-action="signup-register-all">전체 등록</button>' : ''}<button class="btn btn-small btn-outline" data-action="signup-clear">목록 지우기</button></div>`;
    return html + '</div>';
  }

  async function readSignupFiles(files) {
    if (typeof XLSX === 'undefined') return toast('엑셀 읽기 라이브러리를 불러오지 못했습니다.', true);
    for (const file of files) {
      const u = { fileName: file.name, parsed: null, error: '', regionName: '', replace: true, done: false };
      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });
        u.parsed = Signup.parse(rows);
        const club = (u.parsed.clubName || '').trim();
        const known = club ? state.data.regions.find(r => r.name === club || (r.note || '').includes(club)) : null;
        u.regionName = (u.parsed.regionName || '').trim() || (known ? known.name : '');
        u.guest = known ? !!known.guest : !Ranking.REGION_NAMES.includes(u.regionName);   // 가입 지역 목록에 없으면 게스트로 제안
        if (!u.parsed.players.length) { u.error = '선수를 찾지 못했습니다. 양식을 확인하세요.'; u.parsed = null; }
      } catch (e) { u.error = '읽기 실패: ' + e.message; }
      state.uploads.push(u);
    }
    render();
  }

  /** 신청서 1건 등록 */
  async function registerSignup(i) {
    const u = state.uploads[i]; if (!u || !u.parsed || u.done) return;
    const d = state.data; const s = S(); const p = u.parsed;
    const regionName = (u.regionName || '').trim();
    if (!regionName) return toast(`${u.fileName}: 지역명을 입력하세요 (클럽명 ${p.clubName || '-'} → 예: 청주)`, true);
    const feeCheck = Finance.checkSignupFees(p, state.finance);
    if (feeCheck.issues.length && !u.feeConfirmed) {
      if (!confirm(`${regionName}: 신청서 참가비 내역이 명단과 맞지 않습니다.\n\n- ${feeCheck.issues.join('\n- ')}\n\n그래도 등록할까요? (입금 확인 탭에서 다시 볼 수 있습니다)`)) return;
      u.feeConfirmed = true;
    }
    let region = d.regions.find(r => r.name === regionName);
    const clubNote = p.clubName && p.clubName !== regionName ? `클럽: ${p.clubName}` : '';
    if (!region) { region = { id: Store.uid('r'), name: regionName, leader: '', note: clubNote, guest: !!u.guest }; d.regions = await Store.saveRegion(region); region = d.regions.find(r => r.name === regionName) || region; }
    else if ((clubNote && !(region.note || '').includes(p.clubName)) || !!region.guest !== !!u.guest) { d.regions = await Store.saveRegion({ ...region, guest: !!u.guest, note: clubNote && !(region.note || '').includes(p.clubName) ? [region.note, clubNote].filter(Boolean).join(' · ') : region.note }); region = d.regions.find(r => r.id === region.id) || region; }
    // 조 이름 매핑: 이름 일치 → 없으면 순서
    const formGroups = [...new Set(p.players.map(x => x.group))];
    const groupId = g => { const byName = s.groups.find(x => x.name === g); if (byName) return byName.id; const idx = formGroups.indexOf(g); return s.groups[idx] ? s.groups[idx].id : ''; };
    const repSet = new Set(p.reps);
    const inScotch = new Set(p.scotch.flat().map(m => m.name)), inBaker = new Set(p.baker.flat().map(m => m.name));
    const existing = d.players.filter(x => x.regionId === region.id);
    const list = p.players.map(x => {
      const ex = existing.find(e => e.name === x.name);
      const note = [x.nickname ? `닉네임 ${x.nickname}` : '', x.champ ? '챔프전' : '', x.seniorHandicap ? `시니어핸디 ${x.seniorHandicap}` : ''].filter(Boolean).join(' · ');
      return { ...(ex || { id: '', birthYear: '', adjust: 0, lane: '', pos: '', games: Array(s.games.individual).fill(null) }), name: x.name, regionId: region.id, gender: x.gender, handicap: x.handicap, adjust: num(x.adjust) || (ex ? ex.adjust : 0) || 0, group: groupId(x.group), isRep: repSet.has(x.name),
        events: { individual: true, scotch: inScotch.has(x.name), baker: inBaker.has(x.name), side: !!x.side, champ: !!x.champ }, note: ex && ex.note && !/시니어핸디|닉네임|챔프전/.test(ex.note) ? [ex.note, note].filter(Boolean).join(' · ') : note };
    });
    d.players = await Store.savePlayers(list);
    if (u.replace !== false) {
      const keep = new Set(list.map(x => x.name));
      const gone = d.players.filter(x => x.regionId === region.id && !keep.has(x.name)).map(x => x.id);
      if (gone.length) { const r = await Store.deletePlayers(gone); d.players = r.players; d.teams = r.teams; }
    }
    const idOf = name => { const m = d.players.find(x => x.regionId === region.id && x.name === name); return m ? m.id : null; };
    // 팀 핸디: 신청서에 팀원 핸디가 적혀 있으면 그 합계, 없으면 베이커 여성 규정(1명 +3, 2명 이상 +5)
    const mk = (ev, teams) => teams.map((t, i) => {
      const info = ((p.teamInfo || {})[ev] || [])[i] || {};
      const females = t.filter(m => (d.players.find(x => x.id === idOf(m.name)) || {}).gender === 'F').length;
      const rule = ev === 'baker' ? (females >= 2 ? 5 : females ? 3 : 0) : 0;
      return { event: ev, regionId: region.id, name: `${regionName}${i + 1}`, members: t.map(m => idOf(m.name)).filter(Boolean), lane: '', handicap: info.handicap || rule, adjust: 0, games: Array(s.games[ev]).fill(null), note: info.note || '' };
    });
    if (u.replace !== false || p.scotch.length) d.teams = await Store.replaceTeams(region.id, 'scotch', mk('scotch', p.scotch));
    if (u.replace !== false || p.baker.length) d.teams = await Store.replaceTeams(region.id, 'baker', mk('baker', p.baker));
    if (!state.finance) await loadFinance();
    if (state.finance) {
      const prev = state.finance.payments[region.id] || {};
      state.finance.payments[region.id] = { ...prev, form: p.fees || null, formCounts: feeCheck.counts, formIssues: feeCheck.issues, formAt: new Date().toISOString() };
      try { state.finance = await Store.saveFinance(state.finance); } catch (e) { toast('신청서 금액 저장 실패: ' + e.message, true); }
    }
    u.done = true;
    return `${regionName}${p.clubName && p.clubName !== regionName ? `(${p.clubName})` : ''}: 선수 ${list.length}명, 스카치 ${p.scotch.length}팀, 베이커 ${p.baker.length}팀 등록`;
  }

  // ----- 배정 -----
  /** 배정 스냅샷: 조·테이블·순번(선수)과 테이블(팀)을 이름 붙여 저장했다가 되돌림. settings.assignSnapshots 에 보관 */
  function assignSummary(d) {
    const s = S(); const grouped = d.players.filter(p => p.group).length; const laned = d.players.filter(p => p.lane).length; const tl = d.teams.filter(t => t.lane).length;
    return `조 편성 ${grouped}/${d.players.length}명 · 테이블 ${laned}명 · 팀 테이블 ${tl}/${d.teams.length}팀`;
  }
  function renderAssignSnapshots() {
    const d = state.data; const list = S().assignSnapshots || [];
    return `<div class="card"><h2>배정 저장 / 되돌리기 <span class="muted" style="font-weight:500;color:var(--text-3)">${assignSummary(d)}</span></h2>
      <p class="muted small mb">자동 편성이나 수정 전에 현재 상태(조·테이블·순번, 팀 테이블)를 이름 붙여 저장해 두면 실수했을 때 그대로 되돌릴 수 있습니다. 최근 10개까지 보관합니다.</p>
      <form data-form="snap-save" class="form-row" style="align-items:flex-end"><div class="form-group" style="flex:2"><label>저장 이름</label><input type="text" name="name" placeholder="예: 자동 편성 직후, 1조 수정 전" required></div><div class="form-group" style="flex:0"><button class="btn btn-small btn-primary" type="submit">현재 배정 저장</button></div>
      </form>
      <div class="row mt"><span class="small muted">초기화:</span><button class="btn btn-small btn-outline" data-action="assign-reset" data-what="groups">조 편성 (조·테이블·순번)</button><button class="btn btn-small btn-outline" data-action="assign-reset" data-what="lanes">테이블 배정 (조는 유지)</button><button class="btn btn-small btn-outline" data-action="assign-reset" data-what="teams">팀 테이블</button><button class="btn btn-small btn-danger" data-action="assign-reset" data-what="all">전체</button></div>
      ${list.length ? `<div class="table-scroll mt"><table class="tbl"><thead><tr><th class="left">이름</th><th class="left">저장 시각</th><th class="left">내용</th><th></th></tr></thead><tbody>
        ${list.map(x => `<tr><td class="left"><b>${esc(x.name)}</b></td><td class="left small">${esc(new Date(x.at).toLocaleString('ko-KR'))}</td><td class="left small">${esc(x.summary || '')}</td><td class="nowrap"><button class="btn btn-xs btn-outline" data-action="snap-restore" data-id="${esc(x.id)}">되돌리기</button> <button class="btn btn-xs btn-danger" data-action="snap-delete" data-id="${esc(x.id)}">삭제</button></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small mt">저장된 배정이 없습니다.</p>'}</div>`;
  }
  async function saveSnapshots(list) { const d = state.data; d.settings = { ...d.settings, ...(await Store.saveSettings({ assignSnapshots: list })) }; return true; }

  /** 전체 레인 배정표를 새 창에 가로(A4 landscape)로 만들어 인쇄. 개인전 조별 / 스카치 / 베이커 / 5인조(팀이 있을 때) 각 한 장 */
  function printLaneSheets() {
    const s = S(); const d = state.data; const pr = Ranking.playerRows(d.players, d.regions, s);
    const sections = [];
    s.groups.forEach(g => {
      const rows = pr.filter(r => r.group === g.id && r.lane);
      sections.push({ title: `개인전 ${g.name}`, sub: groupDate(g) || '', rows: rows.map(r => ({ ...laneOf(r), label: r.name, note: r.regionName + (r.gender === 'F' ? ' · 여' : '') + (r.handicap ? ` · 핸디 ${r.handicap}` : '') })), count: rows.length, unit: '명', missing: pr.filter(r => r.group === g.id && !r.lane).length });
    });
    ['scotch', 'baker', 'team5'].forEach(ev => {
      const rows = Ranking.teamRows(d.teams, ev, pr, d.regions, s);
      if (!rows.length && ev === 'team5') return;
      const placed = rows.filter(r => r.lane);
      sections.push({ title: EV[ev].name, sub: ev === 'team5' ? '배정만' : `${s.games[ev]}게임`, rows: placed.map(r => ({ ...laneOf(r, 'team'), label: r.name, note: ev === 'team5' ? '' : r.memberNames.join(' · ') + (r.handicap ? ` · 핸디 ${r.handicap}` : '') })), count: placed.length, unit: '팀', missing: rows.length - placed.length });
    });
    const esc2 = esc;
    const sectionHtml = sec => {
      const lanes = [...new Set(sec.rows.map(r => r.lane).filter(Boolean))].sort((a, b) => a - b);
      if (!lanes.length) return `<section><h1>${esc2(s.name)} · ${esc2(sec.title)}</h1><p class="sub">배정된 ${sec.unit === '명' ? '선수' : '팀'}가 없습니다.</p></section>`;
      const minL = lanes[0], maxL = lanes[lanes.length - 1]; const all = []; for (let l = minL; l <= maxL; l++) all.push(l);
      const byLane = new Map(all.map(l => [l, sec.rows.filter(r => r.lane === l).sort((a, b) => a.pos - b.pos)]));
      const maxPos = Math.max(1, ...sec.rows.map(r => r.pos || 0));
      // 한 장에 8레인씩 (글씨 크기 확보). 레인 범위를 8개 단위로 나눠 장을 만든다
      // 한 줄 최대 8레인. 넘으면 줄 수를 정한 뒤 레인을 줄마다 같은 수(차이 최대 1)로 나눈다: 11레인 → 6+5, 20레인 → 7+7+6
      const PER_PAGE = 8; const nBlocks = Math.ceil(all.length / PER_PAGE); const base = Math.floor(all.length / nBlocks), extra = all.length % nBlocks;
      const pages = []; for (let i = 0, at = 0; i < nBlocks; i++) { const size = base + (i < extra ? 1 : 0); pages.push(all.slice(at, at + size)); at += size; }
      // 8레인 블록을 같은 장에 위아래로 쌓는다 (16레인 = 두 줄). 블록 수에 맞춰 행 높이를 줄인다
      // 쓸 수 있는 높이 ≈ 190mm(A4 가로, 여백 10mm) − 제목 12mm − 블록당 머리글·간격 14mm
      // 칸 높이는 내용에 맞게 낮게(최대 15mm). 줄·순번이 많으면 한 장에 맞도록 9mm 까지 줄인다
      const rowH = Math.min(15, Math.max(9, (178 - pages.length * 14) / (pages.length * maxPos)));
      const blocks = pages.map(ls => {
        const tc = l => (l % 2 ? 'tl' : 'tr');   // 테이블 왼쪽/오른쪽 레인 → 진한 테두리
        let t = `<table class="lanes" style="--rowh:${rowH}mm"><thead><tr>${ls.map(l => `<th class="${tc(l)}">${l}레인<small>${Math.ceil(l / 2)}번 테이블</small></th>`).join('')}</tr></thead><tbody>`;
        for (let p = 1; p <= maxPos; p++) t += `<tr class="${p === maxPos ? 'last' : ''}">${ls.map(l => { const r = (byLane.get(l) || []).find(x => x.pos === p); return `<td class="${tc(l)}">${r ? `<b>${l}-${p}</b><span class="nm">${esc2(r.label)}</span><small>${esc2(r.note)}</small>` : ''}</td>`; }).join('')}</tr>`;
        return t + '</tbody></table>';
      }).join('');
      return `<section><h1>${esc2(s.name)} · ${esc2(sec.title)} <span class="sub">${esc2(sec.sub)} · ${sec.count}${sec.unit} · ${minL}~${maxL}레인${sec.missing ? ` · 미배정 ${sec.missing}${sec.unit}` : ''}</span></h1>${blocks}</section>`;
    };
    const maxRows = Math.max(1, ...sections.map(sec => Math.max(0, ...sec.rows.map(r => r.pos || 0))));
    const fs = 13;   // 한 장 8레인 기준 글씨 크기
    const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>${esc2(s.name)} 레인 배정표</title>
      <style>@page { size: A4 landscape; margin: 10mm; } body { font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; color: #111; margin: 0; }
      section { page-break-after: always; padding: 0; } table.lanes { page-break-inside: avoid; } section:last-child { page-break-after: auto; }
      h1 { font-size: 16px; margin: 0 0 6px; } h1 .sub, p.sub { font-size: 11px; font-weight: 400; color: #555; margin-left: 8px; }
      table.lanes { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: ${fs}px; }
      th, td { border: 1px solid #bbb; padding: 2px 4px; vertical-align: top; text-align: left; overflow: hidden; }
      .tl { border-left: 2.5px solid #222; } .tr { border-right: 2.5px solid #222; } th { border-top: 2.5px solid #222; } tr.last td { border-bottom: 2.5px solid #222; }
      /* 레인 색: 테이블의 왼쪽 레인은 주황 계열, 오른쪽 레인은 파랑 계열. 머리글은 더 진하게 */
      th.tl { background: #F6D9C4; } th.tr { background: #CFE0F5; } td.tl { background: #FDF3EC; } td.tr { background: #EEF4FC; }
      th, td { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      th { text-align: center; font-size: ${fs + 1}px; padding: 5px 4px; } th small { display: block; font-weight: 400; color: #666; font-size: ${fs - 2}px; }
      td b { color: #c2410c; font-size: ${fs - 1}px; margin-right: 4px; } td .nm { white-space: nowrap; font-weight: 700; font-size: ${fs + 2}px; } td small { display: block; color: #555; font-size: ${fs - 2}px; line-height: 1.2; }
      table.lanes + table.lanes { margin-top: 5mm; } tbody tr { height: var(--rowh, 20mm); } thead tr { height: auto; } .toolbar { padding: 10px; background: #f3f3f3; font-size: 13px; } @media print { .toolbar { display: none; } }</style></head>
      <body><div class="toolbar"><button onclick="window.print()">인쇄</button> A4 가로 · 한 줄에 8레인, 8레인이 넘으면 두 줄 · 개인전 조별·스카치·베이커${sections.some(x => x.title === '5인조') ? '·5인조' : ''}</div>${sections.map(sectionHtml).join('')}</body></html>`;
    const w = window.open('', '_blank'); if (!w) return toast('팝업이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.', true);
    w.document.open(); w.document.write(html); w.document.close();
  }

  function renderAssign() {
    const s = S(); const d = state.data;
    const items = s.groups.map(g => [g.id, `개인전 ${g.name}`]).concat([['scotch', '스카치'], ['baker', '베이커'], ['team5', '5인조']]);
    if (!items.some(i => i[0] === state.assignSub)) state.assignSub = items[0][0];
    let html = subtabs(items, state.assignSub, 'assign-sub', 'sub');
    if (isAdmin()) html += `<div class="row mb no-print" style="justify-content:flex-end"><button class="btn btn-small btn-outline" data-action="print-lanes">전체 레인 배정표 인쇄 (가로)</button></div>` + renderAssignSnapshots();
    if (EV[state.assignSub]) return html + renderTeamAssign(state.assignSub);
    const g = s.groups.find(x => x.id === state.assignSub);
    const rows = Ranking.playerRows(d.players.filter(p => p.group === g.id), d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || num(a.pos, 99) - num(b.pos, 99) || a.name.localeCompare(b.name, 'ko'));
    const unassigned = d.players.filter(p => !p.group || !s.groups.some(x => x.id === p.group)).length;
    if (isAdmin()) {
      html += `<div class="card"><h2>조 편성 / 레인 배정</h2>
        <p class="small mb">전체 ${d.players.length}명 · 미편성 ${unassigned}명 · ${s.groups.map(x => x.name + ' ' + d.players.filter(p => p.group === x.id).length + '명').join(' · ')}</p>
        <div class="row mb"><button class="btn btn-small btn-secondary" data-action="auto-groups">전체 조 자동 편성 (지역별 균등)</button></div>
        <div class="form-row"><div class="form-group"><label>시작 테이블</label><input type="number" id="lane-from" value="${s.tableFrom || 1}"></div><div class="form-group"><label>테이블당 인원</label><input type="number" id="per-lane" value="${s.perTable || 4}"></div><div class="form-group" style="flex:0;align-self:flex-end"><button class="btn btn-small btn-primary" data-action="auto-lanes" data-group="${esc(g.id)}">${esc(g.name)} 테이블 자동 배정</button></div></div>
        <p class="muted small">볼링장 ${num(s.lanes)}레인 = 테이블 ${maxTable()}개 (설정에서 변경). 테이블 1개는 좌우 2레인(1번 테이블 = 1·2레인)을 씁니다. 같은 지역 선수가 같은 테이블에 겹치지 않도록 배정하며, 아래 표에서 조·테이블·순번을 직접 고친 뒤 <b>저장</b>을 누르세요.</p></div>`;
    }
    const byLane = new Map(); rows.forEach(r => { const k = r.lane || '미배정'; if (!byLane.has(k)) byLane.set(k, []); byLane.get(k).push(r); });
    html += `<div class="card"><h2>${esc(g.name)} <span class="muted small">${g.day ? g.day + '일차' : ''} ${esc(g.time || '')} · ${rows.length}명</span> <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#assign-table" data-name="${esc(g.name)}배정">CSV</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      <div class="lane-grid mb">${[...byLane.entries()].map(([lane, list]) => laneBox(lane, list, r => `${esc(r.name)}${r.isRep ? '<span class="badge rep-badge">대표</span>': ''} <small>${esc(r.regionName)} ${r.gender === 'F' ? '여' : ''} 핸디 ${r.handicap}</small>`, 'player')).join('') || '<p class="empty">이 조에 편성된 선수가 없습니다.</p>'}</div>
      <div class="table-scroll"><table class="tbl" id="assign-table"><thead><tr><th>테이블</th><th>순번</th><th class="left">이름</th><th class="left">지역</th><th>성별</th><th>핸디</th>${isAdmin() ? '<th>조</th>': ''}</tr></thead><tbody>
      ${rows.map(r => `<tr>${isAdmin() ? `<td><input type="number" class="sm" data-pfield="lane" data-id="${esc(r.playerId)}" value="${esc(r.lane)}"></td><td><input type="number" class="sm" data-pfield="pos" data-id="${esc(r.playerId)}" value="${esc(r.pos)}"></td>` : `<td>${r.lane || '-'}</td><td>${r.pos || '-'}</td>`}<td class="left"><b>${esc(r.name)}</b>${r.isRep ? ' <span class="badge rep-badge">대표</span>': ''}</td><td class="left">${esc(r.regionName)}</td><td>${genderBadge(r.gender)}</td><td>${r.handicap}</td>${isAdmin() ? `<td><select class="sm" data-pfield="group" data-id="${esc(r.playerId)}">${groupOptions(r.group, '미편성')}</select></td>` : ''}</tr>`).join('') || '<tr><td colspan="8" class="empty">선수가 없습니다.</td></tr>'}
      </tbody></table></div>${isAdmin() ? `<div class="mt">${saveBar()}</div>` : ''}</div>`;
    if (isAdmin() && unassigned) {
      const un = d.players.filter(p => !p.group || !s.groups.some(x => x.id === p.group));
      html += `<div class="card"><h2>미편성 선수 (${un.length})</h2><div class="table-scroll"><table class="tbl"><tbody>${un.map(p => `<tr><td class="left"><b>${esc(p.name)}</b></td><td class="left">${esc(regionName(p.regionId))}</td><td><select class="sm" data-pfield="group" data-id="${esc(p.id)}">${groupOptions('', '미편성')}</select></td></tr>`).join('')}</tbody></table></div><div class="mt">${saveBar()}</div></div>`;
    }
    return html;
  }

  function renderTeamAssign(event) {
    const s = S(); const d = state.data; const ev = EV[event];
    const pr = Ranking.playerRows(d.players, d.regions, s);
    const rows = Ranking.teamRows(d.teams, event, pr, d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || num(a.pos, 99) - num(b.pos, 99) || a.regionName.localeCompare(b.regionName, 'ko'));
    let html = '';
    if (isAdmin()) {
      const reg = state.teamRegion || (d.regions[0] && d.regions[0].id) || '';
      const inTeam = new Set(d.teams.filter(t => t.event === event).flatMap(t => t.members));
      const cands = d.players.filter(p => p.regionId === reg && !inTeam.has(p.id) && (event === 'team5' || !p.events || p.events[event])).sort((a, b) => a.gender.localeCompare(b.gender) || a.name.localeCompare(b.name, 'ko'));
      const hint = event === 'scotch' ? '남 1명 + 여 1명' : '3명';
      if (event === 'team5') {
        // 5인조: 선수 선택 없이 지역별 팀 하나 + 테이블 배정만
        const missing = d.regions.filter(r => !d.teams.some(t => t.event === 'team5' && t.regionId === r.id));
        html += `<div class="card"><h2>5인조 배정</h2><p class="muted small mb">점수 집계는 하지 않고 테이블 배정만 합니다. 지역마다 한 팀(팀 이름 = 지역명)이며 팀원은 적지 않습니다.</p>
          <div class="row"><button class="btn btn-small btn-secondary" data-action="team5-auto" ${missing.length ? '' : 'disabled'}>지역별 팀 만들기${missing.length ? ` (${missing.length}개 지역)` : ' (모두 있음)'}</button>
          <button class="btn btn-small btn-secondary" data-action="auto-team-lanes" data-event="team5">테이블 자동 배정</button>
          <input type="number" id="team-lane-from" value="${s.tableFrom || 1}" style="width:70px" title="시작 테이블"> <input type="number" id="team-per-lane" value="2" style="width:60px" title="테이블당 팀 수"> <span class="small muted">시작 테이블 · 테이블당 팀 수 (볼링장 테이블 ${maxTable()}개)</span></div></div>`;
      } else
      html += `<div class="card"><h2>${ev.name} 팀 만들기</h2><p class="muted small mb">팀 구성: ${hint} · 해당 종목에 출전 신청한 선수만 표시됩니다.</p>
        <div class="form-row"><div class="form-group"><label>지역</label><select data-change="team-region">${regionOptions(reg)}</select></div><div class="form-group"><label>팀명 (비우면 지역명+번호, 예: 서울1)</label><input type="text" id="team-name" placeholder="예: 서울1"></div><div class="form-group"><label>팀 핸디 (게임당)</label><input type="number" id="team-handicap" value="0"></div><div class="form-group"><label>총점 가감</label><input type="number" id="team-adjust" value="0"></div></div>
        <p class="muted small mb">규정 예: 베이커 여자 1명 +3, 2명 이상 +5 · 장애인 +3 · 프로 -3 (게임당, 핸디에 합산해 입력)</p>
        <div class="checkbox-grid">${cands.map(p => `<label class="checkbox-item"><input type="checkbox" class="team-cb" value="${esc(p.id)}" data-gender="${p.gender}"> ${esc(p.name)} <small>${p.gender === 'F' ? '여' : '남'}${p.handicap ? ' · 핸디 ' + p.handicap : ''}</small></label>`).join('') || '<span class="muted small">선택 가능한 선수가 없습니다.</span>'}</div>
        <div class="row mt"><button class="btn btn-small btn-primary" data-action="add-team" data-event="${event}">팀 등록</button>
        <button class="btn btn-small btn-secondary" data-action="auto-team-lanes" data-event="${event}">테이블 자동 배정</button>
        <button class="btn btn-small btn-outline" data-action="rename-teams" data-event="${event}" title="모든 팀 이름을 지역명+번호(청주1, 청주2…)로 다시 붙입니다">팀명 재생성 (지역명+번호)</button>
        <input type="number" id="team-lane-from" value="${s.tableFrom || 1}" style="width:70px" title="시작 테이블"> <input type="number" id="team-per-lane" value="${event === 'scotch' ? 2 : 1}" style="width:60px" title="테이블당 팀 수"> <span class="small muted">시작 테이블 · 테이블당 팀 수 (볼링장 테이블 ${maxTable()}개)</span></div></div>`;
    }
    const byLane = new Map(); rows.forEach(r => { const k = r.lane || '미배정'; if (!byLane.has(k)) byLane.set(k, []); byLane.get(k).push(r); });
    html += `<div class="card"><h2>${ev.name} 팀 (${rows.length}) <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#team-assign-table" data-name="${ev.name}배정">CSV</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      <div class="lane-grid mb">${[...byLane.entries()].map(([lane, list]) => laneBox(lane, list, r => `${esc(r.name)} <small class="muted">${r.memberNames.map(esc).join('·')}</small>`, 'team')).join('')}</div>
      <p class="muted small mb">테이블-순번(예: 1-1, 1-2)으로 표시됩니다. 아래 표에서 테이블·순번을 직접 고친 뒤 <b>저장</b>을 누르세요.</p>
      <div class="table-scroll"><table class="tbl" id="team-assign-table"><thead><tr><th>테이블</th><th>순번</th><th class="left">지역</th><th class="left">팀 / 선수</th><th>핸디/게임</th><th>가감</th>${isAdmin() ? '<th></th>': ''}</tr></thead><tbody>
      ${rows.map(r => `<tr>${isAdmin() ? `<td><input type="number" class="sm" data-tfield="lane" data-id="${esc(r.teamId)}" value="${esc(r.lane)}"></td><td><input type="number" class="sm" data-tfield="pos" data-id="${esc(r.teamId)}" value="${esc(r.pos)}"></td>` : `<td>${r.lane || '-'}</td><td>${r.pos || '-'}</td>`}<td class="left">${esc(r.regionName)}</td><td class="left"><b>${esc(r.name)}</b>${!r.valid ? ' <span class="badge live">인원 확인</span>': ''}<br><small class="muted">${r.members.map(m => esc(m.name) + '(' + (m.gender === 'F' ? '여' : '남') + ')').join(', ')}</small></td>${isAdmin() ? `<td><input type="number" class="sm" data-tfield="handicap" data-id="${esc(r.teamId)}" value="${esc(r.handicap)}"></td><td><input type="number" class="sm" data-tfield="adjust" data-id="${esc(r.teamId)}" value="${esc(r.adjust || 0)}"></td>` : `<td>${r.handicap}</td><td>${r.adjust || '-'}</td>`}${isAdmin() ? `<td><button class="btn btn-xs btn-danger" data-action="del-team" data-id="${esc(r.teamId)}">삭제</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="empty">등록된 팀이 없습니다.</td></tr>'}
      </tbody></table></div>${isAdmin() ? `<div class="mt">${saveBar()}</div>` : ''}</div>`;
    return html;
  }

  // ----- 개인전 -----
  function renderIndividual() {
    const s = S(); const d = state.data; const res = results(); const n = s.games.individual;
    const items = [['M', '남자'], ['F', '여자'], ['all', '전체']].concat(s.groups.map(g => ['g:' + g.id, g.name]));
    if (isAdmin()) items.push(['score', '점수 입력']);
    if (!items.some(i => i[0] === state.indSub)) state.indSub = 'M';
    let html = subtabs(items, state.indSub, 'ind-sub', 'sub');
    if (state.indSub === 'score') return html + renderIndividualScore();
    const label = items.find(i => i[0] === state.indSub)[1];
    let rows;
    if (state.indSub === 'M') rows = res.male; else if (state.indSub === 'F') rows = res.female;
    else if (state.indSub === 'all') rows = Ranking.individualRanking(res.playerRows);
    else { const gid = state.indSub.slice(2); rows = Ranking.individualRanking(res.playerRows, r => r.group === gid); }
    const isGender = state.indSub === 'M' || state.indSub === 'F';
    const gPts = state.indSub === 'F' ? s.points.individualF : s.points.individualM;
    html += `<p class="muted small mb">${s.status === 'final' ? '<span class="status-final">확정된 결과</span>': '실시간 집계'} · 순위 기준: ${s.basis === 'scratch' ? '총핀' : '핸디 포함 총점'}${s.scoresIncludeHandicap.individual ? ' · 입력 점수에 핸디 포함(게임 점수는 출력값, 총핀는 핸디 제외)' : ''} · 동점: 총핀 → 편차(하이−로우) 적은 순 → 연장자${isGender ? ` · 지역 포인트: 지역당 최상위 1명, 상위 ${gPts.length}개 지역 (${gPts.join('/')})` : ''}</p>`;
    html += `<div class="card"><h2>개인전 ${esc(label)} <span class="muted small">${rows.length}명</span> <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#ind-table" data-name="개인전${esc(label)}">CSV</button><button class="btn btn-xs btn-outline" data-action="img" data-sel="#ind-table" data-name="개인전${esc(label)}">이미지</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      <div class="table-scroll"><table class="tbl" id="ind-table"><thead><tr><th>순위</th><th class="left">이름</th><th class="left">지역</th><th>조</th><th>핸디/G</th>${gameHeads(n)}<th>총핀</th><th>보너스·가감</th><th>총점</th><th>하이/로우</th><th>편차</th>${isGender ? '<th>포인트</th>': ''}</tr></thead><tbody>
      ${rows.map(r => `<tr class="rank-${r.rank}"><td>${medal(r.rank)}</td><td class="left"><b>${esc(r.name)}</b>${r.isRep ? ' <span class="badge rep-badge">대표</span>': ''}${!isGender && r.gender === 'F' ? ' <span class="badge gender-F">여</span>': ''}</td><td class="left">${esc(r.regionName)}</td><td>${esc(groupName(r.group))}</td><td>${r.handicap}</td>${gamesOf(r, n)}<td>${r.scratch}</td><td>${r.onceTotal ? (r.onceTotal > 0 ? '+' : '') + r.onceTotal : '-'}</td><td class="strong">${r.total}</td><td>${r.gamesPlayed ? `${r.high}/${r.low}` : '-'}</td><td>${r.gamesPlayed ? r.spread : '-'}</td>${isGender ? `<td class="pts">${r.pts || ''}</td>` : ''}</tr>`).join('') || `<tr><td colspan="${n + 12}" class="empty">데이터 없음</td></tr>`}
      </tbody></table></div></div>`;
    return html;
  }

  function renderIndividualScore() {
    const s = S(); const d = state.data; const n = s.games.individual; const res = results();
    const gid = state.scoreGroup || s.groups[0].id;
    const list = d.players.filter(p => p.group === gid);
    const rows = Ranking.playerRows(list, d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || num(a.pos, 99) - num(b.pos, 99) || a.name.localeCompare(b.name, 'ko'));
    const done = rows.filter(r => r.gamesPlayed === n).length;
    const mini = (title, list2, pts) => `<div class="card"><h2>실시간 집계 · ${title}</h2><div class="table-scroll"><table class="tbl"><thead><tr><th>순위</th><th class="left">이름</th><th class="left">지역</th><th>조</th><th>총점</th><th>포인트</th></tr></thead><tbody>
      ${list2.slice(0, 5).map(r => `<tr class="rank-${r.rank}"><td>${medal(r.rank)}</td><td class="left"><b>${esc(r.name)}</b></td><td class="left">${esc(r.regionName)}</td><td>${esc(groupName(r.group))}</td><td class="strong">${r.score}</td><td>${r.pts || ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">아직 점수가 없습니다.</td></tr>'}</tbody></table></div></div>`;
    return `<div class="card"><h2><span class="row">${esc(groupName(gid))} 점수 입력 <span class="muted" style="color:var(--text-3);font-weight:500">완료 ${done}/${rows.length}명</span></span><span class="row"><select data-change="score-group" style="width:auto">${groupOptions(gid)}</select></span></h2>
      <p class="muted small mb">${s.scoresIncludeHandicap.individual ? '<span class="badge live">입력 점수 = 핸디 포함</span> 볼링장 출력값을 그대로 입력하세요. 총점 = 입력 합계 + 보너스·가감, 합계(총핀)는 핸디를 뺀 값입니다.' : '<span class="badge">입력 점수 = 총핀</span> 총점 = 합계 + 핸디×게임수 + 보너스·가감(총점 1회).'} 점수를 모두 입력한 뒤 <b>저장</b> 버튼을 누르세요.</p>
      <div class="table-scroll"><table class="tbl"><thead><tr><th>테이블</th><th class="left">이름</th><th class="left">지역</th><th>핸디/G</th><th>보너스·가감</th>${gameHeads(n)}<th>합계</th><th>총점</th></tr></thead><tbody>
      ${rows.map(r => `<tr data-row="${esc(r.playerId)}"><td><b>${tablePos(r)}</b></td><td class="left"><b>${esc(r.name)}</b>${r.gender === 'F' ? ' <span class="badge gender-F">여</span>' : ''}</td><td class="left small">${esc(r.regionName)}</td><td>${r.handicap}</td><td class="muted">${onceText(playerById(r.playerId))}</td>${r.games.map((g, i) => `<td><input type="number" min="0" max="300" inputmode="numeric" data-pscore="${esc(r.playerId)}" data-g="${i}" value="${g == null ? '' : g}" aria-label="${esc(r.name)} ${i + 1}게임"></td>`).join('')}<td class="c-scratch"><span>${r.scratch}</span></td><td class="c-total strong"><span>${r.total}</span></td></tr>`).join('') || `<tr><td colspan="${n + 7}" class="empty">이 조에 선수가 없습니다. 배정 탭에서 조를 편성하세요.</td></tr>`}
      </tbody></table></div><div class="mt">${saveBar()}</div></div>` + mini('개인전 남자', res.male.filter(r => r.gamesPlayed), s.points.individualM) + mini('개인전 여자', res.female.filter(r => r.gamesPlayed), s.points.individualF) + renderScoreImport('individual', gid);
  }

  // ----- 팀 종목 -----
  function renderTeamEvent(event) {
    const s = S(); const d = state.data; const ev = EV[event]; const n = s.games[event]; const res = results();
    const items = [['rank', '순위']]; if (isAdmin()) items.push(['score', '점수 입력']);
    const cur = state.teamSub[event] || 'rank';
    let html = subtabs(items, cur, 'team-sub', 'sub');
    const ranked = res[event];
    const pts = s.points[event];
    if (cur === 'score') {
      const rows = Ranking.teamRows(d.teams, event, res.playerRows, d.regions, s).sort((a, b) => num(a.lane, 999) - num(b.lane, 999) || a.regionName.localeCompare(b.regionName, 'ko'));
      const done = rows.filter(r => r.gamesPlayed === n).length;
      return html + `<div class="card"><h2>${ev.name} 점수 입력 <span class="muted" style="color:var(--text-3);font-weight:500">완료 ${done}/${rows.length}팀</span></h2><p class="muted small mb">${s.scoresIncludeHandicap[event] ? '<span class="badge live">입력 점수 = 핸디 포함</span> 볼링장 출력값을 그대로 입력하세요(핸디 재적용 없음).' : '<span class="badge">입력 점수 = 총핀</span> 총점 = 합계 + 팀 핸디×게임수 + 가감.'} 팀 핸디는 배정 탭에서 팀별로 입력합니다. 점수를 모두 입력한 뒤 <b>저장</b>을 누르세요.</p>
        <div class="table-scroll"><table class="tbl"><thead><tr><th>테이블</th><th class="left">지역</th><th class="left">팀</th><th>핸디</th>${gameHeads(n)}<th>합계</th><th>총점</th></tr></thead><tbody>
        ${rows.map(r => `<tr data-row="${esc(r.teamId)}"><td>${r.lane || '-'}</td><td class="left">${esc(r.regionName)}</td><td class="left"><b>${esc(r.name)}</b></td><td>${r.handicap}</td>${r.games.map((g, i) => `<td><input type="number" min="0" max="300" inputmode="numeric" data-tscore="${esc(r.teamId)}" data-g="${i}" value="${g == null ? '' : g}"></td>`).join('')}<td class="c-scratch"><span>${r.scratch}</span></td><td class="c-total strong"><span>${r.total}</span></td></tr>`).join('') || `<tr><td colspan="${n + 6}" class="empty">팀이 없습니다. 배정 탭에서 팀을 만드세요.</td></tr>`}
        </tbody></table></div><div class="mt">${saveBar()}</div></div>` + renderScoreImport(event);
    }
    html += `<p class="muted small mb">${s.status === 'final' ? '<span class="status-final">확정된 결과</span>': '실시간 집계'} · ${ev.name} ${n}게임 · 동점: 총핀 → 하이 → 로우${pts ? ` · 지역 포인트: 지역당 최상위 1팀, 상위 ${pts.length}개 지역 (${pts.join('/')})` : ''}</p>`;
    html += `<div class="card"><h2>${ev.name} 순위 <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#team-table" data-name="${ev.name}">CSV</button><button class="btn btn-xs btn-outline" data-action="img" data-sel="#team-table" data-name="${ev.name}">이미지</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      <div class="table-scroll"><table class="tbl" id="team-table"><thead><tr><th>순위</th><th class="left">지역</th><th class="left">팀 / 선수</th><th>테이블</th><th>핸디</th>${gameHeads(n)}<th>총핀</th><th>총점</th><th>포인트</th></tr></thead><tbody>
      ${ranked.map(r => `<tr class="rank-${r.rank}"><td>${r.isGuest ? '<span class="badge guest-badge">게스트</span>' : medal(r.rank)}</td><td class="left">${esc(r.regionName)}</td><td class="left"><b>${esc(r.name)}</b><br><small class="muted">${r.memberNames.map(esc).join(', ')}</small></td><td>${r.lane || '-'}</td><td>${r.handicap}</td>${gamesOf(r, n)}<td>${r.scratch}</td><td class="strong">${r.total}</td><td class="pts">${r.pts || ''}</td></tr>`).join('') || `<tr><td colspan="${n + 9}" class="empty">등록된 팀이 없습니다.</td></tr>`}
      </tbody></table></div></div>`;
    return html;
  }

  // ----- 점수표 붙여넣기 입력 -----
  const IMPORT_PROMPT = n => `이 볼링 점수표 사진에서 선수별 이름과 게임 점수를 뽑아줘. 설명이나 표 없이 한 줄에 한 명씩 "이름,1게임,2게임${n >= 3 ? ',3게임' : ''}" 형식의 CSV로만 출력해. 레인 번호가 보이면 맨 앞에 "레인," 을 붙여줘. 합계·핸디·순위는 넣지 마.`;

  function importCandidates(event, gid) {
    const d = state.data; const s = S();
    if (event === 'individual') {
      const scope = state.scoreImport && state.scoreImport.scope === 'all' ? d.players : d.players.filter(p => p.group === gid);
      return scope.map(p => ({ id: p.id, names: [p.name], lane: p.lane || null, label: `${p.name} (${regionName(p.regionId)}${p.group ? ' · ' + groupName(p.group) : ''}${p.lane ? ' · ' + p.lane + '-' + (p.pos || '?') : ''})` }));
    }
    const pr = Ranking.playerRows(d.players, d.regions, s);
    return Ranking.teamRows(d.teams, event, pr, d.regions, s).map(t => ({ id: t.teamId, names: [t.name].concat(t.memberNames), lane: t.lane || null, label: `${t.name} (${t.regionName}${t.lane ? ' · ' + t.lane + '번 테이블' : ''})` }));
  }

  function renderScoreImport(event, gid) {
    const s = S(); const n = s.games[event]; const imp = state.scoreImport && state.scoreImport.event === event ? state.scoreImport : null;
    let html = `<div class="card"><h2>점수표 붙여넣기로 일괄 입력</h2>
      <p class="muted small mb">볼링장 출력물을 찍어 클로드 앱 등에 올리고 아래 요청문으로 CSV를 받은 뒤 여기에 붙여넣으세요. 한 줄에 한 ${event === 'individual' ? '명' : '팀'}: <code>이름,1게임,2게임${n >= 3 ? ',3게임' : ''}</code> (레인 번호가 앞에 있어도 됩니다. 탭·공백·슬래시 구분도 인식)</p>
      <div class="row mb"><button class="btn btn-xs btn-outline" data-action="copy-prompt" data-n="${n}">AI 요청문 복사</button><label class="btn btn-xs btn-outline" style="cursor:pointer">CSV/텍스트 파일 <input type="file" accept=".csv,.txt,text/plain,text/csv" data-change="score-import-file" style="display:none"></label>
        ${event === 'individual' ? `<select data-change="score-import-scope" style="width:auto"><option value="group" ${imp && imp.scope === 'all' ? '' : 'selected'}>현재 조에서 찾기</option><option value="all" ${imp && imp.scope === 'all' ? 'selected' : ''}>전체 선수에서 찾기</option></select>` : ''}</div>
      <textarea id="score-import-text" class="score-import-text" placeholder="이진엽,189,174,180&#10;신희남,150,160,170">${esc(imp ? imp.text : '')}</textarea>
      <div class="row mt"><button class="btn btn-small btn-primary" data-action="score-import-preview" data-event="${event}">미리보기</button>${imp && imp.rows ? '<button class="btn btn-small btn-outline" data-action="score-import-clear">지우기</button>' : ''}</div>`;
    if (imp && imp.rows) {
      const cands = importCandidates(event, gid);
      const matched = imp.rows.filter(r => r.candidateId).length;
      html += `<h3>미리보기 <span class="muted small">${imp.rows.length}줄 · 매칭 ${matched}${imp.rows.length - matched ? ` · 미매칭 ${imp.rows.length - matched}` : ''}</span></h3>
        <div class="table-scroll"><table class="tbl"><thead><tr><th class="left">읽은 이름</th><th class="left">적용 대상</th>${gameHeads(n)}<th>상태</th></tr></thead><tbody>
        ${imp.rows.map((r, i) => `<tr class="${r.candidateId ? (r.confidence < 1 ? 'imp-fuzzy' : '') : 'imp-none'}"><td class="left"><b>${esc(r.name)}</b>${r.lane != null ? ` <small class="muted">${r.lane}레인</small>` : ''}</td>
          <td class="left"><select class="sm" data-imp-row="${i}"><option value="">(건너뜀)</option>${cands.map(c => `<option value="${esc(c.id)}" ${c.id === r.candidateId ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</select></td>
          ${Array.from({ length: n }, (_, g) => `<td><input type="number" class="sm" min="0" max="300" data-imp-g="${g}" data-imp-i="${i}" value="${r.games[g] == null ? '' : r.games[g]}"></td>`).join('')}
          <td>${r.candidateId ? (r.confidence < 1 ? '<span class="badge live">확인 필요</span>' : '<span class="badge final">일치</span>') : '<span class="badge">대상 없음</span>'}</td></tr>`).join('')}
        </tbody></table></div>
        <p class="muted small mt">노란 줄은 이름이 정확히 일치하지 않아 가장 비슷한 대상을 고른 것입니다. 적용 대상을 확인하거나 바꾸세요. 비어 있는 게임 칸은 기존 값을 유지합니다.</p>
        <div class="row mt"><button class="btn btn-small btn-success" data-action="score-import-apply" data-event="${event}">${matched}${event === 'individual' ? '명' : '팀'} 점수 적용</button></div>`;
    }
    return html + '</div>';
  }

  function previewScoreImport(event, gid) {
    const s = S(); const n = s.games[event];
    const text = ($('.tab-content.active #score-import-text') || {}).value || '';
    const scope = state.scoreImport && state.scoreImport.scope || 'group';
    state.scoreImport = { event, text, scope, rows: null };
    const rows = ScoresImport.parse(text, n);
    if (!rows.length) { toast('읽을 수 있는 줄이 없습니다. "이름,점수,점수" 형식인지 확인하세요.', true); return render(); }
    state.scoreImport.rows = ScoresImport.match(rows, importCandidates(event, gid));
    render();
  }

  async function applyScoreImport(event) {
    const imp = state.scoreImport; if (!imp || !imp.rows) return;
    const s = S(); const n = s.games[event]; let count = 0;
    const used = new Set();
    imp.rows.forEach(r => {
      if (!r.candidateId || used.has(r.candidateId)) return;
      const target = event === 'individual' ? playerById(r.candidateId) : teamById(r.candidateId);
      if (!target) return;
      used.add(r.candidateId);
      target.games = target.games || []; while (target.games.length < n) target.games.push(null);
      for (let g = 0; g < n; g++) if (r.games[g] != null && r.games[g] !== '') target.games[g] = num(r.games[g]);
      markDirty(event === 'individual' ? 'player' : 'team', target.id); count++;
    });
    const ok = await run(() => flush());
    state.scoreImport = null;
    if (ok) toast(`${count}${event === 'individual' ? '명' : '팀'}의 점수를 적용하고 저장했습니다.`);
    render();
  }

  // ----- 지역 종합 -----
  function renderStandings() {
    const s = S(); const res = results(); const pr = Ranking.progress(state.data);
    const allDone = pr.individual.done === pr.individual.total && pr.scotch.done === pr.scotch.total && pr.baker.done === pr.baker.total;
    let html = '';
    if (isAdmin()) {
      html += `<div class="card"><h2>결과 관리</h2><p class="small mb">현재 ${statusBadge()} · 개인전 ${pr.individual.done}/${pr.individual.total} · 스카치 ${pr.scotch.done}/${pr.scotch.total} · 베이커 ${pr.baker.done}/${pr.baker.total}${allDone ? '' : ' · <span class="badge live">미입력 있음</span>'}</p>
        <div class="row">${s.status === 'final' ? '<button class="btn btn-small btn-outline" data-action="unfinalize">확정 해제</button>': `${s.status !== 'live' ? '<button class="btn btn-small btn-secondary" data-action="set-status" data-status="live">대회 시작 (진행중)</button>': ''}<button class="btn btn-small btn-success" data-action="finalize">최종 결과 확정</button>`}</div>
        <p class="muted small mt">확정하면 순위와 포인트가 스냅샷으로 저장되어 이후 입력이 바뀌어도 결과가 유지됩니다.</p></div>`;
    }
    html += `<p class="muted small mb">${s.status === 'final' ? '<span class="status-final">확정된 결과</span>': '실시간 집계'} · 배점: 개인전 남자 ${s.points.individualM.join('/')} · 여자 ${s.points.individualF.join('/')} · 3인조 ${s.points.reps.join('/')} · 스카치 ${s.points.scotch.join('/')} · 베이커 ${s.points.baker.join('/')}</p>`;
    html += `<div class="card"><h2>지역 종합 순위 <span class="h-actions no-print"><button class="btn btn-xs btn-outline" data-action="csv" data-sel="#stand-table" data-name="지역종합">CSV</button><button class="btn btn-xs btn-outline" data-action="img" data-sel="#stand-table" data-name="지역종합">이미지</button><button class="btn btn-xs btn-outline" data-action="print">인쇄</button></span></h2>
      ${podium(res.standings.slice(0, 3), r => r.regionName, r => r.total + '점')}
      <div class="table-scroll"><table class="tbl" id="stand-table"><thead><tr><th>순위</th><th class="left">지역</th><th>개인 남</th><th>개인 여</th><th>대표</th><th>스카치</th><th>베이커</th>${s.countTeam5 ? '<th>5인조</th>': ''}<th>합계</th></tr></thead><tbody>
      ${res.standings.map(r => `<tr class="rank-${r.rank}" data-action="toggle-region" data-id="${esc(r.regionId)}" style="cursor:pointer"><td>${medal(r.rank)}</td><td class="left"><b>${esc(r.regionName)}</b> ${state.openRegion === r.regionId ? '▾' : '▸'}</td><td>${r.male}</td><td>${r.female}</td><td>${r.reps}</td><td>${r.scotch}</td><td>${r.baker}</td><td class="pts">${r.total}</td></tr>${state.openRegion === r.regionId ? `<tr><td colspan="8" class="left detail-list">${r.details.length ? r.details.map(x => `${esc(x.event)} ${x.rank}위 ${esc(x.who)}${x.ptsRank && x.ptsRank !== x.rank ? ` (지역 기준 ${x.ptsRank}위)` : ''} → <b>${x.pts}</b>점`).join('<br>') : '획득 포인트 없음'}</td></tr>` : ''}`).join('') || '<tr><td colspan="9" class="empty">지역이 없습니다.</td></tr>'}
      </tbody></table></div><p class="muted small mt">지역을 누르면 포인트 상세가 표시됩니다.</p></div>`;
    html += `<div class="card"><h2>3인조 (지역 대표 개인전 합계) <span class="muted small">지역당 ${s.repCount}명</span></h2><div class="table-scroll"><table class="tbl"><thead><tr><th>순위</th><th class="left">지역</th><th class="left">대표 선수 (점수)</th><th>합계</th><th>포인트</th></tr></thead><tbody>
      ${res.reps.map(r => `<tr class="rank-${r.rank}"><td>${medal(r.rank)}</td><td class="left"><b>${esc(r.regionName)}</b>${r.short ? ' <span class="badge live">대표 부족</span>': ''}${r.over ? ' <span class="badge live">대표 초과</span>': ''}</td><td class="left small">${r.reps.map(x => esc(x.name) + '(' + x.score + ')').join(', ') || '-'}</td><td class="strong">${r.score}</td><td class="pts">${Ranking.pointsForRank(r.rank, s.points.reps) || ''}</td></tr>`).join('')}
      </tbody></table></div></div>`;
    return html;
  }

  // ----- 설정 -----
  function renderSettings() {
    const s = S();
    const sel = (name, cur, opts) => `<select name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<div class="card"><h2>대회 정보</h2><form data-form="save-info">
      <div class="form-row"><div class="form-group" style="flex:2"><label>대회명</label><input type="text" name="name" value="${esc(s.name)}"></div><div class="form-group"><label>주최 지역</label><select name="hostRegion">${Ranking.REGION_NAMES.map(n => `<option value="${esc(n)}" ${hostRegionName() === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div></div>
      <div class="form-row"><div class="form-group"><label>1일차</label><input type="date" name="d1" value="${esc(s.dates[0] || '')}"></div><div class="form-group"><label>2일차</label><input type="date" name="d2" value="${esc(s.dates[1] || '')}"></div><div class="form-group" style="flex:2"><label>장소</label><input type="text" name="venue" value="${esc(s.venue || '')}"></div></div>
      <div class="form-row"><div class="form-group"><label>레인 수 (테이블 = 레인 ÷ 2)</label><input type="number" name="lanes" value="${s.lanes || 20}"></div><div class="form-group"><label>시작 테이블</label><input type="number" name="tableFrom" value="${s.tableFrom || 1}"></div><div class="form-group"><label>테이블당 인원(개인전)</label><input type="number" name="perTable" value="${s.perTable || 4}"></div></div>
      <div class="form-group"><label>개인전 조 편성 · 핸디 보너스는 아침 일찍 시작하는 조 등 해당 조에만 입력 (예: 10). 총점에 한 번만 더해집니다</label>
        <div class="table-scroll"><table class="tbl" id="groups-table"><thead><tr><th>조 이름</th><th>일차</th><th>시작 시간</th><th>보너스 (총점 1회)</th><th>선수</th></tr></thead><tbody>
        ${s.groups.concat([{ id: '', name: '', day: '', time: '', bonus: 0 }]).map((g, i) => `<tr><td><input type="hidden" name="g_id" value="${esc(g.id)}"><input type="text" name="g_name" value="${esc(g.name)}" placeholder="${g.id ? '' : '새 조 (비우면 추가 안함)'}" style="width:110px"></td><td><input type="number" name="g_day" value="${esc(g.day || '')}" style="width:60px"></td><td><input type="text" name="g_time" value="${esc(g.time || '')}" placeholder="10:00" style="width:80px"></td><td><input type="number" name="g_bonus" value="${esc(g.bonus || 0)}" style="width:70px"></td><td>${g.id ? state.data.players.filter(p => p.group === g.id).length + '명' : ''}</td></tr>`).join('')}
        </tbody></table></div><p class="muted small">조 이름을 비우면 그 조는 삭제되고 소속 선수는 미편성이 됩니다.</p></div>
      <div class="form-group"><label>일정 안내 (홈 화면 표시)</label><textarea name="schedule">${esc(s.schedule || '')}</textarea></div>
      <div class="form-group"><label>경기 규정 안내 (홈 화면 표시)</label><textarea name="rulesNote" style="min-height:150px">${esc(s.rulesNote || '')}</textarea></div>
      <button class="btn btn-small btn-primary" type="submit">저장</button></form></div>
    <div class="card"><h2>경기 규정</h2><form data-form="save-rules">
      <p class="muted small mb">핸디는 선수별·팀별로 관리자가 직접 입력합니다 (선수 탭 / 배정 탭). 조별 보너스는 위 대회 정보의 조 설정에서 지정합니다.</p>
      <h3>입력 점수에 게임당 핸디 포함 여부</h3>
      <p class="muted small mb">볼링장 점수 시스템에 개인 핸디를 미리 넣어 출력하는 경우 체크하세요. 체크하면 입력한 점수를 그대로 총점에 쓰고(핸디를 다시 더하지 않음), 총핀와 동점 처리용 하이/로우 편차는 핸디를 뺀 값으로 계산합니다. 조 보너스·가감은 그대로 총점에 1회 더합니다.</p>
      <div class="row mb"><label class="checkbox-item"><input type="checkbox" name="inc_individual" ${s.scoresIncludeHandicap.individual ? 'checked' : ''}> 개인전</label><label class="checkbox-item"><input type="checkbox" name="inc_scotch" ${s.scoresIncludeHandicap.scotch ? 'checked' : ''}> 스카치</label><label class="checkbox-item"><input type="checkbox" name="inc_baker" ${s.scoresIncludeHandicap.baker ? 'checked' : ''}> 베이커</label></div>
      <h3>개인전</h3><div class="form-row"><div class="form-group"><label>게임 수</label><input type="number" name="gInd" value="${s.games.individual}"></div><div class="form-group"><label>순위 기준</label>${sel('basis', s.basis, [['total', '핸디 포함 총점'], ['scratch', '총핀']])}</div><div class="form-group"><label>지역 대표 인원</label><input type="number" name="repCount" value="${s.repCount}"></div></div>
      <h3>팀 종목</h3><div class="form-row"><div class="form-group"><label>스카치 게임</label><input type="number" name="gScotch" value="${s.games.scotch}"></div><div class="form-group"><label>베이커 게임</label><input type="number" name="gBaker" value="${s.games.baker}"></div></div>
      <h3>지역 포인트 배점 (1위부터, 쉼표 구분)</h3>
      <div class="form-row"><div class="form-group"><label>개인전 남자</label><input type="text" name="pIndM" value="${esc(s.points.individualM.join(', '))}"></div><div class="form-group"><label>개인전 여자</label><input type="text" name="pIndF" value="${esc(s.points.individualF.join(', '))}"></div><div class="form-group"><label>3인조 (지역 대표 합계)</label><input type="text" name="pReps" value="${esc(s.points.reps.join(', '))}"></div></div>
      <div class="form-row"><div class="form-group"><label>스카치 상위 팀</label><input type="text" name="pScotch" value="${esc(s.points.scotch.join(', '))}"></div><div class="form-group"><label>베이커 상위 팀</label><input type="text" name="pBaker" value="${esc(s.points.baker.join(', '))}"></div></div>
      <button class="btn btn-small btn-primary" type="submit">저장</button></form></div>
    <div class="card"><h2>관리자 PIN 변경</h2><form data-form="save-admin-pin"><div class="form-row"><div class="form-group"><input type="password" name="adminPin" inputmode="numeric" maxlength="6" placeholder="새 PIN (숫자 4~6자리)" required></div><div class="form-group" style="flex:0"><button class="btn btn-small btn-primary" type="submit">변경</button></div></div></form></div>
    <div class="card"><h2>서버 연결</h2><p class="muted small mb">현재: <b>${Store.mode() === 'remote' ? (Store.getApiUrl() === '/api' ? '서버 모드 (Netlify 저장소)' : '서버 모드 (외부 API: ' + esc(Store.getApiUrl()) + ')') : '로컬 데모 모드 (이 브라우저에만 저장)'}</b>. Netlify 배포 주소에서는 기본으로 같은 사이트의 <code>/api</code>(Netlify Functions + Blobs)를 사용합니다. Google Apps Script(gas/Code.gs)를 쓰려면 그 웹앱 URL을 넣고, 기본으로 되돌리려면 <code>/api</code>를 입력하세요.</p>
      <form data-form="set-api"><div class="form-group"><input type="text" name="url" placeholder="/api 또는 https://script.google.com/macros/s/.../exec" value="${esc(Store.getApiUrl())}"></div><div class="row"><button class="btn btn-small btn-primary" type="submit">연결 (다시 로그인)</button>${Store.mode() === 'remote' ? '<button class="btn btn-small btn-outline" type="button" data-action="test-api">연결 테스트</button>': ''}</div></form></div>
    <div class="card"><h2>백업 / 복원</h2><div class="row"><button class="btn btn-small btn-outline" data-action="export-json">JSON 내보내기</button><label class="btn btn-small btn-outline" style="cursor:pointer">JSON 가져오기 <input type="file" accept=".json,application/json" data-change="import-json" style="display:none"></label></div>
      ${Store.mode() === 'local' ? `<h3 class="mt">로컬 데모 데이터</h3><div class="row"><button class="btn btn-small btn-outline" data-action="reset-demo">데모 데이터로 초기화</button></div>` : ''}</div>
    <div class="card" style="border-color:var(--orange-input-line)"><h2>전체 초기화</h2><p class="muted small mb">지역·선수·팀·점수·확정 결과를 모두 삭제합니다. 되돌릴 수 없으니 먼저 위의 JSON 내보내기로 백업하세요. 관리자 PIN은 유지됩니다.</p>
      <div class="row"><button class="btn btn-small btn-danger" data-action="reset-all" data-keep="1">선수·팀·기록만 삭제 (대회 설정 유지)</button><button class="btn btn-small btn-danger" data-action="reset-all" data-keep="0">모든 데이터 초기화 (설정 포함)</button></div></div>`;
  }

  // ===== 저장 (자동 저장 큐) =====
  /** 입력 변경 표시 — 자동 저장하지 않고 '저장' 버튼을 눌러야 저장된다 */
  function markDirty(kind, id) {
    (kind === 'player' ? state.dirtyPlayers : state.dirtyTeams).set(id, true);
    updateSaveUI();
  }
  function updateSaveUI() {
    const n = dirtyCount();
    $$('.save-state').forEach(st => { st.textContent = n ? `저장 안 됨 · ${n}건` : '저장됨'; st.className = 'save-state ' + (n ? 'dirty' : 'saved'); });
    $$('[data-action="save-dirty"]').forEach(b => { b.disabled = !n; b.textContent = n ? `저장 (${n}건)` : '저장'; });
  }
  const saveBar = () => `<div class="row" style="justify-content:flex-end;gap:10px"><span class="save-state ${dirtyCount() ? 'dirty' : 'saved'}">${dirtyCount() ? `저장 안 됨 · ${dirtyCount()}건` : '저장됨'}</span><button class="btn btn-small btn-primary" data-action="save-dirty" ${dirtyCount() ? '' : 'disabled'}>${dirtyCount() ? `저장 (${dirtyCount()}건)` : '저장'}</button></div>`;
  async function flush() {
    const pids = [...state.dirtyPlayers.keys()], tids = [...state.dirtyTeams.keys()];
    if (!pids.length && !tids.length) return true;
    try {
      if (pids.length) { const list = pids.map(playerById).filter(Boolean); if (list.length) state.data.players = await Store.savePlayers(list); }
      if (tids.length) { const list = tids.map(teamById).filter(Boolean); if (list.length) state.data.teams = await Store.saveTeams(list); }
      state.dirtyPlayers.clear(); state.dirtyTeams.clear();
      updateSaveUI();
      return true;
    } catch (e) {
      toast('저장 실패: ' + e.message, true);
      if (!Store.isAdmin()) { applyRole(); render(); }
      return false;
    }
  }
  /** 화면 이동 전 확인: 저장 / 취소(이동 안 함) */
  async function guardDirty() {
    if (!dirtyCount()) return true;
    if (confirm(`저장하지 않은 입력이 ${dirtyCount()}건 있습니다. 저장할까요?\n(취소를 누르면 현재 화면에 머뭅니다)`)) { const ok = await flush(); if (ok) toast('저장되었습니다.'); return ok; }
    return false;
  }
  function updateRow(kind, id) {
    const s = S(); let row;
    if (kind === 'player') row = Ranking.playerRows([playerById(id)], state.data.regions, s)[0];
    else { const pr = Ranking.playerRows(state.data.players, state.data.regions, s); const t = teamById(id); row = Ranking.teamRows([t], t.event, pr, state.data.regions, s)[0]; }
    const tr = $(`tr[data-row="${CSS.escape(id)}"]`); if (!tr || !row) return;
    const sc = tr.querySelector('.c-scratch span') || tr.querySelector('.c-scratch'); const tt = tr.querySelector('.c-total span') || tr.querySelector('.c-total');
    sc.textContent = row.scratch; tt.textContent = row.total;
  }

  // ===== 이벤트 =====
  async function onClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el || e.target.closest('input,select,textarea,a,label')) return;
    const a = el.dataset.action, id = el.dataset.id; const d = state.data; const s = S();
    switch (a) {
      case 'tab': if (!(await guardDirty())) return; state.tab = el.dataset.tab; render(); return window.scrollTo(0, 0);
      case 'save-dirty': { const n = dirtyCount(); if (!n) return; const ok = await run(() => flush()); if (ok) toast(`${n}건 저장되었습니다.`); return render(); }
      case 'open-admin': return openAdminModal();
      case 'toggle-rules': state.rulesOpen = !state.rulesOpen; return render();
      case 'back-admin': state.previewPublic = false; state.tab = 'home'; applyRole(); return render();
      case 'go-score': state.tab = 'individual'; state.indSub = 'score'; render(); return window.scrollTo(0, 0);
      case 'pick-player': { const p = playerById(id); if (p) { state.searchId = p.id; state.q = p.name; } return render(); }
      case 'pub-assign-sub': state.pubAssignSub = el.dataset.sub; return render();
      case 'pick-assign': { const p = playerById(id); if (p) { state.pubAssignId = p.id; state.pubAssignQ = p.name; } return render(); }
      case 'rank-tab': state.rankTab = el.dataset.tab2; return render();
      case 'rank-gender': state.rankGender = el.dataset.g; return render();
      case 'rec-gender': state.recGender = el.dataset.g; return render();
      case 'assign-sub': if (!(await guardDirty())) return; state.assignSub = el.dataset.sub; return render();
      case 'ind-sub': if (!(await guardDirty())) return; state.indSub = el.dataset.sub; return render();
      case 'team-sub': if (!(await guardDirty())) return; state.teamSub[state.tab] = el.dataset.sub; return render();
      case 'toggle-region': state.openRegion = state.openRegion === id ? '' : id; return render();
      case 'csv': return tableCsv(el.dataset.sel, el.dataset.name);
      case 'img': return captureImage(el.dataset.sel, el.dataset.name);
      case 'xlsx-stmt': { if (!state.finance) await loadFinance(); const x = Finance.statementSheet(state); XlsxWrite.download(x.filename, [x.sheet]); return toast('엑셀 파일을 저장했습니다.'); }
      case 'print': return window.print();
      case 'print-lanes': return printLaneSheets();
      case 'copy-url': { const u = 'https://naverbowlfesta.netlify.app/'; try { await navigator.clipboard.writeText(u); toast('주소를 복사했습니다.'); } catch (e) { prompt('주소를 복사하세요', u); } return; }
      case 'print-qr': {
        const u = 'https://naverbowlfesta.netlify.app/'; const w = window.open('', '_blank'); if (!w) return toast('팝업이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.', true);
        const svg = await fetch('qr.svg').then(r => r.text()).catch(() => '');
        w.document.open(); w.document.write(`<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><title>${esc(s.name)} QR</title><style>@page{size:A4 portrait;margin:15mm} body{font-family:'Noto Sans KR','Malgun Gothic',sans-serif;text-align:center;color:#1E2537;margin:0}
          h1{font-size:30px;margin:18mm 0 4mm} .sub{font-size:16px;color:#555;margin-bottom:12mm} .qr{width:120mm;height:120mm;margin:0 auto} .qr svg{width:100%;height:100%} .url{font-size:18px;margin-top:10mm;letter-spacing:.3px} .how{font-size:14px;color:#555;margin-top:6mm;line-height:1.7}
          .toolbar{padding:10px;background:#f3f3f3;font-size:13px;text-align:left} @media print{.toolbar{display:none}}</style></head>
          <body><div class="toolbar"><button onclick="window.print()">인쇄</button> A4 세로 한 장</div><h1>${esc(s.name)}</h1><div class="sub">실시간 점수 · 레인 배정 · 순위 조회</div><div class="qr">${svg}</div><div class="url">${esc(u)}</div><div class="how">카메라로 QR을 찍으면 바로 열립니다. 로그인 없이 이름으로 검색하세요.</div></body></html>`); w.document.close(); return; }
      case 'signup-register': { const msg = await run(() => registerSignup(num(el.dataset.i))); if (msg) toast(msg); return render(); }
      case 'signup-register-all': {
        const missing = state.uploads.filter(u => u.parsed && !u.done && !(u.regionName || '').trim());
        if (missing.length) return toast(`지역명이 비어 있는 신청서가 ${missing.length}개 있습니다. 각 파일의 지역명을 입력하세요.`, true);
        const msgs = []; await run(async () => { for (let i = 0; i < state.uploads.length; i++) { const m = await registerSignup(i); if (m) msgs.push(m); } }); toast(msgs.length + '개 지역 등록 완료'); return render(); }
      case 'signup-clear': state.uploads = []; return render();
      case 'copy-prompt': { const t = IMPORT_PROMPT(num(el.dataset.n)); try { await navigator.clipboard.writeText(t); toast('요청문을 복사했습니다. AI 앱에 사진과 함께 붙여넣으세요.'); } catch (e) { prompt('아래 요청문을 복사하세요.', t); } return; }
      case 'score-import-preview': return previewScoreImport(el.dataset.event, state.scoreGroup || S().groups[0].id);
      case 'score-import-apply': return applyScoreImport(el.dataset.event);
      case 'score-import-clear': state.scoreImport = null; return render();
      case 'edit-region': state.editRegion = { ...regionById(id) }; return render();
      case 'cancel-region': state.editRegion = null; return render();
      case 'del-region': if (!confirm(`"${regionName(id)}" 지역을 삭제할까요?`)) return; await run(async () => { d.regions = await Store.deleteRegion(id); }, '삭제되었습니다.'); return render();
      case 'edit-player': state.editPlayer = { ...playerById(id) }; render(); return window.scrollTo(0, 0);
      case 'cancel-player': state.editPlayer = null; return render();
      case 'del-player': { const p = playerById(id); if (!confirm(`"${p.name}" 선수를 삭제할까요? 소속 팀에서도 제외됩니다.`)) return; await run(async () => { const r = await Store.deletePlayer(id); d.players = r.players; d.teams = r.teams; }, '삭제되었습니다.'); return render(); }
      case 'assign-reset': {
        if (!(await guardDirty())) return;
        const what = el.dataset.what || 'all';
        const desc = { groups: '모든 선수의 조 편성을 비웁니다 (조가 없어지므로 테이블·순번도 함께 비움, 팀 테이블은 유지)', lanes: '모든 선수의 테이블·순번을 비웁니다 (조 편성은 유지)', teams: '스카치·베이커 팀 테이블을 비웁니다', all: '모든 선수의 조·테이블·순번과 팀 테이블을 비웁니다' }[what];
        if (!confirm(`${desc}. 되돌리려면 먼저 "현재 배정 저장"을 해 두세요. 계속할까요?`)) return;
        await run(async () => {
          if (what === 'groups' || what === 'all') d.players = await Store.savePlayers(d.players.map(p => ({ ...p, group: '', lane: '', pos: '' })));
          else if (what === 'lanes') d.players = await Store.savePlayers(d.players.map(p => ({ ...p, lane: '', pos: '' })));
          if ((what === 'lanes' || what === 'teams' || what === 'all') && d.teams.length) d.teams = await Store.saveTeams(d.teams.map(t => ({ ...t, lane: '', pos: '' })));
        }, { groups: '조 편성을', lanes: '테이블 배정을', teams: '팀 테이블을', all: '배정을 모두' }[what] + ' 초기화했습니다.'); return render();
      }
      case 'snap-restore': {
        if (!(await guardDirty())) return;
        const snap = (s.assignSnapshots || []).find(x => x.id === el.dataset.id); if (!snap) return;
        if (!confirm(`"${snap.name}" 시점의 배정으로 되돌립니다. 지금 배정은 사라집니다. 계속할까요?`)) return;
        const pm = new Map(snap.players.map(x => [x.id, x])), tm = new Map((snap.teams || []).map(x => [x.id, x]));
        const missing = snap.players.filter(x => !playerById(x.id)).length;
        await run(async () => {
          d.players = await Store.savePlayers(d.players.map(p => { const x = pm.get(p.id); return x ? { ...p, group: x.group, lane: x.lane, pos: x.pos } : { ...p, group: '', lane: '', pos: '' }; }));
          if (d.teams.length) d.teams = await Store.saveTeams(d.teams.map(t => { const x = tm.get(t.id); return { ...t, lane: x ? x.lane : '', pos: x ? (x.pos || '') : '' }; }));
        }, `"${snap.name}" 배정으로 되돌렸습니다.${missing ? ` (저장 당시 선수 중 ${missing}명은 현재 명단에 없음)` : ''}`); return render();
      }
      case 'snap-delete': { if (!confirm('이 저장본을 삭제할까요?')) return; await run(() => saveSnapshots((s.assignSnapshots || []).filter(x => x.id !== el.dataset.id)), '삭제했습니다.'); return render(); }
      case 'auto-groups': {
        if (d.players.some(p => p.group) && !confirm('기존 조 편성을 모두 새로 배정합니다. 레인 배정도 초기화됩니다. 계속할까요?')) return;
        const g = Lanes.assignGroups(d.players.filter(p => !p.events || p.events.individual !== false), s.groups);
        const list = d.players.map(p => ({ ...p, group: g[p.id] || '', lane: '', pos: '' }));
        await run(async () => { d.players = await Store.savePlayers(list); }, '조 편성이 완료되었습니다.'); return render();
      }
      case 'auto-lanes': {
        const gid = el.dataset.group; const from = num($('#lane-from').value, 1), per = num($('#per-lane').value, 4);
        const list = d.players.filter(p => p.group === gid);
        if (!list.length) return toast('이 조에 선수가 없습니다.', true);
        const plan = planTables(from, list.length, per, '명'); if (!plan) return;
        const tables = plan.tables;
        const a2 = Lanes.assignLanes(list, tables, plan.cap);
        const upd = list.map(p => ({ ...p, lane: a2[p.id].lane, pos: a2[p.id].pos }));
        await run(async () => { d.players = await Store.savePlayers(upd); await Store.saveSettings({ tableFrom: from, perTable: per }); d.settings.tableFrom = from; d.settings.perTable = per; }, `${tables[0]}~${tables[tables.length - 1]}번 테이블(${tableLanes(tables[0]).split('·')[0]}~${2 * tables[tables.length - 1]}레인)에 배정했습니다.${plan.note}`); return render();
      }
      case 'fin-sub': state.finSub = el.dataset.sub; return render();
      case 'fin-action': { const r = await Finance.onAction(el, state, { run, toast, confirm: m => confirm(m), save: f => Store.saveFinance(f) }); if (r !== false) render(); return; }
      case 'team5-auto': {
        const missing = d.regions.filter(r => !d.teams.some(t => t.event === 'team5' && t.regionId === r.id));
        if (!missing.length) return toast('모든 지역에 5인조 팀이 있습니다.');
        await run(async () => { d.teams = await Store.saveTeams(missing.map(r => ({ event: 'team5', regionId: r.id, name: r.name, members: [], lane: '', pos: '', handicap: 0, adjust: 0, games: [] }))); }, `${missing.length}개 지역에 5인조 팀을 만들었습니다.`); return render();
      }
      case 'rename-teams': {
        const event = el.dataset.event; if (!(await guardDirty())) return;
        if (!confirm(`${EV[event].name} 모든 팀 이름을 지역명+번호(예: 청주1, 청주2)로 다시 붙일까요?`)) return;
        const d = state.data; const counter = {};
        const list = d.teams.map((t, i) => ({ t, i })).filter(x => x.t.event === event).sort((a, b) => num(a.t.lane, 999) - num(b.t.lane, 999) || a.i - b.i).map(x => x.t)
          .map(t => { counter[t.regionId] = (counter[t.regionId] || 0) + 1; return { id: t.id, name: `${regionName(t.regionId)}${counter[t.regionId]}` }; });
        const r = await run(() => Store.saveTeams(list), `${list.length}개 팀 이름을 다시 붙였습니다.`); if (r) d.teams = r; return render(); }
      case 'add-team': {
        const ev = el.dataset.event; const ids = $$('.team-cb:checked').map(c => c.value);
        const size = EV[ev].size;
        if (EV[ev].noScore ? (ids.length < 1 || ids.length > size) : ids.length !== size) return toast(EV[ev].noScore ? `${EV[ev].name}은(는) 1~${size}명을 선택합니다.` : `${EV[ev].name}은(는) ${size}명을 선택해야 합니다.`, true);
        if (ev === 'scotch') { const gs = $$('.team-cb:checked').map(c => c.dataset.gender).sort().join(''); if (gs !== 'FM') return toast('스카치는 남 1명 + 여 1명으로 구성합니다.', true); }
        const reg = $('[data-change="team-region"]').value;
        const t5 = ev === 'team5' ? d.teams.find(x => x.event === 'team5' && x.regionId === reg) : null;
        if (t5) { // 5인조는 지역별 한 팀: 선택한 선수를 기존 팀에 추가
          const members = [...new Set((t5.members || []).concat(ids))];
          if (members.length > size) return toast(`5인조는 최대 ${size}명입니다 (현재 ${(t5.members || []).length}명).`, true);
          await run(async () => { d.teams = await Store.saveTeams([{ ...t5, members }]); }, `${t5.name} 팀에 ${ids.length}명을 추가했습니다.`); return render();
        }
        const autoName = ev === 'team5' ? regionName(reg) : `${regionName(reg)}${d.teams.filter(x => x.event === ev && x.regionId === reg).length + 1}`;
        const t = { event: ev, regionId: reg, name: $('#team-name').value.trim() || autoName, members: ids, lane: '', handicap: num($('#team-handicap').value), adjust: num($('#team-adjust').value), games: Array(s.games[ev]).fill(null) };
        await run(async () => { d.teams = await Store.saveTeams([t]); }, '팀이 등록되었습니다.'); return render();
      }
      case 'del-team': { const t = teamById(id); if ((t.games || []).some(g => g != null) && !confirm('점수가 입력된 팀입니다. 삭제할까요?')) return; await run(async () => { d.teams = await Store.deleteTeam(id); }, '삭제되었습니다.'); return render(); }
      case 'auto-team-lanes': {
        const ev = el.dataset.event; const from = num($('#team-lane-from').value, 1), per = num($('#team-per-lane').value, 1);
        const ts = d.teams.filter(t => t.event === ev); if (!ts.length) return toast('팀이 없습니다.', true);
        const plan = planTables(from, ts.length, per, '팀'); if (!plan) return;
        const a2 = Lanes.assignTeamLanes(ts, plan.tables, plan.cap);
        await run(async () => { d.teams = await Store.saveTeams(ts.map(t => ({ ...t, lane: a2[t.id], pos: a2[t.id + ':pos'] || '' }))); }, `${plan.tables[0]}~${plan.tables[plan.tables.length - 1]}번 테이블에 배정했습니다.${plan.note}`); return render();
      }
      case 'set-status': await run(async () => { d.settings = { ...d.settings, ...(await Store.saveSettings({ status: el.dataset.status })) }; applyRole(); }, '상태가 변경되었습니다.'); return render();
      case 'finalize': {
        const pr = Ranking.progress(d);
        const miss = ['individual', 'scotch', 'baker'].filter(k => pr[k].done < pr[k].total).map(k => `${EV[k].name} ${pr[k].total - pr[k].done}`);
        if (miss.length && !confirm(`아직 미입력이 있습니다: ${miss.join(', ')}\n그래도 확정할까요?`)) return;
        if (!confirm('최종 결과를 확정할까요?')) return;
        const snap = Ranking.regionStandings(d);
        await run(async () => { await Store.finalize(snap); d.results = snap; d.settings.status = 'final'; applyRole(); }, '최종 결과가 확정되었습니다.'); return render();
      }
      case 'unfinalize': if (!confirm('확정을 해제하면 실시간 집계로 돌아갑니다. 계속할까요?')) return; await run(async () => { await Store.unfinalize(); d.results = null; d.settings.status = 'live'; applyRole(); }, '확정이 해제되었습니다.'); return render();
      case 'export-json': { const json = await run(() => Store.exportAll()); if (json) download(`bowlfesta-backup-${new Date().toISOString().slice(0, 10)}.json`, json, 'application/json'); return; }
      case 'reset-all': {
        const keep = el.dataset.keep === '1'; if (!(await guardDirty())) return;
        const n = state.data.players.length; const t = state.data.teams.length;
        const typed = prompt(`${keep ? '지역·선수·팀·점수·확정 결과를 모두 삭제하고 대회 설정(이름·조·포인트)은 유지합니다.' : '대회 설정을 포함한 모든 데이터를 초기화합니다.'}\n현재 선수 ${n}명, 팀 ${t}개. 되돌릴 수 없습니다.\n\n계속하려면 "초기화"라고 입력하세요.`);
        if (typed === null) return; if (typed.trim() !== '초기화') return toast('"초기화"라고 정확히 입력해야 진행됩니다.', true);
        const ok = await run(() => Store.resetAll(keep), keep ? '선수·팀·기록을 모두 삭제했습니다.' : '모든 데이터를 초기화했습니다.');
        if (ok) { state.dirtyPlayers = new Map(); state.dirtyTeams = new Map(); state.uploads = []; state.editPlayer = null; state.editRegion = null; await reload(true); applyRole(); state.tab = 'home'; render(); }
        return; }
      case 'reset-demo': if (confirm('현재 로컬 데이터를 지우고 데모 데이터로 초기화할까요?')) { Store.resetLocal(false); location.reload(); } return;
      case 'reset-empty': if (confirm('모든 지역/선수/팀 데이터를 삭제할까요? (관리자 PIN은 0000으로 초기화)')) { Store.resetLocal(true); location.reload(); } return;
      case 'test-api': await run(async () => { const r = await fetch(Store.getApiUrl() + '?action=ping'); const j = await r.json(); if (!j.ok) throw new Error(j.error || '응답 오류'); }, '서버 연결 정상'); return;
    }
  }

  async function onSubmit(e) {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    const fd = new FormData(f); const v = k => (fd.get(k) == null ? '' : String(fd.get(k)).trim()); const chk = k => fd.get(k) != null;
    const d = state.data; const s = S();
    const nums = k => v(k).split(',').map(x => num(x.trim())).filter(x => x > 0);
    switch (f.dataset.form) {
      case 'save-region': {
        const old = f.dataset.id ? regionById(f.dataset.id) : null; const newName = v('name').trim();
        const r = await run(async () => {
          d.regions = await Store.saveRegion({ id: f.dataset.id || '', name: newName, leader: v('leader'), note: v('note'), guest: chk('guest') });
          // 지역명이 바뀌면 '지역명+번호' 형태의 팀 이름도 따라 바꾼다 (예: 아르케존1 → 일산1)
          if (old && old.name && old.name !== newName) {
            const re = new RegExp('^' + old.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$');
            const list = d.teams.filter(t => t.regionId === old.id && re.test(t.name || '')).map(t => ({ id: t.id, name: t.name.replace(re, newName + '$1') }));
            if (list.length) { d.teams = await Store.saveTeams(list); toast(`팀 이름 ${list.length}개를 ${newName}1, ${newName}2… 로 바꿨습니다.`); }
          }
          return true;
        }, '저장되었습니다.');
        if (r) { state.editRegion = null; render(); } return;
      }
      case 'snap-save': {
        if (!(await guardDirty())) return;
        const snap = { id: Store.uid('snap'), name: v('name').trim() || '이름 없음', at: new Date().toISOString(), summary: assignSummary(d),
          players: d.players.map(p => ({ id: p.id, group: p.group || '', lane: p.lane === undefined ? '' : p.lane, pos: p.pos === undefined ? '' : p.pos })), teams: d.teams.map(t => ({ id: t.id, lane: t.lane || '', pos: t.pos || '' })) };
        const list = [snap].concat(s.assignSnapshots || []).slice(0, 10);
        const r = await run(() => saveSnapshots(list), `"${snap.name}" 으로 저장했습니다.`); if (r) { f.reset(); render(); } return;
      }
      case 'fin-fees': { const r = await Finance.onFeesSubmit(f, state, { run, toast, save: fin => Store.saveFinance(fin) }); if (r) render(); return; }
      case 'fin-pools': { const r = await Finance.onPoolsSubmit(f, state, { run, toast, save: fin => Store.saveFinance(fin) }); if (r) render(); return; }
      case 'fin-line': { const r = await Finance.onLineSubmit(f, state, { run, toast, save: fin => Store.saveFinance(fin) }); if (r) render(); return; }
      case 'save-player': {
        if (!v('regionId')) return toast('지역을 선택하세요.', true);
        const ex = f.dataset.id ? playerById(f.dataset.id) : null;
        const p = { ...(ex || { games: Array(s.games.individual).fill(null), lane: '', pos: '' }), id: f.dataset.id || '', name: v('name'), regionId: v('regionId'), gender: v('gender'), birthYear: v('birthYear') ? num(v('birthYear')) : '', handicap: num(v('handicap')), adjust: num(v('adjust')), group: v('group'), isRep: chk('isRep'), note: v('note'), events: { individual: chk('ev_individual'), scotch: chk('ev_scotch'), baker: chk('ev_baker'), side: chk('ev_side'), champ: chk('ev_champ') } };
        if (d.players.some(x => x.id !== p.id && x.regionId === p.regionId && x.name === p.name)) return toast('같은 지역에 동명 선수가 있습니다.', true);
        const r = await run(async () => { d.players = await Store.savePlayers([p]); return true; }, '저장되었습니다.'); if (r) { state.editPlayer = null; render(); } return;
      }
      case 'import-players': {
        const lines = v('csv').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const errors = [], list = [], newRegions = []; const hcGiven = p => p._hcGiven;
        const regionByName = name => d.regions.find(r => r.name === name) || newRegions.find(r => r.name === name);
        lines.forEach((l, i) => {
          const [name, rname, g, by, hc, evs, rep] = l.split(',').map(x => (x || '').trim());
          if (!name || !rname) { errors.push(`${i + 1}행: 이름/지역 없음`); return; }
          let region = regionByName(rname);
          if (!region) { region = { id: Store.uid('r'), name: rname, leader: '', note: '' }; newRegions.push(region); }
          const evText = evs || '개인';
          list.push({ name, regionId: region.id, gender: /^(F|여|여자)$/i.test(g) ? 'F' : 'M', birthYear: by ? num(by) : '', handicap: num(hc), _hcGiven: hc !== '' && hc != null, adjust: 0, isRep: /대표|O|o|Y|1/.test(rep || ''), group: '', lane: '', pos: '', games: Array(s.games.individual).fill(null), note: '',
            events: { individual: /개인/.test(evText) || !/스카치|베이커/.test(evText), scotch: /스카치/.test(evText), baker: /베이커/.test(evText) } });
        });
        if (errors.length && !confirm(`오류 ${errors.length}건은 건너뜁니다:\n${errors.slice(0, 5).join('\n')}\n\n${list.length}명을 가져올까요?`)) return;
        if (!list.length) return toast('가져올 선수가 없습니다.', true);
        const replace = chk('replace');
        if (replace && !confirm('기존 선수와 팀을 모두 삭제하고 새로 등록합니다. 계속할까요?')) return;
        const r = await run(async () => {
          for (const nr of newRegions) d.regions = await Store.saveRegion(nr);
          if (replace) { const res = await Store.replacePlayers(list); d.players = res.players; d.teams = res.teams; }
          else {
            const merged = list.map(p => { const ex = d.players.find(x => x.regionId === p.regionId && x.name === p.name); return ex ? { ...ex, gender: p.gender, birthYear: p.birthYear || ex.birthYear, handicap: hcGiven(p) ? p.handicap : ex.handicap, isRep: p.isRep, events: p.events } : p; });
            d.players = await Store.savePlayers(merged);
          }
          return true;
        }, `${list.length}명 처리되었습니다.` + (newRegions.length ? ` (지역 ${newRegions.length}개 추가)` : ''));
        if (r) render(); return;
      }
      case 'save-info': {
        const gIds = fd.getAll('g_id'), gNames = fd.getAll('g_name'), gDays = fd.getAll('g_day'), gTimes = fd.getAll('g_time'), gBonus = fd.getAll('g_bonus');
        const groups = gNames.map((name, i) => ({ id: String(gIds[i] || '').trim() || Store.uid('g'), name: String(name).trim(), day: num(gDays[i]) || '', time: String(gTimes[i] || '').trim(), bonus: num(gBonus[i]) })).filter(g => g.name);
        if (!groups.length) return toast('조를 1개 이상 입력하세요.', true);
        const patch = { name: v('name'), hostRegion: v('hostRegion'), dates: [v('d1'), v('d2')], venue: v('venue'), tableFrom: num(v('tableFrom'), 1), lanes: num(v('lanes'), 20), perTable: num(v('perTable'), 4), groups, schedule: v('schedule'), rulesNote: v('rulesNote') };
        const r = await run(async () => { d.settings = { ...d.settings, ...(await Store.saveSettings(patch)) }; applyRole(); return true; }, '저장되었습니다.'); if (r) render(); return;
      }
      case 'save-rules': {
        const patch = {
          games: { individual: Math.max(1, num(v('gInd'), 3)), scotch: Math.max(1, num(v('gScotch'), 2)), baker: Math.max(1, num(v('gBaker'), 2)) },
          basis: v('basis'), repCount: Math.max(1, num(v('repCount'), 3)),
          scoresIncludeHandicap: { individual: chk('inc_individual'), scotch: chk('inc_scotch'), baker: chk('inc_baker') },
          points: { individualM: nums('pIndM'), individualF: nums('pIndF'), reps: nums('pReps'), scotch: nums('pScotch'), baker: nums('pBaker') }
        };
        const r = await run(async () => { d.settings = { ...d.settings, ...(await Store.saveSettings(patch)) }; return true; }, '저장되었습니다.'); if (r) render(); return;
      }
      case 'save-admin-pin': { if (!/^\d{4,6}$/.test(v('adminPin'))) return toast('PIN은 숫자 4~6자리여야 합니다.', true); const r = await run(() => Store.saveSettings({ adminPin: v('adminPin') }), '관리자 PIN이 변경되었습니다.'); if (r) f.reset(); return; }
      case 'set-api': Store.setApiUrl(v('url')); location.reload(); return;
    }
  }

  async function onChange(e) {
    const el = e.target; const k = el.dataset.change; const d = state.data; const s = S();
    if (k === 'rank-group') { state.rankGroup = el.value; return render(); }
    if (k === 'rec-group') { state.recGroup = el.value; return render(); }
    if (k === 'fin-side-group') { state.finSideGroup = el.value; return render(); }
    if (k === 'fin-absent') { await Finance.onAbsentChange(el, state, { run, toast, save: f => Store.saveFinance(f) }); return; }
    if (k === 'fin-pay') { await Finance.onPaymentChange(el, state, { run, toast, save: f => Store.saveFinance(f) }); if (el.dataset.field === 'formTotal') render(); return; }
    if (k === 'rec-region') { state.recRegion = el.value; return render(); }
    if (k === 'players-region') { state.playersRegion = el.value; return render(); }
    if (k === 'players-gender') { state.playersGender = el.value; return render(); }
    if (k === 'team-region') { state.teamRegion = el.value; return render(); }
    if (k === 'score-group') { guardDirty().then(ok => { if (!ok) { el.value = state.scoreGroup || S().groups[0].id; return; } state.scoreGroup = el.value; if (state.scoreImport) state.scoreImport.rows = null; render(); }); return; }
    if (k === 'score-import-file') { const file = el.files[0]; el.value = ''; if (!file) return; const rd = new FileReader(); rd.onload = () => { const ta = $('.tab-content.active #score-import-text'); if (ta) ta.value = String(rd.result); }; rd.readAsText(file); return; }
    if (k === 'score-import-scope') { if (!state.scoreImport) state.scoreImport = { event: state.tab === 'individual' ? 'individual' : state.tab, text: ($('.tab-content.active #score-import-text') || {}).value || '', rows: null }; state.scoreImport.scope = el.value; if (state.scoreImport.rows) return previewScoreImport(state.scoreImport.event, state.scoreGroup || S().groups[0].id); return; }
    if (el.dataset.impRow != null) { const r = state.scoreImport && state.scoreImport.rows[num(el.dataset.impRow)]; if (r) { r.candidateId = el.value || null; r.confidence = 1; } return render(); }
    if (el.dataset.impI != null) { const r = state.scoreImport && state.scoreImport.rows[num(el.dataset.impI)]; if (r) r.games[num(el.dataset.impG)] = el.value === '' ? null : Math.max(0, Math.min(300, num(el.value))); return; }
    if (k === 'signup-files') { const files = [...el.files]; el.value = ''; return readSignupFiles(files); }
    if (el.dataset.uploadRegion != null) return; // onInput 에서 처리
    if (el.dataset.uploadGuest != null) { const u = state.uploads[num(el.dataset.uploadGuest)]; if (u) u.guest = el.checked; return; }
    if (el.dataset.uploadReplace != null) { const u = state.uploads[num(el.dataset.uploadReplace)]; if (u) u.replace = el.checked; return; }
    if (k === 'import-json') {
      const file = el.files[0]; if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => { if (!confirm('현재 데이터를 백업 파일 내용으로 덮어씁니다. 계속할까요?')) return; const r = await run(() => Store.importAll(String(reader.result)), '복원되었습니다.'); if (r) { await reload(true); applyRole(); render(); } };
      reader.readAsText(file); return;
    }
    if (el.dataset.pfield) {
      const p = playerById(el.dataset.id); if (!p) return;
      const f = el.dataset.pfield;
      p[f] = el.value === '' ? '' : (f === 'group' ? el.value : num(el.value));
      if (f === 'group') { p.lane = ''; p.pos = ''; }
      if (f === 'lane' && maxTable() && num(p.lane) > maxTable()) toast(`${p.lane}번 테이블은 볼링장 테이블 수(${maxTable()}개)를 넘습니다.`, true);
      return markDirty('player', p.id);
    }
    if (el.dataset.tfield) { const t = teamById(el.dataset.id); if (!t) return; t[el.dataset.tfield] = el.value === '' ? '' : num(el.value); if (el.dataset.tfield === 'lane' && maxTable() && num(t.lane) > maxTable()) toast(`${t.lane}번 테이블은 볼링장 테이블 수(${maxTable()}개)를 넘습니다.`, true); return markDirty('team', t.id); }
    if (el.dataset.pscore != null) {
      const p = playerById(el.dataset.pscore); if (!p) return;
      const g = num(el.dataset.g); let val = el.value === '' ? null : Math.max(0, Math.min(300, num(el.value))); if (val != null) el.value = val;
      p.games = p.games || []; while (p.games.length < s.games.individual) p.games.push(null); p.games[g] = val;
      updateRow('player', p.id); return markDirty('player', p.id);
    }
    if (el.dataset.tscore != null) {
      const t = teamById(el.dataset.tscore); if (!t) return;
      const g = num(el.dataset.g); let val = el.value === '' ? null : Math.max(0, Math.min(300, num(el.value))); if (val != null) el.value = val;
      t.games = t.games || []; while (t.games.length < s.games[t.event]) t.games.push(null); t.games[g] = val;
      updateRow('team', t.id); return markDirty('team', t.id);
    }
  }
  function debouncedRender(attr) {
    clearTimeout(state.qTimer);
    state.qTimer = setTimeout(() => { if (state.composing) { state.pendingRender = attr; return; } renderKeepingInput(attr); }, 200);
  }
  function onInput(e) {
    const el = e.target;
    if (el.dataset.input === 'pub-q') { state.q = el.value; state.searchId = ''; return debouncedRender('pub-q'); }
    if (el.dataset.input === 'pub-assign-q') { state.pubAssignQ = el.value; state.pubAssignId = ''; return debouncedRender('pub-assign-q'); }
    if (el.dataset.input === 'rank-q') { state.rankQ = el.value; return debouncedRender('rank-q'); }
    if (el.dataset.input === 'rec-q') { state.recQ = el.value; return debouncedRender('rec-q'); }
    if (el.dataset.input === 'players-q') { state.playersQ = el.value; return debouncedRender('players-q'); }
    if (el.dataset.uploadRegion != null) { const i = num(el.dataset.uploadRegion); const u = state.uploads[i]; if (!u) return; u.regionName = el.value.trim(); const ex = state.data.regions.find(r => r.name === u.regionName); u.guest = ex ? !!ex.guest : !Ranking.REGION_NAMES.includes(u.regionName); const g = $(`[data-upload-guest="${i}"]`); if (g) g.checked = u.guest; const h = $(`[data-upload-hint="${i}"]`); if (h) h.innerHTML = uploadHint(u); return; }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
