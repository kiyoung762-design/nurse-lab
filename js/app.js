/* 널스랩 NurseLab — 메인 애플리케이션 */
(function () {
  'use strict';

  const D = window.NLData;
  const DB = window.NLDB;
  const API = window.NLApi;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* =========================================================
   * 유틸
   * ========================================================= */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function parseYmd(s) { const p = String(s || '').split('-').map(Number); return new Date(p[0], (p[1] || 1) - 1, p[2] || 1); }
  function todayStr() { return ymd(new Date()); }
  function dayOfWeekKo(d) { return ['일', '월', '화', '수', '목', '금', '토'][d.getDay()]; }
  function fmtKoreanDate(s) { const d = typeof s === 'string' ? parseYmd(s) : s; return d.getMonth() + 1 + '월 ' + d.getDate() + '일 (' + dayOfWeekKo(d) + ')'; }
  function fmtClock(sec) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return pad2(h) + ':' + pad2(m) + ':' + pad2(s);
  }
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (!sec) return '0분';
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    if (h && m) return h + '시간 ' + m + '분';
    if (h) return h + '시간';
    if (!m) return Math.max(1, Math.round(sec / 60)) + '분';
    return m + '분';
  }
  function fmtNum(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function debounce(fn, ms) { let t; return function () { clearTimeout(t); const a = arguments, self = this; t = setTimeout(() => fn.apply(self, a), ms); }; }

  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
      return true;
    } catch (e) { return false; }
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function nextWednesday(from) {
    const d = from ? new Date(from.getTime()) : new Date();
    d.setHours(0, 0, 0, 0);
    const diff = (3 - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    return d;
  }
  function lastOrThisWednesday(from) {
    const d = from ? new Date(from.getTime()) : new Date();
    d.setHours(0, 0, 0, 0);
    const diff = (d.getDay() - 3 + 7) % 7;
    d.setDate(d.getDate() - diff);
    return d;
  }

  /* =========================================================
   * 상태 (localStorage)
   * ========================================================= */
  const KEY = 'nurselab.v1';
  let state = null;
  let currentNoteId = null;
  let working = { audioId: null, durationSec: 0, bookmarks: [] };
  let currentAudioUrl = null;
  let lastResults = [];
  let lastQuery = '';
  let searchSeq = 0;
  let currentProjectId = null;
  let currentChapter = 'intro';
  let currentPrompts = [];
  let libFilter = 'all';
  let matrixOpen = false;
  let currentSummary = null;

  function baseState() {
    return {
      version: 1,
      settings: { theme: 'light', semesterStart: '2026-09-01', samplesDone: false, researchMode: 'edit' },
      courses: D.DEFAULT_COURSES.slice(),
      notes: [],
      papers: [],
      projects: [],
      schedule: {}
    };
  }

  function sampleNotes() {
    const wed = lastOrThisWednesday();
    const wedStr = ymd(wed);
    const n1 = {
      id: 'sample-note-1', isSample: true,
      title: '[예시] 간호연구방법론 · 1주차 — 당뇨병 외래 환자 CGM 교육 효과 연구 설계',
      course: '간호연구방법론', date: wedStr,
      body: [
        '[1주차 수업 목표] 연구문제를 PICO로 구조화하고, 양적연구 설계의 전체 흐름을 설명할 수 있다.',
        '교수님: 간호연구는 "현장의 불편함"에서 출발해야 한다. 내분비 외래에서 매일 보는 장면 — 연속혈당측정(CGM)을 받고도 데이터를 어떻게 해석할지 몰라 불안해하는 제2형 당뇨병 환자 — 이 그대로 연구문제가 될 수 있다.',
        'PICO 예시)\nP: 제2형 당뇨병 외래 환자 (성인, 진단 1년 이상)\nI: CGM 데이터 연계 모바일 간호교육 (주 1회, 4주)\nC: 일반 외래 교육\nO: 당화혈색소(HbA1c), 자기효능감, 자기관리 행위',
        '연구 설계: 무작위 대조군 전후설계(RCT)가 이상적이나 외래 현실에서는 비동등성 대조군 사전·사후설계가 현실적이다. 표본수는 G*Power로 효과크기 d=0.5, 유의수준 α=.05, 검정력 .80 기준 그룹당 약 64명, 탈락률 20%를 고려해 각 군 80명(n=80)을 목표로 한다.',
        '통계: 사전 동질성은 t-test, χ²로 확인하고, 중재 효과는 반복측정 ANOVA 또는 ANCOVA(사전점수 통제)로 분석한다. HbA1c 변화는 p<.05 기준으로 유의성을 판정한다.',
        '과제: 다음 주 수요일까지 관심 주제로 PICO 1개를 작성해 제출. 참고문헌은 최근 5년 논문 5편 이상, APA 7판으로 정리. IRB 심의 신청서 초안도 함께 준비.'
      ].join('\n\n'),
      bookmarks: [], audioId: null, durationSec: 0,
      createdAt: Date.now() - 86400000 * 6, updatedAt: Date.now() - 86400000 * 6
    };
    const n2 = {
      id: 'sample-note-2', isSample: true,
      title: '[예시] 임상간호세미나 — 인슐린 투여 순응도와 저혈당 두려움',
      course: '임상간호세미나', date: ymd(new Date(wed.getTime() - 86400000 * 7)),
      body: [
        '주제: 인슐린 순응도(adherence) 저하의 원인과 저혈당 두려움의 관계.',
        '외래에서 인슐린 처방을 받고도 스스로 용량을 줄이거나 주사를 건너뛰는 환자가 적지 않다. 환자들은 "밖에서 저혈당이 올까 봐" 두려워한다고 말한다. 선행연구에서 저혈당 두려움 점수가 높을수록 순응도가 낮아지는 상관관계(r=-.42, p<.01)가 보고되었다.',
        '질적연구로 접근한다면 3개월 이상 인슐린을 사용하는 외래 환자 10~12명을 대상으로 심층 인터뷰(포커스그룹은 보완용)를 진행하고, 근거이론 또는 현상학적 방법으로 "두려움이 자기조절로 이어지는 과정"을 분석해볼 수 있다.',
        '세미나 토의: 외래 간호교육 시 저혈당 대처 15g 규칙과 CGM 알람 설정을 함께 교육하는 것이 순응도 개선에 도움이 될 수 있다. 교수님 피드백: 연구대상자 윤리 고려(동의서, 익명성 보장)를 서론에 명시할 것.',
        '과제: 이번 주까지 관심 현상에 대한 질적 연구문제 1개와 면담 질문 5개 초안을 정리해 세미나에서 발표.'
      ].join('\n\n'),
      bookmarks: [], audioId: null, durationSec: 0,
      createdAt: Date.now() - 86400000 * 13, updatedAt: Date.now() - 86400000 * 13
    };
    return [n1, n2];
  }

  function sampleProject() {
    return {
      id: 'sample-project-1', isSample: true,
      title: '[예시] CGM 연계 모바일 간호교육이 제2형 당뇨병 외래 환자의 자기관리에 미치는 효과',
      type: '양적연구',
      pico: {
        p: '제2형 당뇨병 외래 환자',
        i: '모바일·CGM 연계 간호교육',
        c: '일반 외래 교육',
        o: '당화혈색소(HbA1c) 및 자기효능감'
      },
      purpose: '본 연구는 연속혈당측정(CGM) 데이터를 활용한 모바일 간호교육이 제2형 당뇨병 외래 환자의 당화혈색소(HbA1c)와 자기효능감에 미치는 효과를 규명하기 위해 시도되었다.',
      hypothesis: '가설 1. 중재군은 대조군보다 중재 후 HbA1c가 유의하게 낮을 것이다.\n가설 2. 중재군은 대조군보다 자기효능감 점수가 유의하게 높을 것이다.',
      advisor: 'PICO는 명확하나 결과변수 측정 시점(중재 직후·4주·12주)을 명시하고, 사용 도구의 신뢰도를 제시할 것.',
      chapters: {
        intro: '제2형 당뇨병은 꾸준한 자기관리가 예후를 좌우하는 만성질환이다. 외래 간호사는 환자가 CGM 데이터를 해석하고 생활 속에서 활용하도록 돕는 역할을 한다. 본 연구는 CGM 데이터를 연계한 모바일 간호교육이 외래 환자의 자기관리에 미치는 효과를 확인하고자 한다.',
        lit: '',
        method: '연구 설계: 비동등성 대조군 사전·사후설계.\n연구 대상: 내분비 외래를 방문하는 제2형 당뇨병 환자 80명(중재군 40명, 대조군 40명).\n중재: CGM 데이터 연계 모바일 간호교육 4주.\n',
        result: '',
        discussion: ''
      },
      checklist: { irb1: true, irb3: true, th1: true, th2: true },
      updatedAt: Date.now() - 86400000 * 3
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object' || !Array.isArray(s.notes)) return null;
      const base = baseState();
      s.settings = Object.assign(base.settings, s.settings || {});
      s.courses = Array.isArray(s.courses) && s.courses.length ? s.courses : base.courses;
      s.papers = Array.isArray(s.papers) ? s.papers : [];
      s.projects = Array.isArray(s.projects) ? s.projects : [];
      s.schedule = s.schedule || {};
      return s;
    } catch (e) { return null; }
  }

  function saveState() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { toast('저장 공간이 부족해요. 오래된 녹음을 정리해 주세요.'); }
  }

  function initState() {
    state = loadState();
    if (!state) {
      state = baseState();
      state.notes = sampleNotes();
      state.projects = [sampleProject()];
      state.settings.samplesDone = true;
      saveState();
    }
  }

  function hasSamples() {
    return state.notes.some(n => n.isSample) || state.projects.some(p => p.isSample);
  }

  /* =========================================================
   * 테마
   * ========================================================= */
  function applyTheme() {
    const t = state.settings.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0B1220' : '#0F766E');
    $$('.theme-ico').forEach(e => { e.textContent = t === 'dark' ? '☀' : '◐'; });
  }
  function toggleTheme() {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme(); saveState();
  }

  /* =========================================================
   * 모달
   * ========================================================= */
  const modal = $('#modal');
  function openModal(title, bodyHtml) {
    $('#modalTitle').textContent = title;
    $('#modalBody').innerHTML = bodyHtml;
    modal.hidden = false;
  }
  function closeModal() { modal.hidden = true; $('#modalBody').innerHTML = ''; }
  $('#modalClose').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  function confirmModal(title, message, okLabel, danger) {
    return new Promise(resolve => {
      openModal(title, `<p class="hint" style="font-size:13.5px">${esc(message)}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
          <button class="btn ghost small-btn" type="button" id="mCancel">취소</button>
          <button class="btn ${danger ? 'danger' : 'primary'} small-btn" type="button" id="mOk">${esc(okLabel || '확인')}</button>
        </div>`);
      $('#mCancel', $('#modalBody')).onclick = () => { closeModal(); resolve(false); };
      $('#mOk', $('#modalBody')).onclick = () => { closeModal(); resolve(true); };
    });
  }

  /* =========================================================
   * 내비게이션
   * ========================================================= */
  const PAGE_TITLES = { home: '홈', record: '녹음·노트', search: '논문검색', research: '내 연구', library: '서재·백업' };
  function setTab(tab) {
    if (!PAGE_TITLES[tab]) tab = 'home';
    $$('.view').forEach(v => { v.hidden = v.dataset.view !== tab; });
    $$('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    $('#pageTitle').textContent = PAGE_TITLES[tab];
    window.scrollTo({ top: 0 });
    if (tab === 'home') renderHome();
    if (tab === 'research') renderResearch();
    if (tab === 'library') renderLibrary();
    if (tab === 'record') renderNotesList();
  }
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

  /* =========================================================
   * 홈
   * ========================================================= */
  function renderHome() {
    // D-Day
    const nw = nextWednesday();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((nw - today) / 86400000);
    $('#homeDday').textContent = days === 0 ? 'D-DAY' : 'D-' + days;
    $('#homeDdayDate').textContent = nw.getMonth() + 1 + '월 ' + nw.getDate() + '일 (' + dayOfWeekKo(nw) + ')' + (days === 0 ? ' 오늘' : days === 1 ? ' 내일' : '');
    const start = parseYmd(state.settings.semesterStart || '2026-09-01');
    const week = Math.floor(Math.round((nw - start) / 86400000) / 7) + 1;
    const term = nw.getMonth() + 1 >= 9 ? '2학기' : (nw.getMonth() + 1 >= 3 ? '1학기' : '겨울학기');
    let weekTxt;
    if (week < 1) weekTxt = '개강 전';
    else if (week > 20) weekTxt = '방학 · 다음 학기 준비';
    else weekTxt = week + '주차 수요일 수업';
    $('#homeSemester').textContent = nw.getFullYear() + '년 ' + term + ' · ' + weekTxt;

    // 샘플 배너
    $('#sampleBanner').hidden = !hasSamples();

    // 요약 통계
    const totalDur = state.notes.reduce((a, n) => a + (n.durationSec || 0), 0);
    $('#statNotes').textContent = state.notes.length + '개';
    $('#statAudio').textContent = fmtDur(totalDur);
    $('#statPapers').textContent = state.papers.length + '편';
    $('#statChars').textContent = fmtNum(totalProjectChars()) + '자';

    renderCalendar();
    renderRecentNotes();
  }

  function totalProjectChars() {
    let n = 0;
    state.projects.forEach(p => D.CHAPTERS.forEach(c => { n += ((p.chapters || {})[c.key] || '').length; }));
    return n;
  }

  // ---- 근무표 캘린더 ----
  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth(); // 0-11
  let paintType = 'clinic';

  function renderPaintChips() {
    const box = $('#paintChips');
    box.innerHTML = D.SCHEDULE_TYPES.map(t =>
      `<button class="paint-btn${paintType === t.key ? ' on' : ''}" type="button" data-paint="${t.key}"><span class="dot" style="background:${t.color}"></span>${t.label}</button>`
    ).join('') + `<button class="paint-btn${paintType === 'erase' ? ' on' : ''}" type="button" data-paint="erase">지우기</button>`;
    $$('.paint-btn', box).forEach(b => b.addEventListener('click', () => { paintType = b.dataset.paint; renderPaintChips(); }));
  }

  function schedTypeOf(date) {
    const key = ymd(date);
    if (Object.prototype.hasOwnProperty.call(state.schedule, key)) return state.schedule[key];
    if (date.getDay() === 3) return 'grad'; // 수요일은 기본 '대학원'
    return '';
  }

  function renderCalendar() {
    renderPaintChips();
    $('#calTitle').textContent = calYear + '년 ' + (calMonth + 1) + '월';
    const grid = $('#calGrid');
    const dows = ['일', '월', '화', '수', '목', '금', '토'];
    let html = dows.map((d, i) => `<div class="cal-dow${i === 0 ? ' sun' : ''}">${d}</div>`).join('');
    const first = new Date(calYear, calMonth, 1);
    const startOffset = first.getDay();
    const gridStart = new Date(calYear, calMonth, 1 - startOffset);
    const today = todayStr();
    let counts = { clinic: 0, grad: 0, off: 0, conference: 0, research: 0 };
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      const inMonth = d.getMonth() === calMonth;
      if (i >= 35 && d.getMonth() !== calMonth) continue; // 6주차가 필요 없으면 생략
      const type = schedTypeOf(d);
      if (inMonth && type && counts[type] !== undefined) counts[type]++;
      const t = type ? D.SCHEDULE_TYPES.find(x => x.key === type) : null;
      html += `<button type="button" class="cal-cell${inMonth ? '' : ' out'}${d.getDay() === 0 ? ' sun' : ''}${ymd(d) === today ? ' today' : ''}" data-date="${ymd(d)}" aria-label="${d.getMonth() + 1}월 ${d.getDate()}일${t ? ' ' + t.label : ''}">
        <span class="cal-day">${d.getDate()}</span>
        ${t ? `<span class="cal-tag" style="background:${t.color}">${t.short}</span>` : ''}
      </button>`;
    }
    grid.innerHTML = html;
    $$('.cal-cell', grid).forEach(c => c.addEventListener('click', () => {
      const dateKey = c.dataset.date;
      const d = parseYmd(dateKey);
      if (d.getMonth() !== calMonth) { calYear = d.getFullYear(); calMonth = d.getMonth(); }
      if (paintType === 'erase') delete state.schedule[dateKey];
      else state.schedule[dateKey] = paintType;
      saveState();
      renderCalendar();
      renderDdayDependent();
    }));
    // 통계: 주말 수
    let weekends = 0;
    for (let dd = 1; dd <= 31; dd++) { const d = new Date(calYear, calMonth, dd); if (d.getMonth() !== calMonth) break; if (d.getDay() === 0 || d.getDay() === 6) weekends++; }
    const flex = counts.off + counts.research + counts.conference;
    $('#calStats').textContent = `이번 달 — 외래 ${counts.clinic}일 · 대학원 ${counts.grad}일 · 연차 ${counts.off}일 · 연구/학회 ${counts.research + counts.conference}일  |  연구하기 좋은 날(주말·연차·연구) ${weekends + flex}일`;
  }
  function renderDdayDependent() { /* 캘린더 변경 시 홈 통계는 그대로 */ }

  $('#calPrev').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
  $('#calNext').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });

  function renderRecentNotes() {
    const list = state.notes.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 4);
    const box = $('#recentNotes');
    if (!list.length) { box.innerHTML = '<p class="empty">아직 수업 노트가 없어요. 수업 녹음을 시작해 보세요.</p>'; return; }
    box.innerHTML = list.map(n => noteItemHtml(n)).join('');
    $$('.note-item', box).forEach(el => el.addEventListener('click', () => openNote(el.dataset.id, true)));
  }

  function firstBodyLine(body) {
    const lines = String(body || '').split(/\r?\n/).map(s => s.replace(/^[\s•·\-–]+/, '').trim());
    const line = lines.find(s => s && !BM_LINE_RE.test(s));
    return line ? clipText(line, 130) : '';
  }

  function noteItemHtml(n) {
    const sm = summaryOf(n);
    const kws = (sm.keywords || []).slice(0, 4).map(k => k.term || k);
    const preview = sm.line || firstBodyLine(n.body);
    return `<button class="note-item" type="button" data-id="${esc(n.id)}">
      <div class="note-item-main">
        <div class="note-item-title">${esc(n.title || '제목 없는 노트')}</div>
        <div class="note-item-meta">
          ${n.isSample ? '<span class="tag-sample">예시</span>' : ''}
          <span>${esc(n.course || '과목 없음')}</span><span>·</span><span>${esc(n.date || '')}</span>
          ${n.durationSec ? `<span>·</span><span>녹음 ${fmtClock(n.durationSec)}</span>` : ''}
          ${kws.length ? `<span>·</span><span>${esc(kws.join(', '))}</span>` : ''}
        </div>
        ${preview ? `<div class="note-item-summary">${esc(preview)}</div>` : ''}
      </div>
      <div class="note-item-side">${esc(((n.body || '').length + '자'))}</div>
    </button>`;
  }

  $('#qaRecord').addEventListener('click', () => { setTab('record'); startRecording(); });
  $('#qaSearch').addEventListener('click', () => { setTab('search'); setTimeout(() => $('#searchInput').focus(), 50); });
  $('#qaResearch').addEventListener('click', () => { setTab('research'); });
  $('#recentAllBtn').addEventListener('click', () => { setTab('record'); setTimeout(() => $('#notesList').scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); });

  /* =========================================================
   * 녹음 · 받아쓰기 · 노트
   * ========================================================= */
  const recUI = {
    timer: $('#recTimer'), stateLabel: $('#recStateLabel'), wave: $('#recWave'),
    startBtn: $('#recStartBtn'), pauseBtn: $('#recPauseBtn'), stopBtn: $('#recStopBtn'),
    bmRow: $('#bmRow'), sttStatus: $('#sttStatus')
  };
  let recState = 'idle'; // idle | recording | paused
  let mediaRecorder = null, mediaStream = null, recChunks = [];
  let recElapsed = 0, recSegStart = null, recTimerId = null;
  let audioCtx = null, analyser = null, waveRaf = null;
  let recognition = null, recogActive = false, recogBlocked = false, sttWanted = false;
  let recBaseText = '', sttFinalText = '', sttInterim = '';
  let recMime = '';

  function elapsedMs() { return recElapsed + (recSegStart ? Date.now() - recSegStart : 0); }

  function updateRecTimer() { recUI.timer.textContent = fmtClock(elapsedMs() / 1000); }

  function setRecUI(stateName) {
    recState = stateName;
    recUI.stateLabel.classList.toggle('live', stateName === 'recording');
    recUI.stateLabel.classList.toggle('paused', stateName === 'paused');
    recUI.stateLabel.textContent = stateName === 'recording' ? '녹음 중' : stateName === 'paused' ? '일시정지' : '대기 중';
    recUI.startBtn.hidden = stateName !== 'idle';
    recUI.pauseBtn.hidden = stateName === 'idle';
    recUI.stopBtn.hidden = stateName === 'idle';
    recUI.pauseBtn.textContent = stateName === 'paused' ? '재개' : '일시정지';
    recUI.bmRow.hidden = stateName === 'idle';
    $('#recEyebrow').textContent = stateName === 'idle' ? '수업 녹음' : '수업 녹음 · 받아쓰기 중';
  }

  function setSttStatus(msg, tone) {
    recUI.sttStatus.textContent = msg;
    recUI.sttStatus.style.color = tone === 'warn' ? 'var(--amber)' : tone === 'error' ? 'var(--danger)' : '';
  }

  function drawWave() {
    const c = recUI.wave, ctx = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth || 300, h = 56;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const css = getComputedStyle(document.documentElement);
    const color = (css.getPropertyValue('--teal') || '#0F766E').trim();
    if (recState === 'recording' && analyser) {
      const n = 44, data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const bw = w / n;
      for (let i = 0; i < n; i++) {
        const v = data[Math.floor(i * data.length / n * 0.55)] / 255;
        const bh = Math.max(2, v * h * 0.92);
        ctx.globalAlpha = 0.3 + v * 0.7;
        ctx.fillStyle = color;
        const x = i * bw + bw * 0.18, y = (h - bh) / 2, rw = bw * 0.64, r = Math.min(2, rw / 2);
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + rw - r, y); ctx.quadraticCurveTo(x + rw, y, x + rw, y + r); ctx.lineTo(x + rw, y + bh - r);
        ctx.quadraticCurveTo(x + rw, y + bh, x + rw - r, y + bh); ctx.lineTo(x + r, y + bh); ctx.quadraticCurveTo(x, y + bh, x, y + bh - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.strokeStyle = color; ctx.globalAlpha = 0.22; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (recState === 'recording') waveRaf = requestAnimationFrame(drawWave);
  }

  /* ---- 실시간 받아쓰기 ---- */
  function startSTT() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      recogBlocked = true;
      setSttStatus('이 브라우저는 실시간 받아쓰기를 지원하지 않아요. 녹음은 정상 동작하며, 노트에 직접 입력할 수 있어요.', 'warn');
      return;
    }
    if (recogBlocked) return;
    try {
      if (recognition) { try { recognition.onend = null; recognition.stop(); } catch (e) {} }
      recognition = new SR();
      recognition.lang = 'ko-KR';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onstart = () => { recogActive = true; setSttStatus('실시간 받아쓰기 연결됨 — 말하는 내용이 노트에 쌓입니다.'); };
      recognition.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          const txt = (r[0] && r[0].transcript || '').trim();
          if (!txt) continue;
          if (r.isFinal) sttFinalText += (sttFinalText ? ' ' : '') + txt;
          else interim += (interim ? ' ' : '') + txt;
        }
        sttInterim = interim;
        refreshRecText();
        updateSummaryButtonState();
      };
      recognition.onerror = (e) => {
        const err = e && e.error;
        if (err === 'not-allowed' || err === 'service-not-allowed') {
          recogBlocked = true; sttWanted = false;
          setSttStatus('받아쓰기 권한이 없어 실시간 받아쓰기가 꺼졌어요. 녹음은 계속되며, 노트에 직접 입력할 수 있어요.', 'warn');
        } else if (err === 'network') {
          recogBlocked = true;
          setSttStatus('받아쓰기 서버에 연결할 수 없어 꺼졌어요(오프라인일 수 있음). 녹음은 계속됩니다.', 'warn');
        } else if (err === 'no-speech' || err === 'aborted') {
          /* 자동 재시작 */
        } else {
          setSttStatus('받아쓰기 일시 중단(' + (err || '오류') + ') — 녹음은 계속됩니다.', 'warn');
        }
      };
      recognition.onend = () => {
        recogActive = false;
        if (sttWanted && recState === 'recording' && !recogBlocked) {
          setTimeout(() => { if (sttWanted && recState === 'recording') { try { recognition.start(); } catch (e) {} } }, 250);
        }
      };
      sttWanted = true;
      recognition.start();
      setSttStatus('실시간 받아쓰기 준비 중…');
    } catch (e) {
      recogBlocked = true;
      setSttStatus('실시간 받아쓰기를 시작하지 못했어요. 녹음은 정상 동작합니다.', 'warn');
    }
  }
  function stopSTT() {
    sttWanted = false;
    if (recognition) { try { recognition.onend = null; recognition.stop(); } catch (e) {} }
    recogActive = false;
  }

  function refreshRecText() {
    const add = (sttFinalText + (sttInterim ? (sttFinalText ? ' ' : '') + sttInterim : '')).trim();
    let t = recBaseText;
    if (add) t = (recBaseText ? recBaseText.replace(/\s+$/, '') + '\n' : '') + add;
    const ta = $('#noteBody');
    ta.value = t;
    ta.scrollTop = ta.scrollHeight;
    updateBodyCount();
  }
  function updateBodyCount() { $('#noteBodyCount').textContent = ($('#noteBody').value || '').length + '자'; }
  function updateSummaryButtonState() { /* 자동 요약은 저장 시 계산 */ }

  /* ---- 녹음 시작 / 일시정지 / 정지 ---- */
  async function startRecording() {
    if (recState !== 'idle') return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      toast('이 브라우저는 녹음을 지원하지 않아요. 노트에 직접 입력할 수 있어요.');
      return;
    }
    // 새 녹음은 새 노트로 (제목·과목·날짜는 유지)
    if (currentNoteId || (working.audioId && $('#noteBody').value.trim())) {
      newNoteContext(true);
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      toast('마이크 권한이 필요해요. 주소창의 마이크 아이콘에서 허용해 주세요.');
      setSttStatus('마이크 권한이 없어 녹음을 시작하지 못했어요. 노트에 직접 입력하거나 파일을 불러올 수 있어요.', 'warn');
      return;
    }
    const prefer = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    recMime = '';
    if (window.MediaRecorder.isTypeSupported) {
      for (const m of prefer) { if (MediaRecorder.isTypeSupported(m)) { recMime = m; break; } }
    }
    try {
      mediaRecorder = recMime ? new MediaRecorder(mediaStream, { mimeType: recMime }) : new MediaRecorder(mediaStream);
    } catch (e) {
      try { mediaRecorder = new MediaRecorder(mediaStream); recMime = mediaRecorder.mimeType || ''; }
      catch (e2) { toast('녹음기를 초기화하지 못했어요.'); mediaStream.getTracks().forEach(t => t.stop()); return; }
    }
    recChunks = [];
    mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) recChunks.push(e.data); };
    mediaRecorder.onstop = onRecorderStop;
    try {
      mediaRecorder.start(1000);
    } catch (e) { toast('녹음을 시작하지 못했어요.'); return; }

    // 오디오 레벨 분석
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') { try { await audioCtx.resume(); } catch (e) {} }
      const src = audioCtx.createMediaStreamSource(mediaStream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128; analyser.smoothingTimeConstant = 0.75;
      src.connect(analyser);
    } catch (e) { analyser = null; }

    recElapsed = 0; recSegStart = Date.now();
    recBaseText = ($('#noteBody').value || '');
    sttFinalText = ''; sttInterim = '';
    setRecUI('recording');
    updateRecTimer();
    clearInterval(recTimerId);
    recTimerId = setInterval(updateRecTimer, 250);
    cancelAnimationFrame(waveRaf); drawWave();
    recogBlocked = false; sttWanted = false;
    startSTT();
  }

  function pauseRecording() {
    if (recState === 'recording') {
      recElapsed += Date.now() - recSegStart; recSegStart = null;
      try { mediaRecorder.pause(); } catch (e) {}
      stopSTT();
      setRecUI('paused');
      setSttStatus('일시정지됨 — 받아쓰기도 잠시 멈췄어요. 재개를 누르면 이어집니다.');
    } else if (recState === 'paused') {
      recSegStart = Date.now();
      try { mediaRecorder.resume(); } catch (e) {}
      recBaseText = ($('#noteBody').value || '');
      sttFinalText = ''; sttInterim = '';
      recogBlocked = false;
      setRecUI('recording');
      startSTT();
    }
  }

  function stopRecording() {
    if (recState === 'idle') return;
    if (recSegStart) { recElapsed += Date.now() - recSegStart; recSegStart = null; }
    clearInterval(recTimerId);
    stopSTT();
    setRecUI('idle');
    updateRecTimer();
    try { if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop(); else onRecorderStop(); } catch (e) { onRecorderStop(); }
  }

  async function onRecorderStop() {
    const durSec = Math.round(recElapsed / 1000);
    const mime = recMime || (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
    const blob = new Blob(recChunks, { type: mime });
    recChunks = [];
    if (mediaStream) { mediaStream.getTracks().forEach(t => t.stop()); mediaStream = null; }
    if (audioCtx) { try { audioCtx.close(); } catch (e) {} audioCtx = null; }
    analyser = null;
    cancelAnimationFrame(waveRaf); drawWave();

    if (!blob.size) { setSttStatus('녹음된 소리가 없어 저장하지 않았어요.'); toast('녹음된 내용이 없어요.'); return; }
    const audioId = 'aud-' + uid();
    try {
      await DB.putAudio({ id: audioId, blob: blob, mime: mime, size: blob.size, durationSec: durSec, createdAt: Date.now() });
    } catch (e) {
      toast('녹음 저장 중 문제가 생겼어요: ' + (e && e.message || e));
      setSttStatus('오디오를 저장하지 못했어요. 노트 본문은 저장할 수 있어요.', 'error');
      return;
    }
    working.audioId = audioId; working.durationSec = durSec;
    recElapsed = 0; recSegStart = null; updateRecTimer();
    setSttStatus('녹음이 저장됐어요. 아래에서 다시 듣거나 오디오 파일로 내려받을 수 있어요.');
    currentAudioUrl = URL.createObjectURL(blob);
    showAudioPanel(audioId, durSec, currentAudioUrl);
    const ok = saveNote({ silent: true });
    // 녹음 정지 직후 본문이 있으면 주요 내용 요약을 자동 갱신
    if (ok && $('#noteBody').value.trim()) {
      const sum = extractSummary($('#noteBody').value, currentSummary);
      currentSummary = sum;
      renderSummaryPanel(sum);
      const n = state.notes.find(x => x.id === currentNoteId);
      if (n) { n.summary = sum; saveState(); renderNotesList(); renderRecentNotes(); }
    }
    if (ok) toast('녹음 저장 완료 · ' + fmtClock(durSec));
  }

  recUI.startBtn.addEventListener('click', startRecording);
  recUI.pauseBtn.addEventListener('click', pauseRecording);
  recUI.stopBtn.addEventListener('click', stopRecording);

  // 타임스탬프 북마크
  const BM_LABELS = { important: '중요', idea: '논문 아이디어', question: '질문', ref: '참고문헌' };
  const BM_ICONS = { important: '📌', idea: '💡', question: '❓', ref: '📚' };
  $$('.bm-chip').forEach(btn => btn.addEventListener('click', () => {
    if (recState === 'idle') return;
    const type = btn.dataset.bm;
    const ts = fmtClock(elapsedMs() / 1000);
    const line = `[${ts}] ${BM_ICONS[type]} ${BM_LABELS[type]}: `;
    working.bookmarks.push({ t: ts, type: type, label: BM_LABELS[type] });
    if (recState === 'recording' && (sttWanted || recogActive)) {
      sttInterim = '';
      sttFinalText += (sttFinalText ? '\n' : '') + line;
      refreshRecText();
    } else {
      const ta = $('#noteBody');
      ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + line;
      ta.scrollTop = ta.scrollHeight;
      updateBodyCount();
    }
    toast(`${BM_LABELS[type]} 북마크 · ${ts}`);
  }));

  /* ---- 노트 에디터 ---- */
  function renderCourseOptions(selected) {
    const sel = $('#noteCourse');
    sel.innerHTML = state.courses.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if (selected && state.courses.includes(selected)) sel.value = selected;
  }

  function defaultClassDate() { return ymd(lastOrThisWednesday()); }

  function newNoteContext(keepMeta) {
    currentNoteId = null;
    working = { audioId: null, durationSec: 0, bookmarks: [] };
    recBaseText = ''; sttFinalText = ''; sttInterim = '';
    if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
    $('#editorHeading').textContent = '새 수업 노트';
    if (!keepMeta) {
      $('#noteTitle').value = '';
      renderCourseOptions(state.courses[0]);
      $('#noteDate').value = defaultClassDate();
      $('#noteBody').value = '';
      working.bookmarks = [];
      recElapsed = 0; updateRecTimer();
    } else {
      $('#noteTitle').value = '';
      $('#noteBody').value = '';
    }
    $('#audioPanel').hidden = true;
    $('#audioPlayer').removeAttribute('src');
    $('#summaryPanel').hidden = true;
    currentSummary = null;
    updateBodyCount();
    $('#deleteNoteBtn').hidden = true;
  }

  function showAudioPanel(audioId, durSec, url) {
    const panel = $('#audioPanel');
    panel.hidden = false;
    $('#audioInfo').textContent = '저장된 녹음 · ' + fmtClock(durSec || 0) + (audioId ? '' : '');
    const player = $('#audioPlayer');
    if (url) player.src = url;
    panel.dataset.audioId = audioId || '';
  }

  function openNote(id, goRecord) {
    const n = state.notes.find(x => x.id === id);
    if (!n) return;
    if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
    currentNoteId = id;
    working = { audioId: n.audioId || null, durationSec: n.durationSec || 0, bookmarks: (n.bookmarks || []).slice() };
    recBaseText = ''; sttFinalText = ''; sttInterim = '';
    $('#editorHeading').textContent = '수업 노트 편집';
    $('#noteTitle').value = n.title || '';
    renderCourseOptions(n.course);
    if (n.course && !state.courses.includes(n.course)) { state.courses.push(n.course); saveState(); renderCourseOptions(n.course); }
    $('#noteDate').value = n.date || defaultClassDate();
    $('#noteBody').value = n.body || '';
    updateBodyCount();
    $('#deleteNoteBtn').hidden = false;
    recElapsed = 0; updateRecTimer();
    if (n.audioId) {
      showAudioPanel(n.audioId, n.durationSec, '');
      DB.getAudio(n.audioId).then(rec => {
        if (!rec) { $('#audioInfo').textContent = '이 브라우저에 녹음 오디오가 없어요 (다른 기기에서 복원된 노트).'; return; }
        if (currentNoteId !== id) return;
        currentAudioUrl = URL.createObjectURL(rec.blob);
        $('#audioPlayer').src = currentAudioUrl;
      }).catch(() => {});
    } else {
      $('#audioPanel').hidden = true;
      $('#audioPlayer').removeAttribute('src');
    }
    currentSummary = null;
    const sm = summaryOf(n);
    n.summary = sm;
    renderSummaryPanel(sm, n);
    if (goRecord) setTab('record');
    window.scrollTo({ top: 0 });
  }

  function updateTaskCount() {
    const tasks = (currentSummary && currentSummary.tasks) || [];
    const el = $('#sumTaskCount');
    if (!el) return;
    el.textContent = tasks.length ? tasks.filter(t => t.done).length + ' / ' + tasks.length + ' 완료' : '';
  }

  function renderSummaryPanel(sum) {
    const panel = $('#summaryPanel');
    if (!panel) return;
    if (!sum) { panel.hidden = true; currentSummary = null; return; }
    const hasAny = (sum.keySentences && sum.keySentences.length) || (sum.keywords && sum.keywords.length) ||
      (sum.stats && sum.stats.length) || (sum.tasks && sum.tasks.length) || (sum.actions && sum.actions.length);
    if (!hasAny) { panel.hidden = true; currentSummary = null; return; }
    panel.hidden = false;
    currentSummary = sum;

    // 1. 핵심 요약 (원래 순서대로 3~4줄)
    const core = sum.keySentences || [];
    $('#sumCore').innerHTML = core.length
      ? core.map(t => `<li>${esc(t)}</li>`).join('')
      : '<li class="sum-empty-item">핵심 문장을 찾지 못했어요.</li>';

    // 2. 북마크 포인트 (태그별)
    const bms = sum.bookmarks || {};
    const bmHtml = BM_ORDER.map(([key, label]) => {
      const items = bms[key] || [];
      if (!items.length) return '';
      return `<div class="bm-group"><span class="bm-tag">${esc(label)}</span><ul class="bm-items">${items.map(it =>
        `<li><span class="bm-time">[${esc(it.time)}]</span>${it.text ? esc(it.text) : '<span class="sum-empty">메모 없음</span>'}</li>`).join('')}</ul></div>`;
    }).join('');
    $('#sumBookmarks').innerHTML = bmHtml || '<p class="sum-empty">기록된 북마크가 없어요.</p>';

    // 3. 주요 개념 · 수치 (개념 칩은 논문 검색으로 연결)
    const kwBox = $('#sumKw');
    const kws = sum.keywords || [];
    kwBox.innerHTML = kws.length
      ? kws.map(k => `<button class="kw-chip" type="button" data-kw="${esc(k.term || k)}" title="PubMed·OpenAlex에서 검색">${esc(k.term || k)}</button>`).join('')
      : '';
    $$('.kw-chip', kwBox).forEach(b => b.addEventListener('click', () => {
      const term = b.dataset.kw;
      setTab('search');
      $('#searchInput').value = term;
      runSearch(term);
    }));
    const kwSet = new Set(kws.map(k => String(k.term || k).toLowerCase()));
    const stats = (sum.stats || []).filter(st => !kwSet.has(String(st).toLowerCase()));
    const statsBox = $('#sumStats');
    statsBox.hidden = !stats.length;
    statsBox.innerHTML = stats.map(st => `<span class="kw-chip stat">${esc(st)}</span>`).join('');
    if (!kws.length && !stats.length) {
      kwBox.innerHTML = '<p class="sum-empty">뽑을 개념·수치가 없어요.</p>';
    }

    // 4. 과제 · 마감 · 확인할 일 (체크 상태는 노트에 영구 저장)
    if (!Array.isArray(sum.tasks)) sum.tasks = (sum.actions || []).map(a => ({ text: String(a), done: false }));
    const tasks = sum.tasks;
    const taskBox = $('#sumTasks');
    taskBox.innerHTML = tasks.length
      ? tasks.map((t, i) => `<label class="task-item"><input type="checkbox" data-task-idx="${i}"${t.done ? ' checked' : ''}><span>${esc(t.text)}</span></label>`).join('')
      : '<p class="sum-empty">과제·확인할 일 문장이 없어요.</p>';
    updateTaskCount();
    $$('input[type="checkbox"]', taskBox).forEach(cb => cb.addEventListener('change', () => {
      const i = Number(cb.dataset.taskIdx);
      if (!currentSummary || !currentSummary.tasks || !currentSummary.tasks[i]) return;
      currentSummary.tasks[i].done = cb.checked;
      updateTaskCount();
      if (currentNoteId) {
        const n = state.notes.find(x => x.id === currentNoteId);
        if (n) { n.summary = currentSummary; saveState(); }
      }
    }));
  }

  function saveNote(opts) {
    opts = opts || {};
    const title = $('#noteTitle').value.trim();
    const course = $('#noteCourse').value || state.courses[0];
    const date = $('#noteDate').value || defaultClassDate();
    const body = $('#noteBody').value;
    if (!title && !body.trim() && !working.audioId) { if (!opts.silent) toast('제목이나 내용을 입력해 주세요.'); return false; }
    let note = currentNoteId ? state.notes.find(x => x.id === currentNoteId) : null;
    const isNew = !note;
    if (!note) note = { id: uid(), isSample: false, createdAt: Date.now() };
    note.title = title || (course + ' · ' + date + ' 수업 노트');
    note.course = course;
    note.date = date;
    note.body = body;
    note.audioId = working.audioId || null;
    note.durationSec = working.durationSec || 0;
    note.bookmarks = working.bookmarks.slice();
    note.summary = extractSummary(body, currentSummary || note.summary);
    note.updatedAt = Date.now();
    if (isNew) state.notes.unshift(note); else { /* keep position */ }
    currentNoteId = note.id;
    $('#editorHeading').textContent = '수업 노트 편집';
    $('#noteTitle').value = note.title;
    $('#deleteNoteBtn').hidden = false;
    saveState();
    renderSummaryPanel(note.summary);
    renderNotesList();
    renderRecentNotes();
    renderHomeStatsOnly();
    if (!opts.silent) toast('노트를 저장했어요');
    return true;
  }

  function renderHomeStatsOnly() {
    const totalDur = state.notes.reduce((a, n) => a + (n.durationSec || 0), 0);
    const ids = { statNotes: state.notes.length + '개', statAudio: fmtDur(totalDur), statPapers: state.papers.length + '편', statChars: fmtNum(totalProjectChars()) + '자' };
    Object.keys(ids).forEach(k => { const el = $('#' + k); if (el) el.textContent = ids[k]; });
  }

  function renderNotesList() {
    const box = $('#notesList');
    $('#notesCount').textContent = state.notes.length;
    if (!state.notes.length) { box.innerHTML = '<p class="empty">저장된 수업 문서가 없어요.</p>'; return; }
    const list = state.notes.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    box.innerHTML = list.map(n => noteItemHtml(n)).join('');
    $$('.note-item', box).forEach(el => el.addEventListener('click', () => {
      openNote(el.dataset.id, false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }));
  }

  /* ---- 로컬 요약 정리 & 키워드 추출 (원문 문장만 사용) ---- */
  const SUMMARY_HEAD_RE = /^##\s*요약\s*정리\s*$/m;
  const BM_LINE_RE = /^\[(\d{2}:\d{2}:\d{2})\]\s*(?:📌|💡|❓|📚)?\s*(중요|논문\s*아이디어|질문|참고문헌)\s*[:：-]?\s*(.*)$/;
  const BM_SCAN_SRC = '\\[(\\d{2}:\\d{2}:\\d{2})\\]\\s*(?:📌|💡|❓|📚)?\\s*(중요|논문\\s*아이디어|질문|참고문헌)\\s*[:：-]?\\s*([^\\n]*)';
  const BM_ORDER = [['important', '중요'], ['idea', '논문 아이디어'], ['question', '질문'], ['ref', '참고문헌']];
  const KEY_EMPHASIS = ['중요', '핵심', '시험', '반드시', '유의', '정리하면', '정의', '차이', '목적', '원리', '효과', '기억'];
  const KEY_MEMO_RE = /(?:이란|란)\s/;
  const ACTION_WEAK_WORDS = ['확인', '참고', 'PICO'];
  const ACTION_WEAK_RE = /(?:할\s*것|할것|하기|할\s*일|해야|하세요|하십시오|해\s*주|해주|해\s*놓|해놓|필요|바람|요망|정리|작성|예정|계획|(?:확인|참고|PICO)\s*[.!?]?$)/;
  function isTaskSentence(t) {
    const s = String(t || '');
    if (D.ACTION_WORDS.some(w => s.includes(w))) return true;
    return ACTION_WEAK_WORDS.some(w => s.includes(w)) && ACTION_WEAK_RE.test(s);
  }
  const SUMMARY_STOPWORDS = new Set(['그리고', '그러나', '하지만', '또는', '때문', '때문에', '위해', '위한', '대한', '있는', '있다', '있으며', '있고', '한다', '하였다', '하며', '이다', '아니다', '이런', '그런', '저런', '매우', '정말', '다른', '같은', '통해', '따라', '경우', '것', '수', '등', '및', '더', '잘', '많이', '가장', '이후', '이전', '때', '중', '하고', '해서', '하면', '하는', '되는', '된', '라는', '이것', '저것', '그것', '우리', '여러', '각', '다시', '먼저', '다음', '예시', '수업', '교수님', '오늘', '이번', '내용', '부분', '관련', '대해', '통한', '있는지', '없는', '갖는', '따른']);
  const SUMMARY_PARTICLE_RE = /(에서는|에서도|으로서|으로는|에게는|에게도|한테서|부터는|까지는|보다는|이라고|이라는|이라도|에서|에게|한테|부터|까지|보다|처럼|같이|으로|로써|의해|은|는|이|가|을|를|의|에|와|과|도|만|로|야|여|란)$/;

  function countMatches(text, pattern) {
    const re = new RegExp(pattern, 'gi');
    let c = 0, m;
    while ((m = re.exec(text)) !== null) { c++; if (m.index === re.lastIndex) re.lastIndex++; }
    return c;
  }

  function clipText(s, max) {
    s = String(s || '').trim();
    if (s.length <= max) return s;
    return s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }

  function findSummaryBlock(body) {
    const text = String(body || '');
    const m = SUMMARY_HEAD_RE.exec(text);
    if (!m) return null;
    const start = m.index;
    const rest = text.slice(start);
    const sep = /\n---[ \t]*(?=\n|$)/.exec(rest);
    const end = sep ? start + sep.index + sep[0].length : text.length;
    return { start: start, end: end };
  }
  function stripSummaryBlock(body) {
    const text = String(body || '');
    const blk = findSummaryBlock(text);
    if (!blk) return text;
    return (text.slice(0, blk.start) + text.slice(blk.end)).replace(/^\n+/, '');
  }
  function replaceOrPrependSummary(body, block) {
    const text = String(body || '');
    const blk = findSummaryBlock(text);
    if (blk) return (text.slice(0, blk.start) + block + text.slice(blk.end)).replace(/^\n+/, '');
    const t = text.replace(/^\n+/, '');
    return block + (t ? '\n\n' + t : '');
  }

  function bmKeyOf(label) {
    const l = String(label || '').replace(/\s+/g, '');
    if (l === '중요') return 'important';
    if (l === '논문아이디어') return 'idea';
    if (l === '질문') return 'question';
    if (l === '참고문헌') return 'ref';
    return null;
  }
  function extractBookmarks(text) {
    const out = { important: [], idea: [], question: [], ref: [] };
    const re = new RegExp(BM_SCAN_SRC, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      const key = bmKeyOf(m[2]);
      if (key) out[key].push({ time: m[1], text: String(m[3] || '').trim() });
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return out;
  }

  function normalizeStat(v) {
    return String(v || '').replace(/\s+/g, ' ')
      .replace(/\s*([<>=≤≥])\s*/g, '$1')
      .replace(/\s+%/g, '%')
      .replace(/^(HbA1c)(?:은|는|이|가|의)\s*/, '$1 ')
      .trim();
  }

  function tokenizeKo(s) {
    const raw = String(s || '').match(/[가-힣]{2,}|[A-Za-z][A-Za-z0-9+\-]{1,}/g) || [];
    const out = [];
    raw.forEach(w => {
      let t = w;
      if (/^[가-힣]+$/.test(t)) {
        const n = t.replace(SUMMARY_PARTICLE_RE, '');
        if (n.length >= 2) t = n;
      }
      t = t.toLowerCase();
      if (t.length >= 2 && !SUMMARY_STOPWORDS.has(t)) out.push(t);
    });
    return out;
  }

  function splitNoteSentences(text) {
    const out = [];
    const lines = String(text || '').split(/\r?\n/);
    let afterBookmark = false;
    lines.forEach(rawLine => {
      const line = rawLine.replace(/^[\s•·\-–]+/, '').trim();
      if (!line) { afterBookmark = false; return; }
      const bm = BM_LINE_RE.exec(line);
      if (bm) {
        const content = String(bm[3] || '').trim();
        if (content) out.push({ text: content, afterBookmark: false, bookmarkContent: true });
        afterBookmark = true;
        return;
      }
      if (/^#{1,6}\s/.test(line)) { afterBookmark = false; return; }
      const pieces = line.split(/(?<=[.!?。])\s+/);
      pieces.forEach((p, i) => {
        const s = p.trim();
        if (!s) return;
        out.push({ text: s, afterBookmark: i === 0 ? afterBookmark : false, bookmarkContent: false });
      });
      afterBookmark = false;
    });
    return out;
  }

  function pickKeySentences(cands, bookmarks) {
    if (!cands.length) return [];
    const bmTexts = [];
    if (bookmarks) Object.keys(bookmarks).forEach(k => (bookmarks[k] || []).forEach(it => {
      const t = String(it.text || '').trim();
      if (t.length >= 4) bmTexts.push(t);
    }));
    const tokLists = cands.map(c => tokenizeKo(c.text));
    const tf = {};
    tokLists.forEach(toks => toks.forEach(t => { tf[t] = (tf[t] || 0) + 1; }));
    const scored = cands.map((c, idx) => {
      let score = 0;
      const unique = Array.from(new Set(tokLists[idx]));
      let tfScore = 0;
      unique.forEach(t => { tfScore += Math.min(tf[t] || 0, 5); });
      score += Math.min(tfScore * 0.18, 4);
      let kwHits = 0;
      D.KEYWORD_DICT.forEach(([term, pat]) => {
        if (kwHits >= 4) return;
        try { if (new RegExp(pat, 'i').test(c.text)) { kwHits++; score += 1.5; } } catch (e) {}
      });
      KEY_EMPHASIS.forEach(w => { if (c.text.includes(w)) score += 1.2; });
      if (KEY_MEMO_RE.test(c.text)) score += 1.2;
      if (c.afterBookmark) score += 4;
      if (bmTexts.some(t => c.text.includes(t) || t.includes(c.text))) score += 4;
      if (isTaskSentence(c.text)) score -= 2;
      return { idx: idx, text: c.text, score: score };
    });
    const N = Math.min(4, cands.length);
    const chosen = scored.slice().sort((a, b) => b.score - a.score || a.idx - b.idx).slice(0, N);
    chosen.sort((a, b) => a.idx - b.idx);
    return chosen.map(c => clipText(c.text, 200));
  }

  function extractSummary(body, prev) {
    const text = stripSummaryBlock(body);
    const out = { keywords: [], stats: [], actions: [], tasks: [], bookmarks: { important: [], idea: [], question: [], ref: [] }, keySentences: [], line: '' };
    if (!text.trim()) return out;

    // 1) 북마크
    out.bookmarks = extractBookmarks(text);

    // 2) 핵심 요약 문장 3~4개 (원래 순서대로)
    const sentObjs = splitNoteSentences(text);
    const cands = sentObjs.filter(s => !s.bookmarkContent && s.text.length >= 8 && s.text.length <= 260);
    if (!cands.length) sentObjs.filter(s => !s.bookmarkContent && s.text.length >= 2).forEach(s => cands.push(s));
    out.keySentences = pickKeySentences(cands, out.bookmarks);
    out.line = out.keySentences.length ? clipText(out.keySentences[0], 130) : '';

    // 3) 주요 개념 (내분비·간호연구 용어)
    const counts = [];
    D.KEYWORD_DICT.forEach(([term, pat]) => {
      const c = countMatches(text, pat);
      if (c > 0) counts.push({ term: term, count: c });
    });
    counts.sort((a, b) => b.count - a.count || a.term.localeCompare(b.term, 'ko'));
    out.keywords = counts.slice(0, 10);

    // 4) 통계·수치
    const statRe = new RegExp(D.STAT_PATTERN, 'gi');
    const stats = [];
    let m;
    while ((m = statRe.exec(text)) !== null) {
      const v = normalizeStat(m[0]);
      if (v && !stats.some(s => s.toLowerCase() === v.toLowerCase())) stats.push(v);
      if (stats.length >= 12) break;
      if (m.index === statRe.lastIndex) statRe.lastIndex++;
    }
    out.stats = stats;

    // 5) 과제·마감·확인할 일 (이전 체크 상태 유지)
    const prevDone = {};
    if (prev) {
      if (Array.isArray(prev.tasks)) prev.tasks.forEach(t => {
        if (t && typeof t === 'object') prevDone[String(t.text || '').trim()] = !!t.done;
        else prevDone[String(t || '').trim()] = false;
      });
      else if (Array.isArray(prev.actions)) prev.actions.forEach(a => { prevDone[String(a).trim()] = false; });
    }
    const tasks = [];
    sentObjs.forEach(s => {
      const t = s.text.trim();
      if (t.length < 5 || t.length > 200) return;
      if (isTaskSentence(t)) {
        if (!tasks.some(x => x.text === t)) tasks.push({ text: t, done: !!prevDone[t] });
      }
    });
    out.tasks = tasks.slice(0, 8);
    out.actions = out.tasks.map(t => t.text);
    return out;
  }

  function summaryOf(n) {
    if (!n) return null;
    if (n.summary && Array.isArray(n.summary.keySentences)) return n.summary;
    return extractSummary(n.body || '', n.summary || null);
  }

  function summaryToMarkdown(sum) {
    const s = sum || {};
    const lines = ['## 요약 정리', '', '### 핵심 요약'];
    const core = s.keySentences || [];
    if (core.length) core.forEach(t => lines.push('- ' + t));
    else lines.push('- 정리된 핵심 문장이 없어요.');

    lines.push('', '### 북마크 포인트');
    const bms = s.bookmarks || {};
    let bmCount = 0;
    BM_ORDER.forEach(([key, label]) => {
      (bms[key] || []).forEach(it => {
        bmCount++;
        lines.push(`- [${label}] [${it.time}]${it.text ? ' ' + it.text : ''}`);
      });
    });
    if (!bmCount) lines.push('- 기록된 북마크가 없어요.');

    lines.push('', '### 주요 개념 · 수치');
    const kws = (s.keywords || []).map(k => k.term || k);
    const kwSet = new Set(kws.map(k => String(k).toLowerCase()));
    const stats = (s.stats || []).filter(st => !kwSet.has(String(st).toLowerCase()));
    if (kws.length) lines.push('- 개념: ' + kws.join(', '));
    if (stats.length) lines.push('- 수치: ' + stats.join(', '));
    if (!kws.length && !stats.length) lines.push('- 뽑을 개념·수치가 없어요.');

    lines.push('', '### 과제 · 마감 · 확인할 일');
    const tasks = (s.tasks && s.tasks.length) ? s.tasks : (s.actions || []).map(t => ({ text: String(t), done: false }));
    if (tasks.length) tasks.forEach(t => lines.push(`- [${t.done ? 'x' : ' '}] ${t.text}`));
    else lines.push('- 과제·확인할 일 문장이 없어요.');
    return lines.join('\n');
  }
  function summaryBlockText(sum) { return summaryToMarkdown(sum) + '\n\n---'; }

  function buildSummaryAiPrompt() {
    const title = $('#noteTitle').value.trim() || '수업 노트';
    const course = $('#noteCourse').value || '';
    const date = $('#noteDate').value || '';
    let raw = stripSummaryBlock($('#noteBody').value).trim();
    if (raw.length > 6000) raw = raw.slice(0, 6000) + '\n(이하 생략)';
    return '당신은 간호학 대학원 수업 노트를 정리해 주는 조교입니다. 아래 수업 노트 원문만 근거로 실제 간호학 대학원 강의노트 문체로 정리해 주세요.\n' +
      '문체는 간결하고 담백한 학술 문체로, 과장된 표현이나 이모지는 쓰지 마세요.\n\n' +
      '1) 핵심 정리: 수업의 주요 내용을 3~4개 불릿으로. 원문 문장을 다듬되 의미를 바꾸지 말 것.\n' +
      '2) 주요 개념·수치: 핵심 용어와 통계 수치를 원문 표기 그대로 정리.\n' +
      '3) 질문·논문 아이디어: 토론할 질문과 연구 아이디어를 원문에 근거해 2~3개.\n' +
      '4) 과제·마감·확인할 일: 할 일과 기한을 체크박스(- [ ]) 리스트로.\n\n' +
      '※ 원문에 없는 내용은 절대 지어내지 말고, 원문에 근거가 없으면 "원문에 없음"이라고 적어 주세요.\n\n' +
      `[수업 정보]\n과목: ${course || '(없음)'}\n제목: ${title}\n날짜: ${date || '(없음)'}\n\n` +
      `[수업 노트 원문]\n${raw || '(본문 없음)'}`;
  }

  /* ---- 내보내기 / 불러오기 ---- */
  function noteToMarkdown(note) {
    const rawBody = stripSummaryBlock(note.body).trim();
    const s = (note.summary && Array.isArray(note.summary.keySentences)) ? note.summary : extractSummary(rawBody, note.summary || null);
    let md = `# ${note.title || '수업 노트'}\n\n- 과목: ${note.course || ''}\n- 날짜: ${note.date || ''}\n`;
    if (note.durationSec) md += `- 녹음: ${fmtClock(note.durationSec)}\n`;
    md += '\n' + summaryToMarkdown(s) + '\n';
    if (rawBody) md += '\n## 수업 노트 원문\n\n' + rawBody + '\n';
    return md;
  }
  function noteToDocHtml(note) {
    const md = noteToMarkdown(note);
    const htmlBody = md.split('\n').map(line => {
      if (line.startsWith('# ')) return '<h1>' + esc(line.slice(2)) + '</h1>';
      if (line.startsWith('### ')) return '<h3>' + esc(line.slice(4)) + '</h3>';
      if (line.startsWith('## ')) return '<h2>' + esc(line.slice(3)) + '</h2>';
      if (/^- \[( |x|X)\] /.test(line)) return '<p style="margin:2px 0">' + (line[3].toLowerCase() === 'x' ? '☑ ' : '☐ ') + esc(line.slice(6)) + '</p>';
      if (line.startsWith('- ')) return '<p style="margin:2px 0">• ' + esc(line.slice(2)) + '</p>';
      if (line.trim() === '---') return '<hr>';
      return line.trim() ? '<p>' + esc(line) + '</p>' : '<p>&nbsp;</p>';
    }).join('\n');
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(note.title)}</title></head><body style="font-family:'Malgun Gothic',sans-serif;font-size:11pt;line-height:1.7">${htmlBody}</body></html>`;
  }
  function safeFileName(s) { return String(s || 'nurselab').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'nurselab'; }

  $('#saveNoteBtn').addEventListener('click', () => saveNote({}));
  $('#summarizeBtn').addEventListener('click', () => {
    const body = $('#noteBody').value;
    if (!stripSummaryBlock(body).trim()) { toast('노트 본문을 먼저 입력해 주세요.'); return; }
    const sum = extractSummary(body, currentSummary);
    currentSummary = sum;
    renderSummaryPanel(sum);
    if (currentNoteId) {
      const n = state.notes.find(x => x.id === currentNoteId);
      if (n) { n.summary = sum; n.updatedAt = Date.now(); saveState(); renderNotesList(); renderRecentNotes(); }
    }
    toast('주요 내용을 요약 정리했어요');
  });
  $('#sumCopyBtn').addEventListener('click', async () => {
    const sum = extractSummary($('#noteBody').value, currentSummary);
    const ok = await copyText(summaryToMarkdown(sum));
    toast(ok ? '요약 정리를 복사했어요' : '복사하지 못했어요');
  });
  $('#sumInsertBtn').addEventListener('click', () => {
    const ta = $('#noteBody');
    const body = ta.value;
    if (!stripSummaryBlock(body).trim()) { toast('노트 본문을 먼저 입력해 주세요.'); return; }
    const sum = extractSummary(body, currentSummary);
    currentSummary = sum;
    renderSummaryPanel(sum);
    ta.value = replaceOrPrependSummary(body, summaryBlockText(sum));
    updateBodyCount();
    const ok = saveNote({ silent: true });
    if (ok) toast('문서 맨 위에 요약 정리를 넣었어요');
  });
  $('#sumPromptBtn').addEventListener('click', async () => {
    if (!stripSummaryBlock($('#noteBody').value).trim()) { toast('노트 본문을 먼저 입력해 주세요.'); return; }
    const ok = await copyText(buildSummaryAiPrompt());
    toast(ok ? '외부 AI로 더 다듬기 프롬프트를 복사했어요' : '복사하지 못했어요');
  });
  $('#noteBody').addEventListener('input', updateBodyCount);
  $('#newNoteBtn').addEventListener('click', () => { newNoteContext(false); toast('새 노트를 준비했어요'); });
  $('#addCourseBtn').addEventListener('click', () => {
    const name = (window.prompt('추가할 과목 이름을 적어 주세요') || '').trim();
    if (!name) return;
    if (!state.courses.includes(name)) { state.courses.push(name); saveState(); }
    renderCourseOptions(name);
    toast('과목을 추가했어요: ' + name);
  });
  $('#exportMdBtn').addEventListener('click', () => {
    const note = collectNoteDraft(); downloadBlob(safeFileName(note.title) + '.md', new Blob([noteToMarkdown(note)], { type: 'text/markdown;charset=utf-8' })); toast('.md 파일로 저장했어요');
  });
  $('#exportDocBtn').addEventListener('click', () => {
    const note = collectNoteDraft(); downloadBlob(safeFileName(note.title) + '.doc', new Blob(['\ufeff' + noteToDocHtml(note)], { type: 'application/msword;charset=utf-8' })); toast('Word(.doc) 파일로 저장했어요');
  });
  $('#printNoteBtn').addEventListener('click', () => {
    const note = collectNoteDraft();
    const rawBody = stripSummaryBlock(note.body);
    let html = `<h1>${esc(note.title)}</h1><div class="meta">${esc(note.course)} · ${esc(note.date)}${note.durationSec ? ' · 녹음 ' + fmtClock(note.durationSec) : ''}</div><pre>${esc(rawBody)}</pre>`;
    const s = note.summary || extractSummary(rawBody);
    if (s.keywords.length) html += `<div class="meta" style="margin-top:16px">핵심 키워드: ${esc(s.keywords.map(k => k.term || k).join(', '))}</div>`;
    if (s.tasks && s.tasks.length) html += `<div class="meta">과제·확인할 일:<br>${s.tasks.map(t => (t.done ? '☑ ' : '☐ ') + esc(t.text)).join('<br>')}</div>`;
    $('#printArea').innerHTML = html;
    window.print();
  });
  function collectNoteDraft() {
    const body = $('#noteBody').value;
    return {
      title: $('#noteTitle').value.trim() || '수업 노트',
      course: $('#noteCourse').value,
      date: $('#noteDate').value,
      body: body,
      durationSec: working.durationSec || 0,
      summary: extractSummary(body, currentSummary)
    };
  }
  $('#deleteNoteBtn').addEventListener('click', async () => {
    if (!currentNoteId) return;
    const ok = await confirmModal('노트 삭제', '이 수업 노트와 연결된 녹음을 삭제할까요? 되돌릴 수 없어요.', '삭제', true);
    if (!ok) return;
    const n = state.notes.find(x => x.id === currentNoteId);
    if (n && n.audioId) { try { await DB.deleteAudio(n.audioId); } catch (e) {} }
    state.notes = state.notes.filter(x => x.id !== currentNoteId);
    saveState();
    newNoteContext(false);
    renderNotesList(); renderHomeStatsOnly();
    toast('삭제했어요');
  });
  $('#audioDownloadBtn').addEventListener('click', async () => {
    const id = $('#audioPanel').dataset.audioId;
    if (!id) return;
    try {
      const rec = await DB.getAudio(id);
      if (!rec) { toast('오디오를 찾을 수 없어요.'); return; }
      const ext = /mp4/.test(rec.mime) ? 'm4a' : /ogg/.test(rec.mime) ? 'ogg' : 'webm';
      downloadBlob(safeFileName($('#noteTitle').value) + '.' + ext, rec.blob);
      toast('오디오 파일로 저장했어요');
    } catch (e) { toast('오디오를 불러오지 못했어요.'); }
  });
  $('#audioDeleteBtn').addEventListener('click', async () => {
    const id = $('#audioPanel').dataset.audioId;
    if (!id) return;
    const ok = await confirmModal('녹음 삭제', '이 노트에 연결된 오디오만 삭제됩니다. 계속할까요?', '삭제', true);
    if (!ok) return;
    try { await DB.deleteAudio(id); } catch (e) {}
    working.audioId = null; working.durationSec = 0;
    if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
    $('#audioPanel').hidden = true; $('#audioPlayer').removeAttribute('src');
    if (currentNoteId) { const n = state.notes.find(x => x.id === currentNoteId); if (n) { n.audioId = null; n.durationSec = 0; saveState(); } }
    renderNotesList(); renderHomeStatsOnly();
    toast('녹음을 삭제했어요');
  });
  $('#importNoteFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result || '');
      if (!currentNoteId && !$('#noteTitle').value.trim()) $('#noteTitle').value = f.name.replace(/\.(txt|md|markdown)$/i, '');
      $('#noteBody').value = txt;
      updateBodyCount();
      toast('파일을 불러왔어요. 저장을 눌러 남겨 두세요.');
    };
    reader.readAsText(f, 'utf-8');
    e.target.value = '';
  });

  /* =========================================================
   * 논문 검색
   * ========================================================= */
  let searchSource = 'all';

  function renderSearchChips() {
    const box = $('#recChips');
    box.innerHTML = D.SEARCH_CHIPS.map((c, i) => `<button class="chip" type="button" data-chip="${i}">${esc(c.label)}</button>`).join('');
    $$('.chip', box).forEach(b => b.addEventListener('click', () => {
      const c = D.SEARCH_CHIPS[Number(b.dataset.chip)];
      $('#searchInput').value = c.label;
      runSearch(c.label);
    }));
  }

  function koPartOf(q) {
    const ko = (q.match(/[가-힣]+/g) || []).join(' ').trim();
    return ko || q;
  }

  function renderDbLinks(q) {
    const box = $('#dbLinks');
    if (!q) { box.innerHTML = '<span>국내 학술 DB에서도 찾아보세요 — 검색어를 입력하면 링크가 만들어집니다.</span>'; return; }
    const kq = encodeURIComponent(koPartOf(q));
    const links = [
      ['RISS', 'https://www.riss.kr/search/Search.do?isDetailSearch=N&searchGubun=true&query=' + kq],
      ['KCI', 'https://www.kci.go.kr/kciportal/ci/sereArticleSearch/ciSereArtiSearch.kci?sereArtiSearchBean.searchTerm=' + kq],
      ['DBpia', 'https://www.dbpia.co.kr/search/topSearch?searchOption=all&query=' + kq],
      ['KISS', 'https://kiss.kstudy.com/search/search_result.asp?keyWord=' + kq],
      ['ScienceON', 'https://scienceon.kisti.re.kr/srch/selectPORSrchArticle.do?query=' + kq]
    ];
    box.innerHTML = '<span>국내 학술 DB에서도 찾기</span>' + links.map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${name} ↗</a>`).join('');
  }

  // 한글 검색어를 영문 학술 쿼리로 변환
  function toEnglishQuery(q) {
    if (!/[가-힣]/.test(q)) return q;
    const keys = Object.keys(D.KO_TO_EN).sort((a, b) => b.length - a.length);
    const runs = q.match(/[가-힣]+/g) || [];
    const mapped = [];
    runs.forEach(run => {
      let i = 0;
      while (i < run.length) {
        let hit = null;
        for (const k of keys) { if (run.startsWith(k, i)) { hit = k; break; } }
        if (hit) { mapped.push(D.KO_TO_EN[hit]); i += hit.length; }
        else i++;
      }
    });
    const latin = (q.match(/[A-Za-z][A-Za-z0-9\-]*/g) || []);
    const tokens = [];
    const pushUnique = t => {
      String(t).split(/\s+/).forEach(w => {
        if (!w) return;
        if (!tokens.some(x => x.toLowerCase() === w.toLowerCase())) tokens.push(w);
      });
    };
    latin.forEach(pushUnique);
    mapped.forEach(pushUnique);
    if (!tokens.length) return q;
    return tokens.join(' ');
  }

  function fromYearOf(filter) {
    if (filter === 'all') return null;
    return String(new Date().getFullYear() - Number(filter) + 1);
  }

  async function runSearch(rawQuery) {
    const q = (rawQuery == null ? $('#searchInput').value : rawQuery).trim();
    if (!q) { toast('검색어를 입력해 주세요'); $('#searchInput').focus(); return; }
    lastQuery = q;
    const seq = ++searchSeq;
    const eng = toEnglishQuery(q);
    const opts = { source: searchSource, fromYear: fromYearOf($('#yearFilter').value), sort: $('#sortFilter').value, perSource: searchSource === 'all' ? 12 : 15 };

    renderDbLinks(q);
    const status = $('#searchStatus');
    status.innerHTML = `<b>"${esc(eng)}"</b> 검색 중…${eng !== q ? ` (입력어: ${esc(q)})` : ''}`;
    const resultsBox = $('#searchResults');
    resultsBox.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';

    let res;
    try {
      res = await API.search(eng, opts);
    } catch (e) {
      if (seq !== searchSeq) return;
      status.innerHTML = '<span style="color:var(--danger)">검색 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.</span>';
      resultsBox.innerHTML = '';
      return;
    }
    if (seq !== searchSeq) return;
    lastResults = res.items;
    renderSearchResults(res);
  }

  function renderSearchResults(res) {
    const status = $('#searchStatus');
    const box = $('#searchResults');
    const n = res.items.length;
    if (!n) {
      status.innerHTML = lastQuery ? `<b>"${esc(toEnglishQuery(lastQuery))}"</b> 검색 결과가 없어요. 다른 키워드로 검색해 보세요.` : '';
      box.innerHTML = '<p class="empty">결과가 없어요.</p>';
      return;
    }
    let txt = `<b>${n}건</b> 찾았어요`;
    if (lastQuery && toEnglishQuery(lastQuery) !== lastQuery) txt += ` · 검색어 "${esc(toEnglishQuery(lastQuery))}"`;
    if (lastQuery && lastQuery !== lastQuery) txt += '';
    if (lastQuery !== toEnglishQuery(lastQuery)) txt += ` (입력: ${esc(lastQuery)})`;
    if (res.errors && res.errors.length) txt += ` · ${esc(res.errors.join(', '))}`;
    status.innerHTML = txt;
    box.innerHTML = res.items.map((p, i) => resultCardHtml(p, i)).join('');
    $$('[data-act="abstract"]', box).forEach(b => b.addEventListener('click', () => {
      const el = b.closest('.result-card').querySelector('.result-abstract');
      const on = el.hidden; el.hidden = !on; b.textContent = on ? '초록 접기' : '초록 보기';
    }));
    $$('[data-act="save"]', box).forEach(b => b.addEventListener('click', () => savePaperFromSearch(Number(b.dataset.idx), b)));
    $$('[data-act="apa"]', box).forEach(b => b.addEventListener('click', async () => {
      const p = lastResults[Number(b.dataset.idx)];
      const ok = await copyText(API.apaReference(p));
      toast(ok ? 'APA 7판 형식으로 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-act="key"]', box).forEach(b => b.addEventListener('click', () => toggleKey(b.closest('.result-card'), b)));
    $$('[data-act="copy-key"]', box).forEach(b => b.addEventListener('click', async () => {
      const card = b.closest('.result-card');
      const p = lastResults[Number(card.dataset.idx)];
      if (!p) return;
      const ok = await copyText(NLKeys.keyCopyText(p, NLKeys.extract(p.abstract)));
      toast(ok ? '핵심 요약을 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-act="copy-ai"]', box).forEach(b => b.addEventListener('click', async () => {
      const card = b.closest('.result-card');
      const p = lastResults[Number(card.dataset.idx)];
      if (!p) return;
      const ok = await copyText(NLKeys.aiPromptText(p));
      toast(ok ? '한국어로 쉽게 풀기 프롬프트를 복사했어요' : '복사하지 못했어요');
    }));
  }

  function toggleKey(cardEl, btn) {
    if (!cardEl) return;
    const sum = cardEl.querySelector('.key-summary');
    const prev = cardEl.querySelector('.key-preview');
    if (!sum) return;
    const open = sum.hidden;
    sum.hidden = !open;
    if (prev) prev.hidden = open;
    if (btn) btn.textContent = open ? '핵심 접기' : '핵심 보기';
  }

  function keyBlockHtml(abstract) {
    const text = String(abstract || '').trim();
    if (!text) return '<div class="key-none">초록 미제공 — 원문/DOI에서 확인</div>';
    const kp = NLKeys.extract(text);
    if (!kp.parts.length) return `<div class="key-preview">${esc(text.slice(0, 200))}…</div>`;
    return `<div class="key-preview">${kp.parts[0].icon} ${esc(kp.preview)}</div>
      <div class="key-summary" hidden>${NLKeys.summaryHtml(kp)}</div>`;
  }

  function resultCardHtml(p, i) {
    const authorTxt = (p.authors || []).length > 4 ? p.authors.slice(0, 4).join(', ') + ' 외 ' + (p.authors.length - 4) + '명' : (p.authors || []).join(', ') || '저자 정보 없음';
    const saved = state.papers.some(x => x.id === p.id);
    const links = [];
    if (p.doi) links.push(`<a href="https://doi.org/${esc(p.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>`);
    if (p.links && p.links.pubmed) links.push(`<a href="${esc(p.links.pubmed)}" target="_blank" rel="noopener noreferrer">PubMed ↗</a>`);
    if (p.links && p.links.pmc) links.push(`<a href="${esc(p.links.pmc)}" target="_blank" rel="noopener noreferrer">PMC 전문 ↗</a>`);
    if (p.oaUrl) links.push(`<a href="${esc(p.oaUrl)}" target="_blank" rel="noopener noreferrer">OA PDF ↗</a>`);
    if (p.links && p.links.openalex) links.push(`<a href="${esc(p.links.openalex)}" target="_blank" rel="noopener noreferrer">OpenAlex ↗</a>`);
    const citeTxt = (typeof p.citations === 'number') ? `<span class="cites">인용 ${fmtNum(p.citations)}회</span>` : '';
    const kp = p.abstract ? NLKeys.extract(p.abstract) : null;
    return `<article class="result-card" data-pid="${esc(p.id)}" data-idx="${i}">
      <div class="result-title">${esc(p.title)}</div>
      <div class="result-meta"><span class="src">${esc(p.source)}</span>${esc(authorTxt)} · <b>${esc(p.journal || '학술지 정보 없음')}</b>${p.year ? ' · ' + esc(p.year) : ''}${citeTxt ? ' · ' + citeTxt : ''}</div>
      ${keyBlockHtml(p.abstract)}
      ${p.abstract ? `<div class="result-abstract" hidden>${esc(p.abstract)}</div>` : ''}
      <div class="result-links">${links.join('')}</div>
      <div class="result-actions">
        <button class="mini-btn${saved ? ' saved' : ''}" type="button" data-act="save" data-idx="${i}">${saved ? '★ 저장됨' : '★ 서재에 저장'}</button>
        <button class="mini-btn" type="button" data-act="apa" data-idx="${i}">APA 7판 복사</button>
        ${kp && kp.parts.length ? `<button class="mini-btn" type="button" data-act="key">핵심 보기</button>` : ''}
        ${p.abstract ? `<button class="mini-btn" type="button" data-act="abstract">초록 보기</button>` : ''}
      </div>
    </article>`;
  }

  function savePaperFromSearch(idx, btn) {
    const p = lastResults[idx];
    if (!p) return;
    if (state.papers.some(x => x.id === p.id)) { toast('이미 서재에 저장된 논문이에요'); return; }
    state.papers.unshift({
      id: p.id, source: p.source, title: p.title, authors: p.authors || [], apaAuthors: p.apaAuthors || '',
      journal: p.journal || '', year: p.year || '', volume: p.volume || '', issue: p.issue || '', pages: p.pages || '',
      citations: p.citations, abstract: p.abstract || '', doi: p.doi || '', pmid: p.pmid || '', oaUrl: p.oaUrl || '', links: p.links || {},
      savedAt: Date.now(), status: 'todo', rating: 0, memo: '', pico: { p: '', i: '', c: '', o: '' }
    });
    saveState();
    if (btn) { btn.classList.add('saved'); btn.textContent = '★ 저장됨'; }
    renderHomeStatsOnly();
    toast('서재에 저장했어요');
  }

  $('#searchForm').addEventListener('submit', e => { e.preventDefault(); runSearch(); });
  $$('.source-chips .chip').forEach(b => b.addEventListener('click', () => {
    searchSource = b.dataset.source;
    $$('.source-chips .chip').forEach(x => x.classList.toggle('on', x === b));
    if (lastQuery) runSearch(lastQuery);
  }));
  $('#yearFilter').addEventListener('change', () => { if (lastQuery) runSearch(lastQuery); });
  $('#sortFilter').addEventListener('change', () => { if (lastQuery) runSearch(lastQuery); });

  /* =========================================================
   * 내 연구
   * ========================================================= */
  function currentProject() { return state.projects.find(p => p.id === currentProjectId) || null; }

  function renderProjectSelect() {
    const sel = $('#projectSelect');
    if (!state.projects.length) { sel.innerHTML = '<option value="">연구 프로젝트가 없어요 — “+ 새 연구”로 시작하세요</option>'; currentProjectId = null; return; }
    if (!currentProjectId || !state.projects.some(p => p.id === currentProjectId)) currentProjectId = state.projects[0].id;
    sel.innerHTML = state.projects.map(p => `<option value="${esc(p.id)}">${esc(p.title || '제목 없는 연구')}</option>`).join('');
    sel.value = currentProjectId;
  }

  function renderResearch() {
    renderProjectSelect();
    const p = currentProject();
    const dis = !p;
    ['projTitle', 'projType', 'picoP', 'picoI', 'picoC', 'picoO', 'projPurpose', 'projHypothesis', 'projAdvisor', 'chapterEditor'].forEach(id => { $('#' + id).disabled = dis; });
    $('#deleteProjectBtn').disabled = dis;
    $('#genPromptsBtn').disabled = dis;
    if (!p) {
      ['projTitle', 'projPurpose', 'projHypothesis', 'projAdvisor', 'picoP', 'picoI', 'picoC', 'picoO', 'chapterEditor'].forEach(id => { $('#' + id).value = ''; });
      $('#projType').innerHTML = D.RESEARCH_TYPES.map(t => `<option>${t}</option>`).join('');
      $('#chapterTabs').innerHTML = ''; $('#irbList').innerHTML = ''; $('#thesisList').innerHTML = '';
      $('#chapterCount').textContent = '0자'; $('#chapterTotal').textContent = '0자';
      $('#irbBar').style.width = '0%'; $('#thesisBar').style.width = '0%';
      $('#irbCount').textContent = '0 / 8'; $('#thesisCount').textContent = '0 / 10';
      $('#promptList').innerHTML = '';
      applyResearchMode();
      renderWizard();
      return;
    }
    if (!$('#projType').options.length || $('#projType').options.length !== D.RESEARCH_TYPES.length) {
      $('#projType').innerHTML = D.RESEARCH_TYPES.map(t => `<option>${t}</option>`).join('');
    }
    $('#projTitle').value = p.title || '';
    $('#projType').value = D.RESEARCH_TYPES.includes(p.type) ? p.type : D.RESEARCH_TYPES[0];
    p.pico = p.pico || { p: '', i: '', c: '', o: '' };
    p.chapters = p.chapters || {};
    p.checklist = p.checklist || {};
    $('#picoP').value = p.pico.p || ''; $('#picoI').value = p.pico.i || ''; $('#picoC').value = p.pico.c || ''; $('#picoO').value = p.pico.o || '';
    $('#projPurpose').value = p.purpose || '';
    $('#projHypothesis').value = p.hypothesis || '';
    $('#projAdvisor').value = p.advisor || '';
    $('#projSaved').textContent = '';
    renderChapterTabs();
    renderChaptersEditor();
    renderChecklist('irb', D.CHECKLIST_IRB, p);
    renderChecklist('thesis', D.CHECKLIST_THESIS, p);
    $('#promptList').innerHTML = '';
    currentPrompts = [];
    applyResearchMode();
    renderWizard();
  }

  function renderChapterTabs() {
    const p = currentProject();
    const box = $('#chapterTabs');
    box.innerHTML = D.CHAPTERS.map(c => `<button class="chapter-tab${c.key === currentChapter ? ' on' : ''}" type="button" role="tab" data-chap="${c.key}">${c.label}<span class="count">${((p.chapters || {})[c.key] || '').length ? ' · ' + ((p.chapters || {})[c.key] || '').length + '자' : ''}</span></button>`).join('');
    $$('.chapter-tab', box).forEach(b => b.addEventListener('click', () => {
      saveChapter();
      currentChapter = b.dataset.chap;
      renderChapterTabs(); renderChaptersEditor();
    }));
    const total = D.CHAPTERS.reduce((a, c) => a + (((p.chapters || {})[c.key] || '').length), 0);
    $('#chapterTotal').textContent = fmtNum(total) + '자';
  }

  function renderChaptersEditor() {
    const p = currentProject();
    const txt = (p.chapters && p.chapters[currentChapter]) || '';
    const ta = $('#chapterEditor');
    ta.value = txt;
    $('#chapterCount').textContent = txt.length + '자';
  }

  function saveChapter() {
    const p = currentProject();
    if (!p) return;
    p.chapters = p.chapters || {};
    p.chapters[currentChapter] = $('#chapterEditor').value;
    p.updatedAt = Date.now();
    saveState();
    renderHomeStatsOnly();
  }

  const saveProjectFields = debounce(() => {
    const p = currentProject();
    if (p) { p.updatedAt = Date.now(); saveState(); $('#projSaved').textContent = '저장됨 ✓'; setTimeout(() => { if ($('#projSaved').textContent === '저장됨 ✓') $('#projSaved').textContent = ''; }, 1600); }
    renderHomeStatsOnly();
  }, 350);

  function bindProjectField(id, getter) {
    $('#' + id).addEventListener('input', () => { const p = currentProject(); if (p) { getter(p, $('#' + id).value); saveProjectFields(); } });
    $('#' + id).addEventListener('change', () => { const p = currentProject(); if (p) { getter(p, $('#' + id).value); saveProjectFields(); renderProjectSelect(); } });
  }
  bindProjectField('projTitle', (p, v) => { p.title = v; });
  bindProjectField('projType', (p, v) => { p.type = v; });
  bindProjectField('picoP', (p, v) => { p.pico.p = v; });
  bindProjectField('picoI', (p, v) => { p.pico.i = v; });
  bindProjectField('picoC', (p, v) => { p.pico.c = v; });
  bindProjectField('picoO', (p, v) => { p.pico.o = v; });
  bindProjectField('projPurpose', (p, v) => { p.purpose = v; });
  bindProjectField('projHypothesis', (p, v) => { p.hypothesis = v; });
  bindProjectField('projAdvisor', (p, v) => { p.advisor = v; });

  $('#chapterEditor').addEventListener('input', () => {
    const p = currentProject(); if (!p) return;
    $('#chapterCount').textContent = $('#chapterEditor').value.length + '자';
    p.chapters[currentChapter] = $('#chapterEditor').value;
    saveProjectFields();
    // 탭 라벨의 글자수는 가볍게 갱신
    const tab = $(`.chapter-tab[data-chap="${currentChapter}"]`);
    if (tab) { const cnt = $('#chapterEditor').value.length; tab.innerHTML = D.CHAPTERS.find(c => c.key === currentChapter).label + `<span class="count">${cnt ? ' · ' + cnt + '자' : ''}</span>`; }
    const total = D.CHAPTERS.reduce((a, c) => a + (((p.chapters || {})[c.key] || '').length), 0);
    $('#chapterTotal').textContent = fmtNum(total) + '자';
  });

  $('#projectSelect').addEventListener('change', e => {
    saveChapter();
    currentProjectId = e.target.value;
    currentChapter = 'intro';
    currentPrompts = [];
    renderResearch();
  });

  $('#newProjectBtn').addEventListener('click', () => {
    saveChapter();
    const p = { id: uid(), isSample: false, title: '', type: '양적연구', pico: { p: '', i: '', c: '', o: '' }, purpose: '', hypothesis: '', advisor: '', chapters: { intro: '', lit: '', method: '', result: '', discussion: '' }, checklist: {}, updatedAt: Date.now() };
    state.projects.unshift(p);
    currentProjectId = p.id; currentChapter = 'intro'; currentPrompts = [];
    saveState(); renderResearch();
    $('#projTitle').focus();
    toast('새 연구 프로젝트를 만들었어요');
  });

  $('#deleteProjectBtn').addEventListener('click', async () => {
    const p = currentProject(); if (!p) return;
    const ok = await confirmModal('연구 삭제', `"${p.title || '제목 없는 연구'}" 프로젝트를 삭제할까요? 초안과 체크리스트가 함께 지워집니다.`, '삭제', true);
    if (!ok) return;
    state.projects = state.projects.filter(x => x.id !== p.id);
    currentProjectId = state.projects.length ? state.projects[0].id : null;
    currentChapter = 'intro'; currentPrompts = [];
    saveState(); renderResearch(); renderHomeStatsOnly();
    toast('삭제했어요');
  });

  /* ---- 체크리스트 ---- */
  function renderChecklist(kind, list, p) {
    const ul = $(kind === 'irb' ? '#irbList' : '#thesisList');
    ul.innerHTML = list.map(([id, label]) => `<li><label><input type="checkbox" data-kind="${kind}" data-id="${id}" ${p.checklist[id] ? 'checked' : ''}><span>${esc(label)}</span></label></li>`).join('');
    $$('input[type="checkbox"]', ul).forEach(cb => cb.addEventListener('change', () => {
      const proj = currentProject(); if (!proj) return;
      proj.checklist[cb.dataset.id] = cb.checked;
      proj.updatedAt = Date.now();
      saveState();
      updateChecklistProgress(kind, list, proj);
    }));
    updateChecklistProgress(kind, list, p);
  }
  function updateChecklistProgress(kind, list, p) {
    const done = list.filter(([id]) => p.checklist && p.checklist[id]).length;
    const pct = list.length ? Math.round(done / list.length * 100) : 0;
    $(kind === 'irb' ? '#irbBar' : '#thesisBar').style.width = pct + '%';
    $(kind === 'irb' ? '#irbCount' : '#thesisCount').textContent = done + ' / ' + list.length;
  }

  /* ---- 인용 삽입 ---- */
  function insertAtCaret(text) {
    const ta = $('#chapterEditor');
    if (ta.disabled) return;
    const start = ta.selectionStart == null ? ta.value.length : ta.selectionStart;
    const end = ta.selectionEnd == null ? ta.value.length : ta.selectionEnd;
    const before = ta.value.slice(0, start), after = ta.value.slice(end);
    const prefix = before && !/\s$/.test(before) ? ' ' : '';
    ta.value = before + prefix + text + after;
    const pos = (before + prefix + text).length;
    ta.focus();
    ta.setSelectionRange(pos, pos);
    $('#chapterEditor').dispatchEvent(new Event('input'));
  }

  $('#insertNoteBtn').addEventListener('click', () => {
    if (!currentProject()) return;
    if (!state.notes.length) { toast('인용할 수업 문서가 없어요'); return; }
    const html = state.notes.map((n, i) => `<button class="modal-item" type="button" data-mi="${i}">
        <div class="modal-item-title">${esc(n.title)}</div>
        <div class="modal-item-sub">${esc(n.course)} · ${esc(n.date)}</div></button>`).join('');
    openModal('수업 문서 인용', html);
    $$('[data-mi]', $('#modalBody')).forEach(b => b.addEventListener('click', () => {
      const n = state.notes[Number(b.dataset.mi)];
      const first = ((n.body || '').split(/\n+|(?<=[.!?])\s+/).find(s => s.trim().length >= 12) || n.title || '').trim().slice(0, 60);
      const cite = `(${n.course || '수업 노트'} 수업 노트, ${n.date || ''}${first ? ': "' + first + '…"' : ''})`;
      insertAtCaret(cite);
      closeModal();
      toast('수업 문서를 인용했어요');
    }));
  });

  $('#insertPaperBtn').addEventListener('click', () => {
    if (!currentProject()) return;
    if (!state.papers.length) { toast('서재에 저장한 논문이 없어요. 논문검색에서 저장해 보세요.'); return; }
    const html = state.papers.map((p, i) => `<button class="modal-item" type="button" data-pi="${i}">
        <div class="modal-item-title">${esc(API.apaInText(p))} ${esc(p.title)}</div>
        <div class="modal-item-sub">${esc(p.journal || '')}${p.year ? ' · ' + esc(p.year) : ''}</div></button>`).join('');
    openModal('논문 APA 7판 인용', html);
    $$('[data-pi]', $('#modalBody')).forEach(b => b.addEventListener('click', () => {
      const paper = state.papers[Number(b.dataset.pi)];
      insertAtCaret(API.apaInText(paper));
      if (paper.status !== 'cited') { paper.status = 'cited'; saveState(); }
      closeModal();
      toast('APA 7판 인용을 넣었어요: ' + API.apaInText(paper));
    }));
  });

  /* ---- AI 프롬프트 생성기 ---- */
  function buildPrompts() {
    const p = currentProject(); if (!p) return [];
    const pico = p.pico || {};
    const picoTxt = `P(대상자): ${pico.p || '(미작성)'}\nI(중재/요인): ${pico.i || '(미작성)'}\nC(비교군): ${pico.c || '(미작성)'}\nO(결과변수): ${pico.o || '(미작성)'}`;
    const noteBrief = state.notes.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 5).map(n => {
      const kws = (n.summary && n.summary.keywords || []).slice(0, 6).map(k => k.term || k).join(', ');
      const line = (n.summary && n.summary.line) || (n.body || '').slice(0, 120);
      return `- [${n.course || '과목'} / ${n.date || ''}] ${n.title || ''}\n  핵심: ${line}${kws ? '\n  키워드: ' + kws : ''}`;
    }).join('\n') || '- (수업 노트 없음)';
    const papersBrief = state.papers.slice(0, 10).map(pap => {
      const abs = (pap.abstract || '').replace(/\s+/g, ' ').slice(0, 260);
      return `- ${API.apaReference(pap)}${abs ? '\n  초록 요약: ' + abs + (pap.abstract && pap.abstract.length > 260 ? '…' : '') : ''}`;
    }).join('\n') || '- (저장된 논문 없음)';
    const common = `[연구 개요]\n제목: ${p.title || '(미작성)'}\n연구 유형: ${p.type || ''}\nPICO:\n${picoTxt}\n연구 목적: ${p.purpose || '(미작성)'}\n연구 가설: ${p.hypothesis || '(미작성)'}\n지도교수 피드백: ${p.advisor || '(없음)'}\n\n[최근 수업 노트 핵심]\n${noteBrief}\n\n[저장한 논문 목록]\n${papersBrief}\n\n[문체 규칙]\n${STYLE_RULE}`;

    return [
      {
        key: 'title', label: '연구 질문(PICO) & 제목 5개 다듬기',
        text: `당신은 간호학 석사논문 지도교수입니다. 아래 내 연구 개요를 검토하고,\n1) PICO의 각 요소가 연구 질문으로 충분히 구체적인지 진단하고 더 날카로운 PICO 수정안을 1개 제안해 주세요.\n2) 연구 질문을 1~2개 문장으로 정리해 주세요.\n3) 국문 제목 후보 5개와 영문 제목 후보 5개를 제안하고, 각각의 장단점을 한 줄씩 적어 주세요.\n4) 제목에 들어가면 좋을 핵심 변수(중재·결과변수·대상자)가 빠지지 않았는지 점검해 주세요.\n\n${common}`
      },
      {
        key: 'matrix', label: '문헌고찰 비교표(Matrix) 정리',
        text: `당신은 간호학 연구방법론 튜터입니다. 아래 저장된 논문 목록과 초록을 바탕으로 문헌고찰 비교표(Matrix)를 만들어 주세요.\n표의 열: 저자(연도) | 연구설계 | 대상자(P) | 중재/요인(I) | 비교군(C) | 결과변수(O) | 주요 결과 | 내 연구와의 차별점.\n- 정보가 초록에 없는 칸은 "확인 필요"라고 적어 주세요.\n- 마지막에 ① 선행연구의 공통점, ② 연구 공백(research gap), ③ 내 연구의 차별성을 3~5문장으로 정리해 주세요.\n- APA 7판 형식 참고문헌 목록도 함께 정리해 주세요.\n\n${common}`
      },
      {
        key: 'design', label: '연구 설계·표본수·통계 방법 추천',
        text: `당신은 임상간호연구 통계 자문교수입니다. 아래 내 연구의 PICO와 유형을 보고,\n1) 적합한 연구 설계(예: 비동등성 대조군 전후설계, RCT, 반복측정설계 등)를 2~3개 제안하고 장단점을 비교해 주세요.\n2) 각 설계별 G*Power 입력값(효과크기, 유의수준 α, 검정력, 군 수)과 예상 표본수, 탈락률을 고려한 목표 대상자 수를 제시해 주세요.\n3) 사용할 측정도구(신뢰도·타당도 확인 포함) 후보와 자료수집 시점을 제안해 주세요.\n4) SPSS 기준 통계분석 계획(사전 동질성, 중재 효과, 반복측정·ANCOVA 등)을 표로 정리해 주세요.\n\n${common}`
      },
      {
        key: 'notes', label: '수업 녹음 내용 → 학술 문체 핵심 정리',
        text: `당신은 간호대학원 수업 노트 정리 조교입니다. 아래 [최근 수업 노트 핵심]과 내 연구 개요를 참고해,\n1) 수업에서 다룬 핵심 개념을 학술 문체로 5~7개 불릿으로 정리해 주세요.\n2) 교수님이 강조한 과제·일정·평가 포인트를 따로 뽑아 주세요.\n3) 내 연구(제목·PICO)에 바로 적용할 수 있는 시사점을 3가지 제안해 주세요.\n4) 앞으로 찾아봐야 할 검색어(국문·영문) 5쌍을 제안해 주세요.\n\n${common}`
      },
      {
        key: 'abstract', label: '국문/영문 초록(Abstract) 교정 및 학술 표현 다듬기',
        text: `당신은 간호학 학술지 영문 편집자입니다. 아래 연구 개요와 지금까지 작성한 초안(아래 [초안]이 비어 있으면 연구 개요만으로)을 바탕으로,\n1) 국문 초록(목적·방법·결과·결론 구조) 초안을 250단어 이내로 써 주세요.\n2) 영문 Abstract를 Purpose·Methods·Results·Conclusions 구조로 250단어 이내로 써 주세요.\n3) 어색한 학술 표현이나 번역투를 자연스러운 학술 문체로 고쳐 주세요.\n4) 핵심어(Keywords) 국문 5개, 영문 5개(MeSH 용어 고려)를 제안해 주세요.\n\n${common}\n\n[초안 — 서론]\n${(p.chapters.intro || '(비어 있음)').slice(0, 800)}\n\n[초안 — 연구방법]\n${(p.chapters.method || '(비어 있음)').slice(0, 800)}\n\n[초안 — 결과]\n${(p.chapters.result || '(비어 있음)').slice(0, 800)}`
      }
    ];
  }

  $('#genPromptsBtn').addEventListener('click', () => {
    saveChapter();
    currentPrompts = buildPrompts();
    const box = $('#promptList');
    box.innerHTML = currentPrompts.map((pr, i) => `<div class="prompt-card">
      <div class="prompt-head">
        <div class="prompt-name"><span class="num">${i + 1}</span>${esc(pr.label)}</div>
        <div class="prompt-actions">
          <button class="text-btn small" type="button" data-pcopy="${i}">원클릭 복사</button>
          <a class="text-btn small" href="https://chatgpt.com/?q=${encodeURIComponent(pr.text)}" target="_blank" rel="noopener noreferrer">ChatGPT 열기 ↗</a>
          <a class="text-btn small" href="https://claude.ai/new?q=${encodeURIComponent(pr.text)}" target="_blank" rel="noopener noreferrer">Claude 열기 ↗</a>
          <a class="text-btn small" href="https://gemini.google.com/app" target="_blank" rel="noopener noreferrer" data-pgemini="${i}">Gemini 열기 ↗</a>
        </div>
      </div>
      <div class="prompt-text">${esc(pr.text)}</div>
    </div>`).join('');
    $$('[data-pcopy]', box).forEach(b => b.addEventListener('click', async () => {
      const ok = await copyText(currentPrompts[Number(b.dataset.pcopy)].text);
      toast(ok ? '프롬프트를 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-pgemini]', box).forEach(a => a.addEventListener('click', () => { copyText(currentPrompts[Number(a.dataset.pgemini)].text); toast('프롬프트를 복사했어요 — Gemini 창에 붙여넣으세요'); }));
    toast('5가지 맞춤 프롬프트를 만들었어요');
  });

  /* =========================================================
   * 내 연구 — 쉽게 쓰기 마법사 (5단계)
   * ========================================================= */
  const WIZ_DESIGNS = ['서술적 조사연구', '유사실험연구', '질적연구', '체계적 문헌고찰'];
  const WIZ_COLLECT = ['설문지', 'EMR/의무기록', '심층면담', '문헌검색'];
  const WIZ_STATS = ['기술통계', 't-test/ANOVA', '상관분석', '회귀분석', 'SPSS', 'R'];
  const WIZ_IRB = [{ k: 'approved', label: 'IRB 승인 완료' }, { k: 'reviewing', label: 'IRB 심의 중' }, { k: 'planned', label: 'IRB 심의 예정' }];
  const WIZ_LIMITS = ['단일기관', '편의표집', '횡단적 설계'];
  const WIZ_STEPS = [
    { n: 1, name: '주제·설계' }, { n: 2, name: '서론 뼈대' }, { n: 3, name: '연구방법' }, { n: 4, name: '문헌고찰' }, { n: 5, name: '결과·결론' }
  ];
  const STYLE_RULE = '실제 간호학 석사학위논문 문체로 담백하고 간결하게 쓴다. "결론적으로", "요약하자면", "다양한 측면에서", "중요한 역할을 한다", "혁신적인", "시너지", "주목할 만하다" 같은 상투적 표현과 과장된 수식어, 반복되는 연결어를 쓰지 않는다. 내가 준 내용에 없는 수치나 인용은 지어내지 말고 "[확인 필요]"로 표시한다.';

  function blankWizard() {
    return {
      step: 1, design: WIZ_DESIGNS[0], background: '', gap: '', purpose: '', criteria: '', sampleN: '',
      collect: [], tools: '', stats: [], irb: 'planned', lit: [], resultNote: '', implication: '', limitation: [],
      assembled: false, assembledAt: 0
    };
  }
  function ensureWizard(p) {
    if (!p.wizard || typeof p.wizard !== 'object') p.wizard = blankWizard();
    const w = p.wizard;
    const b = blankWizard();
    Object.keys(b).forEach(k => { if (w[k] === undefined || w[k] === null) w[k] = b[k]; });
    ['collect', 'stats', 'lit', 'limitation'].forEach(k => { if (!Array.isArray(w[k])) w[k] = []; });
    if (typeof w.step !== 'number' || w.step < 1 || w.step > 5) w.step = 1;
    if (typeof w.design !== 'string' || !w.design) w.design = WIZ_DESIGNS[0];
    if (typeof w.irb !== 'string' || !w.irb) w.irb = 'planned';
    return w;
  }
  function applyResearchMode() {
    const easy = state.settings.researchMode === 'easy';
    $('#easyMode').hidden = !easy;
    $('#editMode').hidden = easy;
    $('#modeEasy').classList.toggle('on', easy);
    $('#modeEdit').classList.toggle('on', !easy);
  }
  function setResearchMode(mode) {
    saveChapter();
    state.settings.researchMode = mode === 'easy' ? 'easy' : 'edit';
    saveState();
    renderResearch();
  }
  $('#modeEasy').addEventListener('click', () => setResearchMode('easy'));
  $('#modeEdit').addEventListener('click', () => setResearchMode('edit'));

  function renderChoiceChips(containerSel, items, isOn, onPick) {
    const box = $(containerSel);
    box.innerHTML = items.map((it, i) => {
      const val = typeof it === 'string' ? it : it.k;
      const label = typeof it === 'string' ? it : it.label;
      return `<button class="chip${isOn(val) ? ' on' : ''}" type="button" data-ci="${i}">${esc(label)}</button>`;
    }).join('');
    $$('.chip', box).forEach(b => b.addEventListener('click', () => onPick(items[Number(b.dataset.ci)])));
  }
  function toggleArr(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }

  function renderWizard() {
    const p = currentProject();
    const fIds = ['wizTitle', 'wizP', 'wizI', 'wizC', 'wizO', 'wizBackground', 'wizGap', 'wizPurpose', 'wizCriteria', 'wizSampleN', 'wizTools', 'wizResult', 'wizImplication'];
    fIds.forEach(id => { $('#' + id).disabled = !p; });
    $('#wizAssembleBtn').disabled = !p;
    $('#wizCopyPromptBtn').disabled = !p;
    if (!p) {
      $('#wizSteps').innerHTML = '';
      ['#wizDesignChips', '#wizCollectChips', '#wizStatsChips', '#wizIrbChips', '#wizLimitChips'].forEach(c => { $(c).innerHTML = ''; });
      $('#wizLitList').innerHTML = '';
      $('#wizIntroPreview').textContent = ''; $('#wizMethodPreview').textContent = ''; $('#wizRefPreview').textContent = ''; $('#wizResultPreview').textContent = '';
      $('#wizAssembled').hidden = true;
      return;
    }
    const w = ensureWizard(p);
    if (!w.step || w.step < 1 || w.step > 5) w.step = 1;
    $('#wizSteps').innerHTML = WIZ_STEPS.map(s => `<li><button class="wiz-step${s.n === w.step ? ' on' : ''}${s.n < w.step ? ' done' : ''}" type="button" data-step="${s.n}"><span class="bar"></span><span class="num">${s.n}단계</span><span class="lbl">${s.name}</span></button></li>`).join('');
    $$('.wiz-step', $('#wizSteps')).forEach(b => b.addEventListener('click', () => { w.step = Number(b.dataset.step); saveState(); renderWizard(); }));
    $('#wizStepLabel').textContent = w.step + ' / 5';
    $$('.wiz-pane').forEach(pane => { pane.hidden = Number(pane.dataset.step) !== w.step; });
    $('#wizPrev').disabled = w.step <= 1;
    $('#wizNext').disabled = w.step >= 5;
    $('#wizNext').textContent = w.step >= 5 ? '마지막 단계' : '다음';

    $('#wizTitle').value = p.title || '';
    p.pico = p.pico || { p: '', i: '', c: '', o: '' };
    $('#wizP').value = p.pico.p || ''; $('#wizI').value = p.pico.i || ''; $('#wizC').value = p.pico.c || ''; $('#wizO').value = p.pico.o || '';
    $('#wizBackground').value = w.background || ''; $('#wizGap').value = w.gap || ''; $('#wizPurpose').value = w.purpose || '';
    $('#wizCriteria').value = w.criteria || ''; $('#wizSampleN').value = w.sampleN || ''; $('#wizTools').value = w.tools || '';
    $('#wizResult').value = w.resultNote || ''; $('#wizImplication').value = w.implication || '';

    renderChoiceChips('#wizDesignChips', WIZ_DESIGNS, v => v === w.design, v => { w.design = v; saveState(); renderWizard(); });
    renderChoiceChips('#wizCollectChips', WIZ_COLLECT, v => w.collect.includes(v), v => { toggleArr(w.collect, v); saveState(); renderWizard(); });
    renderChoiceChips('#wizStatsChips', WIZ_STATS, v => w.stats.includes(v), v => { toggleArr(w.stats, v); saveState(); renderWizard(); });
    renderChoiceChips('#wizIrbChips', WIZ_IRB, v => v === w.irb, it => { w.irb = it.k; saveState(); renderWizard(); });
    renderChoiceChips('#wizLimitChips', WIZ_LIMITS, v => w.limitation.includes(v), v => { toggleArr(w.limitation, v); saveState(); renderWizard(); });

    renderWizLit(p, w);
    updateWizPreviews(p, w);
    $('#wizAssembled').hidden = !w.assembled;
    if (w.assembled) $('#wizPreview').textContent = composeWizardDraft(p);
  }

  function renderWizLit(p, w) {
    const box = $('#wizLitList');
    if (!state.papers.length) {
      box.innerHTML = '<p class="empty">서재에 저장한 논문이 없습니다. 논문검색 탭에서 논문을 저장한 뒤 다시 오세요.</p>';
      return;
    }
    box.innerHTML = state.papers.map(pp => {
      const on = w.lit.includes(pp.id);
      const kp = NLKeys.extract(pp.abstract);
      let core = '';
      if (kp.parts.length) { const r = kp.parts.find(x => x.key === 'results') || kp.parts[0]; core = r.text; }
      if (core.length > 170) core = core.slice(0, 170).replace(/\s+\S*$/, '') + '…';
      return `<label class="wiz-lit-item${on ? ' on' : ''}"><input type="checkbox" data-lit="${esc(pp.id)}" ${on ? 'checked' : ''}>
        <div class="wiz-lit-main">
          <div class="wiz-lit-title">${esc(pp.title)}</div>
          <div class="wiz-lit-meta">${esc(API.apaInText(pp))} · ${esc(pp.journal || '')}${pp.year ? ' · ' + esc(pp.year) : ''}</div>
          <div class="wiz-lit-core">${esc(core || '초록 미제공 — 원문에서 확인')}</div>
        </div></label>`;
    }).join('');
    $$('[data-lit]', box).forEach(cb => cb.addEventListener('change', () => {
      const proj = currentProject(); if (!proj) return;
      const ww = ensureWizard(proj);
      const id = cb.dataset.lit;
      if (cb.checked) { if (!ww.lit.includes(id)) ww.lit.push(id); } else ww.lit = ww.lit.filter(x => x !== id);
      saveState(); renderWizard();
    }));
  }

  function ensureDot(s) { s = String(s || '').trim(); if (!s) return ''; return /[.!?。]$/.test(s) ? s : s + '.'; }

  // 받침 유무에 따른 조사 선택 (간단 규칙: 한글 음절의 종성 확인)
  function hasBatchim(word) {
    const s = String(word || '').trim();
    if (!s) return false;
    const c = s.charCodeAt(s.length - 1);
    if (c < 0xAC00 || c > 0xD7A3) return false;
    return (c - 0xAC00) % 28 !== 0;
  }
  function josa(word, pair) {
    const w = String(word || '').trim();
    const parts = pair.split('/');
    let suf;
    if (pair === '으로/로') {
      const c = w ? w.charCodeAt(w.length - 1) : 0;
      const jong = (c >= 0xAC00 && c <= 0xD7A3) ? (c - 0xAC00) % 28 : -1;
      suf = (jong === 0 || jong === 8 || jong === -1) ? '로' : '으로';
    } else {
      suf = hasBatchim(w) ? parts[0] : parts[1];
    }
    return w + suf;
  }

  function wizPurposeSentence(p) {
    const w = ensureWizard(p);
    const P = (p.pico.p || '').trim() || '[대상자]';
    const I = (p.pico.i || '').trim() || '[중재/요인]';
    const O = (p.pico.o || '').trim() || '[결과변수]';
    if (w.design === '유사실험연구') return `본 연구는 ${josa(P, '을/를')} 대상으로 ${I}의 효과를 검증하고자 시도되었다.`;
    if (w.design === '질적연구') return `본 연구는 ${P}의 ${I} 경험을 탐색하고자 시도되었다.`;
    if (w.design === '체계적 문헌고찰') return `본 연구는 ${josa(P, '을/를')} 대상으로 ${I}에 관한 선행연구를 체계적으로 고찰하고자 시행되었다.`;
    return `본 연구는 ${josa(P, '을/를')} 대상으로 ${josa(I, '이/가')} ${O}에 미치는 영향을 파악하고자 시도되었다.`;
  }

  function buildIntro(p) {
    const w = ensureWizard(p);
    const bg = w.background.trim() || '[임상 배경] 이 주제가 임상에서 왜 중요한지 한 줄로 적어 주세요.';
    const gap = w.gap.trim() || '[기존 연구의 한계] 선행연구가 다루지 못한 부분을 한 줄로 적어 주세요.';
    const purpose = ensureDot(w.purpose.trim()) || wizPurposeSentence(p);
    return [ensureDot(bg), ensureDot(gap), purpose].join('\n\n');
  }

  function buildMethod(p) {
    const w = ensureWizard(p);
    const crit = w.criteria.trim() || '[대상자 선정기준]';
    const n = w.sampleN.trim() || '[표본수]';
    const collect = w.collect.length ? w.collect.join(', ') : '[자료수집 방법]';
    const tools = w.tools.trim() || "[도구명, 문항수, 신뢰도 — 예: Cronbach's α=.00]";
    const analysis = w.stats.filter(s => s !== 'SPSS' && s !== 'R');
    const soft = w.stats.filter(s => s === 'SPSS' || s === 'R');
    const irb = w.irb === 'approved'
      ? '본 연구는 [기관명] 생명윤리위원회(IRB)의 승인(승인번호: [승인번호]) 후 자료를 수집하였다.'
      : w.irb === 'reviewing'
        ? '본 연구는 [기관명] 생명윤리위원회(IRB)에 심의를 신청하였으며, 승인 후 자료를 수집할 예정이다.'
        : '자료 수집 전 [기관명] 생명윤리위원회(IRB)의 승인을 받을 예정이다.';
    const nTxt = /명\s*$/.test(n) ? n : n + '명';
    return [
      '연구 설계\n본 연구는 ' + w.design + '이다.',
      '연구 대상\n연구 대상은 ' + ensureDot(crit) + ' 표본수는 ' + ensureDot(nTxt),
      '자료수집\n자료는 ' + josa(collect, '을/를') + ' 통해 수집하였다. 측정 도구는 ' + josa(tools, '을/를') + ' 사용하였다.',
      '자료분석\n수집된 자료는 ' + (soft.length ? soft.join('·') + ' 프로그램을 이용하여 ' : '') + josa(analysis.length ? analysis.join(', ') : '[통계 방법]', '으로/로') + ' 분석하였다. 유의수준은 .05로 설정하였다.',
      '윤리적 고려\n' + irb
    ].join('\n\n');
  }

  function selectedLitPapers(p) {
    const w = ensureWizard(p);
    return (w.lit || []).map(id => state.papers.find(x => x.id === id)).filter(Boolean);
  }
  function litReferences(p) {
    return selectedLitPapers(p).slice().sort((a, b) => (a.apaAuthors || '').localeCompare(b.apaAuthors || '', 'ko')).map(API.apaReference);
  }
  function buildLit(p) {
    const papers = selectedLitPapers(p);
    if (!papers.length) return '[서재에 저장한 논문을 선택하거나, 문헌고찰 내용을 직접 입력하세요.]';
    const lines = papers.map(pp => {
      const kp = NLKeys.extract(pp.abstract);
      let core = '';
      if (kp.parts.length) { const r = kp.parts.find(x => x.key === 'results') || kp.parts[0]; core = r.text; }
      if (core.length > 230) core = core.slice(0, 230).replace(/\s+\S*$/, '') + '…';
      return '· ' + API.apaInText(pp) + ' ' + (core || '[핵심 내용 확인 필요]');
    });
    return '[아래 선행연구를 주제별로 묶어 서술하고, 각 연구의 제한점과 연구 공백을 정리하세요.]\n\n' + lines.join('\n\n');
  }

  function buildResult(p) {
    const w = ensureWizard(p);
    return w.resultNote.trim() || '[여기에 실제 수치 입력 — 변수별 평균(SD), t/F/χ² 값, p 값, 신뢰구간]';
  }

  function buildDiscussion(p) {
    const w = ensureWizard(p);
    const parts = [];
    parts.push(wizPurposeSentence(p).replace('시도되었다', '시행되었다'));
    if (w.resultNote.trim()) parts.push('주요 결과는 다음과 같다. ' + ensureDot(w.resultNote.trim()));
    else parts.push('주요 결과\n[실제 분석 결과를 바탕으로 서술 — 가설의 채택 여부, 선행연구와의 일치·불일치]');
    parts.push(w.implication.trim() || '[임상 시사점 및 제언 — 예: 외래 간호교육 시 저혈당 대처(15g 규칙)와 CGM 알람 설정을 함께 교육할 것을 제언한다.]');
    if (w.limitation.length) parts.push('본 연구의 제한점은 ' + w.limitation.join(', ') + ' 등이다. 따라서 결과를 해석할 때 신중을 기해야 하며, 후속 연구에서는 이를 보완한 설계가 필요하다.');
    else parts.push('본 연구의 제한점은 [제한점 — 예: 단일기관, 편의표집, 횡단적 설계]이다.');
    return parts.join('\n\n');
  }

  function composeWizardDraft(p) {
    const ch = p.chapters || {};
    const refs = litReferences(p);
    return [
      'Ⅰ. 서론\n\n' + (ch.intro || '[서론 내용]'),
      'Ⅱ. 문헌고찰\n\n' + (ch.lit || '[문헌고찰 내용]'),
      'Ⅲ. 연구방법\n\n' + (ch.method || '[연구방법 내용]'),
      'Ⅳ. 연구결과\n\n' + (ch.result || '[연구결과 내용]'),
      'Ⅴ. 논의 및 결론\n\n' + (ch.discussion || '[논의 및 결론 내용]'),
      '참고문헌\n\n' + (refs.length ? refs.join('\n\n') : '[서재에서 논문을 선택하면 APA 7판 참고문헌이 자동으로 정리됩니다.]')
    ].join('\n\n');
  }

  function updateWizPreviews(p, w) {
    const refs = litReferences(p);
    $('#wizIntroPreview').textContent = 'Ⅰ. 서론\n\n' + buildIntro(p);
    $('#wizMethodPreview').textContent = 'Ⅲ. 연구방법\n\n' + buildMethod(p);
    $('#wizRefPreview').textContent = refs.length ? refs.join('\n\n') : '[서재에서 논문을 선택하면 APA 7판 참고문헌이 자동으로 정리됩니다.]';
    $('#wizResultPreview').textContent = 'Ⅳ. 연구결과\n\n' + buildResult(p) + '\n\nⅤ. 논의 및 결론\n\n' + buildDiscussion(p);
  }

  function designToProjectType(design) {
    if (design === '질적연구') return '질적연구';
    if (design === '체계적 문헌고찰') return '체계적 문헌고찰/메타분석';
    return '양적연구';
  }

  function buildPolishPrompt(p) {
    return `당신은 간호학 석사학위논문 지도교수입니다. 아래 초안을 실제 간호학 석사학위논문 문체로 다듬어 주세요.\n\n[문체 규칙]\n- ${STYLE_RULE}\n- 각 장의 흐름(서론의 연구 필요성과 목적, 방법의 설계·대상·도구·분석, 결과의 수치 제시, 논의의 선행연구 비교)을 유지한다.\n- [ ] 안의 자리표시자는 내용을 지어내지 말고 그대로 두거나, 무엇을 채울지만 짚어 준다.\n\n[요청]\n1) 장별로 어색한 문장과 번역투를 고치고 연결을 매끄럽게 해 주세요.\n2) 각 장 끝에 지도교수 입장에서 보완할 점을 1~2줄로 적어 주세요.\n3) 참고문헌이 APA 7판에 맞는지 점검해 주세요.\n\n[초안]\n${composeWizardDraft(p)}`;
  }

  function wordDocFromText(text, title) {
    const html = String(text || '').split('\n').map(l => {
      if (/^[ⅠⅡⅢⅣⅤ]\.\s/.test(l) || l.trim() === '참고문헌') return '<h2>' + esc(l) + '</h2>';
      return l.trim() ? '<p>' + esc(l) + '</p>' : '<p>&nbsp;</p>';
    }).join('\n');
    return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>${esc(title || 'NurseLab')}</title></head><body style="font-family:'Malgun Gothic',sans-serif;font-size:11pt;line-height:1.7">${html}</body></html>`;
  }

  function saveWizardField(apply) {
    const p = currentProject(); if (!p) return;
    const w = ensureWizard(p);
    apply(p, w);
    p.updatedAt = Date.now();
    saveState();
    updateWizPreviews(p, w);
  }

  ['wizTitle', 'wizP', 'wizI', 'wizC', 'wizO', 'wizBackground', 'wizGap', 'wizPurpose', 'wizCriteria', 'wizSampleN', 'wizTools', 'wizResult', 'wizImplication'].forEach(id => {
    $('#' + id).addEventListener('input', () => {
      const v = $('#' + id).value;
      saveWizardField((p, w) => {
        if (id === 'wizTitle') p.title = v;
        else if (id === 'wizP') p.pico.p = v;
        else if (id === 'wizI') p.pico.i = v;
        else if (id === 'wizC') p.pico.c = v;
        else if (id === 'wizO') p.pico.o = v;
        else if (id === 'wizBackground') w.background = v;
        else if (id === 'wizGap') w.gap = v;
        else if (id === 'wizPurpose') w.purpose = v;
        else if (id === 'wizCriteria') w.criteria = v;
        else if (id === 'wizSampleN') w.sampleN = v;
        else if (id === 'wizTools') w.tools = v;
        else if (id === 'wizResult') w.resultNote = v;
        else if (id === 'wizImplication') w.implication = v;
      });
      if (id === 'wizTitle') renderProjectSelect();
      renderHomeStatsOnly();
    });
  });

  $('#wizPrev').addEventListener('click', () => { const p = currentProject(); if (!p) return; const w = ensureWizard(p); w.step = Math.max(1, w.step - 1); saveState(); renderWizard(); });
  $('#wizNext').addEventListener('click', () => { const p = currentProject(); if (!p) return; const w = ensureWizard(p); w.step = Math.min(5, w.step + 1); saveState(); renderWizard(); });

  $('#wizAssembleBtn').addEventListener('click', () => {
    const p = currentProject(); if (!p) return;
    const w = ensureWizard(p);
    p.chapters = p.chapters || {};
    p.chapters.intro = buildIntro(p);
    p.chapters.lit = buildLit(p);
    p.chapters.method = buildMethod(p);
    p.chapters.result = buildResult(p);
    p.chapters.discussion = buildDiscussion(p);
    p.type = designToProjectType(w.design);
    p.wizard.assembled = true; p.wizard.assembledAt = Date.now(); p.updatedAt = Date.now();
    saveState();
    $('#wizAssembled').hidden = false;
    $('#wizPreview').textContent = composeWizardDraft(p);
    renderChapterTabs(); renderChaptersEditor(); renderHomeStatsOnly();
    if ($('#projType').options.length) $('#projType').value = p.type;
    toast('초안을 조립해 5장 에디터에 반영했어요');
  });

  $('#wizCopyAllBtn').addEventListener('click', async () => {
    const p = currentProject(); if (!p) return;
    const ok = await copyText(composeWizardDraft(p));
    toast(ok ? '조립한 초안 전체를 복사했어요' : '복사하지 못했어요');
  });
  $('#wizDocBtn').addEventListener('click', () => {
    const p = currentProject(); if (!p) return;
    const text = composeWizardDraft(p);
    downloadBlob(safeFileName(p.title) + '.doc', new Blob(['\ufeff' + wordDocFromText(text, p.title)], { type: 'application/msword;charset=utf-8' }));
    toast('.doc 파일로 내려받았어요 (워드·한글에서 열림)');
  });
  $('#wizMdBtn').addEventListener('click', () => {
    const p = currentProject(); if (!p) return;
    const text = composeWizardDraft(p);
    const md = '# ' + (p.title || '논문 초안') + '\n\n' + text.split('\n').map(l => (/^[ⅠⅡⅢⅣⅤ]\.\s/.test(l) || l.trim() === '참고문헌') ? '## ' + l : l).join('\n');
    downloadBlob(safeFileName(p.title) + '.md', new Blob([md], { type: 'text/markdown;charset=utf-8' }));
    toast('.md 파일로 내려받았어요');
  });
  $('#wizCopyPromptBtn').addEventListener('click', async () => {
    const p = currentProject(); if (!p) return;
    const ok = await copyText(buildPolishPrompt(p));
    toast(ok ? '다듬기 프롬프트를 복사했어요 — ChatGPT·Claude·Gemini에 붙여 넣으세요' : '복사하지 못했어요');
  });
  $('#wizOpenEditBtn').addEventListener('click', () => {
    state.settings.researchMode = 'edit';
    saveState();
    currentChapter = 'intro';
    renderResearch();
    window.scrollTo({ top: 0 });
  });

  /* =========================================================
   * 서재 · 백업
   * ========================================================= */
  function renderLibrary() {
    const box = $('#libraryList');
    const list = state.papers.filter(p => libFilter === 'all' || p.status === libFilter);
    $('#libCount').textContent = state.papers.length;
    $('#libraryEmpty').hidden = list.length > 0;
    $('#libraryEmpty').innerHTML = state.papers.length
      ? '이 상태의 논문이 없어요.'
      : '아직 저장한 논문이 없어요. <b>논문검색</b>에서 마음에 드는 논문을 찾아 <b>★ 서재에 저장</b>을 눌러 보세요.';
    box.innerHTML = list.map(p => libCardHtml(p)).join('');
    bindLibCards();
    renderMatrix();
    renderHomeStatsOnly();
  }

  const STATUS_LABELS = { todo: '읽을 예정', reading: '읽는 중', cited: '인용 완료' };

  function libCardHtml(p) {
    const authorTxt = (p.authors || []).length > 4 ? p.authors.slice(0, 4).join(', ') + ' 외' : (p.authors || []).join(', ');
    const stars = [1, 2, 3, 4, 5].map(i => `<button class="star${(p.rating || 0) >= i ? ' on' : ''}" type="button" data-star="${i}" data-id="${esc(p.id)}" aria-label="${i}점">★</button>`).join('');
    const statusSel = Object.keys(STATUS_LABELS).map(k => `<option value="${k}"${(p.status || 'todo') === k ? ' selected' : ''}>${STATUS_LABELS[k]}</option>`).join('');
    const links = [];
    if (p.doi) links.push(`<a href="https://doi.org/${esc(p.doi)}" target="_blank" rel="noopener noreferrer">DOI ↗</a>`);
    if (p.links && p.links.pubmed) links.push(`<a href="${esc(p.links.pubmed)}" target="_blank" rel="noopener noreferrer">PubMed ↗</a>`);
    if (p.oaUrl) links.push(`<a href="${esc(p.oaUrl)}" target="_blank" rel="noopener noreferrer">OA PDF ↗</a>`);
    const pico = p.pico || { p: '', i: '', c: '', o: '' };
    const kp = p.abstract ? NLKeys.extract(p.abstract) : null;
    return `<article class="result-card lib-card" data-id="${esc(p.id)}">
      <div class="lib-top">
        <div class="result-title">${esc(p.title)}</div>
        <div class="stars">${stars}</div>
      </div>
      <div class="result-meta">${esc(authorTxt || '저자 정보 없음')} · <b>${esc(p.journal || '')}</b>${p.year ? ' · ' + esc(p.year) : ''}${typeof p.citations === 'number' ? ` · <span class="cites">인용 ${fmtNum(p.citations)}회</span>` : ''}</div>
      ${keyBlockHtml(p.abstract)}
      <div class="lib-meta-row">
        <select data-status-sel="${esc(p.id)}" aria-label="읽기 상태">${statusSel}</select>
        <div class="result-links">${links.join('')}</div>
        <button class="text-btn small" type="button" data-lib-key="${esc(p.id)}">핵심 보기</button>
        <button class="text-btn small" type="button" data-apa="${esc(p.id)}">APA 7판 복사</button>
        <button class="text-btn small danger-text" type="button" data-del="${esc(p.id)}">삭제</button>
      </div>
      <details class="lib-details">
        <summary>메모 · PICO 요약 · 초록</summary>
        <div class="lib-pico">
          <input type="text" data-pico="p" data-id="${esc(p.id)}" placeholder="P · 대상자" value="${esc(pico.p || '')}">
          <input type="text" data-pico="i" data-id="${esc(p.id)}" placeholder="I · 중재/요인" value="${esc(pico.i || '')}">
          <input type="text" data-pico="c" data-id="${esc(p.id)}" placeholder="C · 비교군" value="${esc(pico.c || '')}">
          <input type="text" data-pico="o" data-id="${esc(p.id)}" placeholder="O · 결과변수" value="${esc(pico.o || '')}">
        </div>
        <textarea class="result-memo" data-memo="${esc(p.id)}" rows="2" placeholder="개인 메모 — 이 논문을 어떻게 쓸지 적어 두세요">${esc(p.memo || '')}</textarea>
        ${p.abstract ? `<p class="result-abstract" style="margin-top:8px">${esc(p.abstract)}</p>` : ''}
      </details>
    </article>`;
  }

  function bindLibCards() {
    const box = $('#libraryList');
    $$('.star', box).forEach(b => b.addEventListener('click', () => {
      const p = state.papers.find(x => x.id === b.dataset.id); if (!p) return;
      const v = Number(b.dataset.star);
      p.rating = p.rating === v ? 0 : v;
      saveState(); renderLibrary();
    }));
    $$('[data-status-sel]', box).forEach(sel => sel.addEventListener('change', () => {
      const p = state.papers.find(x => x.id === sel.dataset.statusSel); if (!p) return;
      p.status = sel.value; saveState(); toast('상태를 "' + STATUS_LABELS[p.status] + '"(으)로 바꿨어요');
    }));
    $$('[data-apa]', box).forEach(b => b.addEventListener('click', async () => {
      const p = state.papers.find(x => x.id === b.dataset.apa); if (!p) return;
      const ok = await copyText(API.apaReference(p));
      toast(ok ? 'APA 7판 형식으로 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-lib-key]', box).forEach(b => b.addEventListener('click', () => toggleKey(b.closest('.lib-card'), b)));
    $$('[data-act="copy-key"]', box).forEach(b => b.addEventListener('click', async () => {
      const card = b.closest('.lib-card');
      const p = state.papers.find(x => x.id === card.dataset.id); if (!p) return;
      const ok = await copyText(NLKeys.keyCopyText(p, NLKeys.extract(p.abstract)));
      toast(ok ? '핵심 요약을 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-act="copy-ai"]', box).forEach(b => b.addEventListener('click', async () => {
      const card = b.closest('.lib-card');
      const p = state.papers.find(x => x.id === card.dataset.id); if (!p) return;
      const ok = await copyText(NLKeys.aiPromptText(p));
      toast(ok ? '한국어로 쉽게 풀기 프롬프트를 복사했어요' : '복사하지 못했어요');
    }));
    $$('[data-del]', box).forEach(b => b.addEventListener('click', async () => {
      const p = state.papers.find(x => x.id === b.dataset.del); if (!p) return;
      const ok = await confirmModal('논문 삭제', `"${p.title.slice(0, 50)}…" 을 서재에서 삭제할까요?`, '삭제', true);
      if (!ok) return;
      state.papers = state.papers.filter(x => x.id !== p.id);
      saveState(); renderLibrary(); toast('삭제했어요');
    }));
    const saveMemo = debounce(() => { saveState(); }, 300);
    $$('[data-memo]', box).forEach(ta => ta.addEventListener('input', () => { const p = state.papers.find(x => x.id === ta.dataset.memo); if (p) { p.memo = ta.value; saveMemo(); } }));
    $$('[data-pico]', box).forEach(inp => inp.addEventListener('input', () => {
      const p = state.papers.find(x => x.id === inp.dataset.id); if (p) { p.pico = p.pico || {}; p.pico[inp.dataset.pico] = inp.value; saveMemo(); }
    }));
    $$('.lib-details', box).forEach(d => d.addEventListener('toggle', () => { if (d.open) renderMatrix(); }));
  }

  function sortedApaReferences() {
    return state.papers.slice().sort((a, b) => (a.apaAuthors || '').localeCompare(b.apaAuthors || '', 'ko')).map(API.apaReference);
  }

  $('#libFilters').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    libFilter = b.dataset.status;
    $$('#libFilters .chip').forEach(x => x.classList.toggle('on', x === b));
    renderLibrary();
  });

  $('#copyAllApaBtn').addEventListener('click', async () => {
    if (!state.papers.length) { toast('복사할 논문이 없어요'); return; }
    const refs = sortedApaReferences();
    const ok = await copyText(refs.join('\n\n'));
    toast(ok ? `참고문헌 ${refs.length}편을 가나다·알파벳순으로 복사했어요` : '복사하지 못했어요');
  });

  $('#toggleMatrixBtn').addEventListener('click', () => {
    matrixOpen = !matrixOpen;
    $('#matrixWrap').hidden = !matrixOpen;
    $('#toggleMatrixBtn').textContent = matrixOpen ? '비교표 닫기' : '비교표 보기';
    renderMatrix();
  });

  function renderMatrix() {
    if (!matrixOpen) return;
    const tbl = $('#matrixTable');
    if (!state.papers.length) { tbl.innerHTML = '<tbody><tr><td style="padding:18px;color:var(--ink-3)">저장한 논문이 없어 표가 비어 있어요.</td></tr></tbody>'; return; }
    const rows = state.papers.map(p => {
      const pico = p.pico || {};
      const abs = (p.abstract || '').replace(/\s+/g, ' ').trim();
      const snip = abs ? (abs.length > 180 ? abs.slice(0, 180) + '…' : abs) : '—';
      const fam = (p.authors || [])[0] || '';
      const famLast = fam.split(/\s+/).pop();
      return `<tr>
        <td><b>${esc(famLast)}${p.authors && p.authors.length > 1 ? ' et al.' : ''} (${esc(p.year || 'n.d.')})</b><br><span style="color:var(--ink-3)">${esc((p.journal || '').slice(0, 40))}</span></td>
        <td>${esc(pico.p || '—')}</td>
        <td>${esc(pico.i || '—')}</td>
        <td>${esc(pico.c || '—')}</td>
        <td>${esc(pico.o || '—')}</td>
        <td>${esc(snip)}</td>
        <td>${esc(p.memo || '—')}</td>
      </tr>`;
    }).join('');
    tbl.innerHTML = `<thead><tr><th>논문</th><th>P 대상자</th><th>I 중재/요인</th><th>C 비교군</th><th>O 결과변수</th><th>초록 요약</th><th>메모</th></tr></thead><tbody>${rows}</tbody>`;
  }

  /* ---- 백업 / 복원 ---- */
  function exportPayload() {
    const audioMeta = [];
    return {
      app: 'NurseLab', version: 1, exportedAt: new Date().toISOString(),
      state: {
        settings: state.settings, courses: state.courses, notes: state.notes, papers: state.papers,
        projects: state.projects, schedule: state.schedule
      },
      audioMeta: audioMeta
    };
  }

  $('#exportJsonBtn').addEventListener('click', async () => {
    let payload = exportPayload();
    try {
      const all = await DB.getAllAudio();
      payload.audioMeta = all.map(a => ({ id: a.id, mime: a.mime, size: a.size, durationSec: a.durationSec, createdAt: a.createdAt }));
    } catch (e) { /* IndexedDB 없이도 내보내기 */ }
    downloadBlob('nurselab-backup-' + todayStr() + '.json', new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    toast('JSON 백업文件을 내려받았어요'.replace('文件', ' 파일'));
  });

  $('#importJsonInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result || ''));
        const s = data.state || data;
        if (!s || !Array.isArray(s.notes) || !Array.isArray(s.projects)) throw new Error('형식이 맞지 않아요');
        const ok = await confirmModal('백업 복원', `노트 ${s.notes.length}개 · 논문 ${(s.papers || []).length}편 · 연구 ${s.projects.length}개로 현재 데이터를 덮어씁니다. 계속할까요?`, '복원', false);
        if (!ok) return;
        state.settings = Object.assign(baseState().settings, s.settings || {}, { theme: state.settings.theme });
        state.courses = Array.isArray(s.courses) && s.courses.length ? s.courses : D.DEFAULT_COURSES.slice();
        state.notes = s.notes; state.papers = s.papers || []; state.projects = s.projects; state.schedule = s.schedule || {};
        saveState();
        currentNoteId = null; currentProjectId = state.projects.length ? state.projects[0].id : null;
        newNoteContext(false); renderCourseOptions(); renderHome(); renderResearch(); renderLibrary(); renderNotesList();
        toast('백업을 복원했어요. (오디오는 기기에 저장된 것만 재생됩니다)');
      } catch (err) { toast('백업 파일을 읽지 못했어요: ' + (err.message || err)); }
    };
    reader.readAsText(f, 'utf-8');
    e.target.value = '';
  });

  function allDocsMarkdown() {
    let md = `# 널스랩 — 전체 노트 & 연구 초안 (${todayStr()})\n\n`;
    md += `## 수업 문서 (${state.notes.length})\n\n`;
    state.notes.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).forEach(n => {
      md += noteToMarkdown(n).replace(/^# /, '### ') + '\n---\n\n';
    });
    md += `## 연구 초안 (${state.projects.length})\n\n`;
    state.projects.forEach(p => {
      md += `### ${p.title || '제목 없는 연구'}\n\n- 연구 유형: ${p.type || ''}\n- PICO: P ${p.pico && p.pico.p || '-'} / I ${p.pico && p.pico.i || '-'} / C ${p.pico && p.pico.c || '-'} / O ${p.pico && p.pico.o || '-'}\n- 연구 목적: ${p.purpose || '-'}\n- 가설: ${(p.hypothesis || '-').replace(/\n/g, ' ')}\n\n`;
      D.CHAPTERS.forEach(c => { md += `#### ${c.label}\n\n${(p.chapters || {})[c.key] || '(비어 있음)'}\n\n`; });
      md += '---\n\n';
    });
    if (state.papers.length) {
      md += `## 참고문헌 (APA 7판 · 가나다/알파벳순)\n\n` + sortedApaReferences().join('\n\n') + '\n';
    }
    return md;
  }

  $('#exportAllMdBtn').addEventListener('click', () => {
    downloadBlob('nurselab-all-' + todayStr() + '.md', new Blob([allDocsMarkdown()], { type: 'text/markdown;charset=utf-8' }));
    toast('전체 노트·초안을 .md로 저장했어요');
  });
  $('#exportAllDocBtn').addEventListener('click', () => {
    const md = allDocsMarkdown();
    const html = md.split('\n').map(l => {
      if (l.startsWith('# ')) return '<h1>' + esc(l.slice(2)) + '</h1>';
      if (l.startsWith('## ')) return '<h2>' + esc(l.slice(3)) + '</h2>';
      if (l.startsWith('### ')) return '<h3>' + esc(l.slice(4)) + '</h3>';
      if (l.startsWith('#### ')) return '<h4>' + esc(l.slice(5)) + '</h4>';
      if (l.startsWith('- ')) return '<p style="margin:2px 0">• ' + esc(l.slice(2)) + '</p>';
      return l.trim() ? '<p>' + esc(l) + '</p>' : '<p>&nbsp;</p>';
    }).join('\n');
    const doc = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>NurseLab</title></head><body style="font-family:'Malgun Gothic',sans-serif;font-size:11pt;line-height:1.7">${html}</body></html>`;
    downloadBlob('nurselab-all-' + todayStr() + '.doc', new Blob(['\ufeff' + doc], { type: 'application/msword;charset=utf-8' }));
    toast('전체 초안을 .doc로 저장했어요');
  });

  async function clearSamples() {
    const sampleNotesList = state.notes.filter(n => n.isSample);
    for (const n of sampleNotesList) { if (n.audioId) { try { await DB.deleteAudio(n.audioId); } catch (e) {} } }
    state.notes = state.notes.filter(n => !n.isSample);
    state.projects = state.projects.filter(p => !p.isSample);
    state.settings.samplesDone = true;
    saveState();
    if (currentNoteId && !state.notes.some(n => n.id === currentNoteId)) newNoteContext(false);
    if (currentProjectId && !state.projects.some(p => p.id === currentProjectId)) { currentProjectId = state.projects.length ? state.projects[0].id : null; renderResearch(); }
    renderHome(); renderNotesList(); renderLibrary(); renderResearch(); renderHomeStatsOnly();
    toast('예시 데이터를 지웠어요. 이제 내 기록으로 시작해요');
  }
  $('#clearSamplesBtn').addEventListener('click', clearSamples);
  $('#clearSamplesBtn2').addEventListener('click', clearSamples);

  $('#resetAllBtn').addEventListener('click', async () => {
    const ok = await confirmModal('전체 데이터 초기화', '모든 노트·녹음·논문·연구 초안·근무표가 이 브라우저에서 삭제됩니다. 되돌릴 수 없어요.', '모두 삭제', true);
    if (!ok) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    try { await DB.clearAudio(); } catch (e) {}
    state = baseState(); state.settings.samplesDone = true;
    saveState();
    currentNoteId = null; currentProjectId = null; currentChapter = 'intro'; currentPrompts = [];
    newNoteContext(false); renderCourseOptions(); applyTheme();
    renderHome(); renderNotesList(); renderResearch(); renderLibrary();
    toast('초기화했어요');
  });

  /* =========================================================
   * 초기화
   * ========================================================= */
  function init() {
    initState();
    applyTheme();

    // 학기 시작일 변경 (조용한 버튼)
    const semEdit = document.createElement('button');
    semEdit.type = 'button'; semEdit.className = 'text-btn small'; semEdit.textContent = '학기 시작일 변경';
    semEdit.style.marginLeft = '8px';
    $('#homeSemester').appendChild(semEdit);
    semEdit.addEventListener('click', () => {
      const cur = state.settings.semesterStart || '2026-09-01';
      const v = (window.prompt('학기 시작일을 YYYY-MM-DD 형식으로 적어 주세요 (예: 2026-09-01)', cur) || '').trim();
      if (!v) return;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(parseYmd(v).getTime())) { toast('YYYY-MM-DD 형식으로 입력해 주세요'); return; }
      state.settings.semesterStart = v; saveState(); renderHome();
    });

    $$('.theme-toggle').forEach(b => b.addEventListener('click', toggleTheme));

    renderCourseOptions();
    newNoteContext(false);
    renderSearchChips();
    renderDbLinks('');
    renderHome();
    renderNotesList();
    renderResearch();
    renderLibrary();
    setTab('home');

    // 서비스 워커
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
    }
  }

  init();
})();
