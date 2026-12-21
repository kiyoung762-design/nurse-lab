/* 널스랩 NurseLab — 논문 초록 핵심 추출기 (로컬 JS · 원문 문장만 사용) */
(function () {
  'use strict';

  const HEADER_RE = /(?:^|[\s.;])(BACKGROUND|BACKGROUNDS|OBJECTIVE|OBJECTIVES|AIM|AIMS|PURPOSE|INTRODUCTION|SIGNIFICANCE|METHODS|METHOD|DESIGN|SETTING|PARTICIPANTS|SUBJECTS|PATIENTS|MATERIALS AND METHODS|MATERIALS|RESULTS|FINDINGS|CONCLUSIONS?|DISCUSSION|IMPLICATIONS?|PRACTICE IMPLICATIONS|CLINICAL RELEVANCE|NURSING IMPLICATIONS|RELEVANCE TO CLINICAL PRACTICE|TRIAL REGISTRATION)\s*[:.\-–]\s*/gi;

  const GROUPS = [
    { key: 'aim', icon: '🎯', label: '목적', labels: ['BACKGROUND', 'BACKGROUNDS', 'INTRODUCTION', 'SIGNIFICANCE', 'OBJECTIVE', 'OBJECTIVES', 'AIM', 'AIMS', 'PURPOSE'] },
    { key: 'methods', icon: '👥', label: '방법', labels: ['METHODS', 'METHOD', 'DESIGN', 'SETTING', 'PARTICIPANTS', 'SUBJECTS', 'PATIENTS', 'MATERIALS AND METHODS', 'MATERIALS'] },
    { key: 'results', icon: '📊', label: '결과', labels: ['RESULTS', 'FINDINGS'] },
    { key: 'conclusion', icon: '✅', label: '결론', labels: ['CONCLUSION', 'CONCLUSIONS', 'DISCUSSION', 'IMPLICATION', 'IMPLICATIONS', 'PRACTICE IMPLICATIONS', 'CLINICAL RELEVANCE', 'NURSING IMPLICATIONS', 'RELEVANCE TO CLINICAL PRACTICE'] }
  ];

  const AIM_RE = /\b(aim|aims|aimed|purpose|objective|objectives|investigat\w*|examin\w*|explor\w*|evaluat\w*|assess\w*|determin\w*|identif\w*|effects?|impacts?|associations?|relationships?)\b|연구|목적|규명|효과를?\s*(확인|검증|평가|분석)|영향/;
  const METHOD_RE = /\b(methods?|design|randomi[sz]ed|trial|survey|cross-sectional|cohort|case-control|participants?|patients?|recruited|conducted|questionnaire|interviews?|samples?|data were|we (analy[sz]ed|used|conducted))\b|무작위|설계|대상자|설문|조사|인터뷰|분석하였다|시행하였다|실시하였다/;
  const RESULT_RE = /(p\s*[<>=≤≥]\s*0?\.\d|95\s*%\s*CI|\bCI\b|\bn\s*=|\d+(?:\.\d+)?\s*%|significantly|reduced|increased|improved|decreased|higher|lower|associated with|HbA1c|OR\s*[=:]|RR\s*[=:]|HR\s*[=:]|β\s*=|\bcorrelat|유의|감소|증가|개선|높았|낮았|나타났)/i;
  const CONCL_RE = /\b(conclusions?|conclude[ds]?|suggest\w*|indicat\w*|recommend\w*|implications?|imply)\b|결론|시사점|제언|시사하는 바/;

  const STAT_RE = /(p\s*[<>=≤≥]\s*0?\.\d+(?:\.\d+)?|n\s*=\s*\d[\d,]*|95\s*%\s*CI\s*[:,]?\s*\[?\s*[-−]?\d+(?:\.\d+)?\s*(?:[-–~,to]+\s*[-−]?\d+(?:\.\d+)?)?\]?|CI\s*[=:]?\s*\[?\s*[-−]?\d+(?:\.\d+)?\s*[-–~,]\s*[-−]?\d+(?:\.\d+)?\]?|(?:OR|RR|HR)\s*=\s*\d+(?:\.\d+)?|α\s*=\s*0?\.\d+|β\s*=\s*-?0?\.\d+|\d+(?:\.\d+)?\s*%|HbA1c[^.;,]{0,22}?\d+(?:\.\d+)?\s*%?)/gi;

  function clean(text) {
    return String(text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function splitSentences(text) {
    const t = text
      .replace(/(\d)\.(\d)/g, '$1\u0001$2')
      .replace(/\b(e\.g|i\.e|vs|et al|No|Fig|Dr|approx)\./gi, m => m.replace('.', '\u0001'));
    return t.split(/(?<=[.!?。])\s+/).map(s => s.replace(/\u0001/g, '.').trim()).filter(Boolean);
  }

  function clip(s, max) {
    s = s.trim();
    if (s.length <= max) return s;
    return s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
  }

  function pickSentences(sentences, maxSent, maxChars) {
    const out = [];
    let len = 0;
    for (const s of sentences) {
      if (out.length >= maxSent) break;
      if (out.length > 0 && len + s.length > maxChars) break;
      out.push(s);
      len += s.length;
    }
    return clip(out.join(' '), maxChars + 20);
  }

  function parseSegments(text) {
    const idx = [];
    let m;
    HEADER_RE.lastIndex = 0;
    while ((m = HEADER_RE.exec(text)) !== null) {
      const label = m[1].toUpperCase();
      idx.push({ label: label, start: m.index, textStart: m.index + m[0].length });
      if (m[0].length === 0) HEADER_RE.lastIndex++;
    }
    const segs = [];
    for (let i = 0; i < idx.length; i++) {
      const end = i + 1 < idx.length ? idx[i + 1].start : text.length;
      const body = text.slice(idx[i].textStart, end).replace(/^[\s:.\-–]+/, '').trim();
      if (body) segs.push({ label: idx[i].label, text: body });
    }
    return segs;
  }

  function extractStats(text) {
    const out = [];
    const re = new RegExp(STAT_RE.source, 'gi');
    let m;
    while ((m = re.exec(text)) !== null) {
      let v = m[0].replace(/\s+/g, ' ').replace(/\s*([<>=≤≥])\s*/g, '$1').replace(/,\s*$/, '').trim();
      if (v.length > 30) v = v.slice(0, 30).trim();
      if (!v) continue;
      if (!out.some(x => x.toLowerCase() === v.toLowerCase())) out.push(v);
      if (out.length >= 4) break;
    }
    return out;
  }

  function extract(abstractRaw) {
    const text = clean(abstractRaw);
    const res = { hasAbstract: !!text, structured: false, parts: [], stats: [], preview: '' };
    if (!text) return res;

    const segs = parseSegments(text);
    const recognized = segs.filter(s => GROUPS.some(g => g.labels.includes(s.label)));

    if (recognized.length >= 2) {
      res.structured = true;
      const order = ['aim', 'methods', 'results', 'conclusion'];
      GROUPS.forEach(g => {
        let pool = segs.filter(s => g.labels.includes(s.label));
        if (!pool.length) return;
        let chosen = pool;
        if (g.key === 'aim') {
          const pref = pool.filter(s => ['OBJECTIVE', 'OBJECTIVES', 'AIM', 'AIMS', 'PURPOSE'].includes(s.label));
          if (pref.length) chosen = pref;
        }
        if (g.key === 'conclusion') {
          const pref = pool.filter(s => /^CONCLUSION/.test(s.label));
          if (pref.length) chosen = pref;
        }
        const sents = splitSentences(chosen.map(s => s.text).join(' '));
        const txt = pickSentences(sents, 2, g.key === 'aim' ? 260 : 230);
        if (txt) res.parts.push({ key: g.key, icon: g.icon, label: g.label, text: txt });
      });
      res.parts.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    }

    // 비구조화 초록 또는 구조화 인식이 부족한 경우: 문장 규칙 기반 3~4줄 요약
    if (res.parts.length < 2) {
      const sents = splitSentences(text);
      const used = new Set();
      const parts = [];
      const pick = (re, fromEnd) => {
        const range = fromEnd ? sents.map((s, i) => i).reverse() : sents.map((s, i) => i);
        for (const i of range) {
          if (used.has(i)) continue;
          if (re.test(sents[i])) { used.add(i); return sents[i]; }
        }
        return '';
      };

      let aimIdx = -1;
      for (let i = 0; i < Math.min(sents.length, 4); i++) { if (AIM_RE.test(sents[i])) { aimIdx = i; break; } }
      if (aimIdx < 0) aimIdx = 0;
      used.add(aimIdx);
      let aim = sents[aimIdx] || '';

      const method = pick(METHOD_RE, false);
      let results = '';
      const rIdx = [];
      for (let i = 0; i < sents.length && rIdx.length < 2; i++) {
        if (used.has(i)) continue;
        if (RESULT_RE.test(sents[i])) { rIdx.push(i); used.add(i); }
      }
      if (rIdx.length) results = pickSentences(rIdx.map(i => sents[i]), 2, 260);
      else { const fallback = pick(RESULT_RE, true); results = fallback; }

      let conclusion = pick(CONCL_RE, true);
      if (!conclusion && sents.length > 1) {
        for (let i = sents.length - 1; i >= 0; i--) { if (!used.has(i)) { used.add(i); conclusion = sents[i]; break; } }
      }

      if (aim) parts.push({ key: 'aim', icon: '🎯', label: '목적', text: clip(aim, 260) });
      if (method) parts.push({ key: 'methods', icon: '👥', label: '방법', text: clip(method, 230) });
      if (results) parts.push({ key: 'results', icon: '📊', label: '결과', text: clip(results, 260) });
      if (conclusion) parts.push({ key: 'conclusion', icon: '✅', label: '결론', text: clip(conclusion, 230) });
      res.structured = false;
      res.parts = parts;
    }

    res.stats = extractStats(text);
    if (res.parts.length) res.preview = res.parts[0].text;
    return res;
  }

  function summaryHtml(kp) {
    if (!kp.hasAbstract) return '';
    const rows = kp.parts.map(p => `<div class="key-row"><span class="key-ico" aria-hidden="true">${p.icon}</span><span class="key-label">${p.label}</span><span class="key-text">${escapeHtml(p.text)}</span></div>`).join('');
    const stats = kp.stats.length ? `<div class="key-stats">${kp.stats.map(s => `<span class="kstat">${escapeHtml(s)}</span>`).join('')}</div>` : '';
    return `<div class="key-rows">${rows}</div>${stats}<div class="key-tools">
      <button class="text-btn small" type="button" data-act="copy-key">핵심만 복사</button>
      <button class="text-btn small" type="button" data-act="copy-ai">한국어로 쉽게 풀기 프롬프트 복사</button>
    </div>`;
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function keyCopyText(paper, kp) {
    const lines = [];
    lines.push('[핵심 요약] ' + (paper.title || ''));
    const meta = [(paper.authors || []).slice(0, 3).join(', ') + ((paper.authors || []).length > 3 ? ' 외' : ''), paper.journal, paper.year].filter(Boolean).join(' · ');
    if (meta) lines.push(meta);
    lines.push('');
    kp.parts.forEach(p => lines.push(`${p.icon} ${p.label}: ${p.text}`));
    if (kp.stats.length) lines.push('• 핵심 수치: ' + kp.stats.join(' | '));
    if (paper.doi) lines.push('DOI: https://doi.org/' + String(paper.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, ''));
    return lines.join('\n');
  }

  function aiPromptText(paper) {
    const abs = clean(paper.abstract).slice(0, 1800);
    const meta = [(paper.authors || []).slice(0, 4).join(', '), paper.journal, paper.year].filter(Boolean).join(' · ');
    return `당신은 간호사·간호대학원생을 돕는 임상연구 해설가입니다. 아래 논문 초록만 근거로 한국어로 정리해 주세요.\n` +
      `1) 핵심 내용을 누구나 이해하기 쉬운 말로 3줄 이내로 정리\n` +
      `2) 내분비 외래 간호 현장에 적용할 수 있는 임상 시사점 2~3가지\n` +
      `3) 연구 설계와 한계를 한 줄씩\n` +
      `4) 어려운 용어는 쉬운 말로 풀어 주세요.\n` +
      `※ 초록에 없는 내용은 지어내지 말고 "초록에 없음"이라고 적어 주세요.\n\n` +
      `제목: ${paper.title || ''}\n저자·학술지·연도: ${meta || '(정보 없음)'}\n\n초록:\n${abs || '(초록 미제공)'}`;
  }

  window.NLKeys = { extract, summaryHtml, keyCopyText, aiPromptText, extractStats, clean };
})();
