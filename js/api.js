/* NurseLab — 학술 DB 실시간 검색 (PubMed E-utilities · OpenAlex · CrossRef) + APA 7판 */
(function () {
  'use strict';

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  async function fetchWithTimeout(url, opts = {}, ms = 15000) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), ms);
    try {
      const res = await fetch(url, Object.assign({ signal: ctrl.signal }, opts));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res;
    } finally { clearTimeout(t); }
  }

  /* ---------- 초록 정리 ---------- */
  function stripHtml(s) {
    return String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  /* ---------- PubMed ----------
   * NCBI E-utilities 는 짧은 간격의 연속 요청에 CORS 헤더 없는 오류로 응답하는 경우가 있어
   * 요청을 한 줄로 세워 400ms 간격으로 보낸다. (esearch → efetch 2회만 사용: efetch XML 에 메타·초록이 모두 있음)
   */
  let eutilsQueue = Promise.resolve();
  function eutilsGet(url) {
    const run = async () => {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        if (attempt > 0) await sleep(800 * attempt);
        try {
          const res = await fetchWithTimeout(url, {}, 20000);
          return await res.text();
        } catch (e) { lastErr = e; }
      }
      throw lastErr || new Error('PubMed 요청 실패');
    };
    const p = eutilsQueue.then(run, run);
    eutilsQueue = p.then(() => sleep(420), () => sleep(420));
    return p;
  }

  async function searchPubMed(query, opts) {
    const max = opts.perSource || 15;
    const base = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const p = new URLSearchParams({ db: 'pubmed', term: query, retmode: 'json', retmax: String(max), sort: opts.sort === 'latest' ? 'pub_date' : 'relevance', tool: 'nurselab' });
    if (opts.fromYear) {
      p.set('datetype', 'pdat');
      p.set('mindate', opts.fromYear + '/01/01');
      p.set('maxdate', (new Date().getFullYear() + 1) + '/12/31');
    }
    const sTxt = await eutilsGet(base + 'esearch.fcgi?' + p.toString());
    let sJson;
    try { sJson = JSON.parse(sTxt); } catch (e) { throw new Error('PubMed 응답 형식 오류'); }
    const ids = (sJson.esearchresult && sJson.esearchresult.idlist) || [];
    if (!ids.length) return [];

    const xmlRes = await eutilsGet(base + 'efetch.fcgi?db=pubmed&retmode=xml&id=' + ids.slice(0, max).join(','));
    const out = [];
    try {
      const doc = new DOMParser().parseFromString(xmlRes, 'text/xml');
      doc.querySelectorAll('PubmedArticle').forEach(art => {
        const pmidEl = art.querySelector('MedlineCitation > PMID');
        const pmid = (pmidEl && pmidEl.textContent || '').trim();
        if (!pmid) return;
        const artEl = art.querySelector('Article');
        if (!artEl) return;
        const titleEl = artEl.querySelector('ArticleTitle');
        const title = (titleEl ? titleEl.textContent : '').replace(/\s+/g, ' ').replace(/\.$/, '').trim();
        const absParts = [];
        artEl.querySelectorAll('Abstract > AbstractText').forEach(a => {
          const label = a.getAttribute('Label');
          const txt = (a.textContent || '').replace(/\s+/g, ' ').trim();
          if (txt) absParts.push((label ? label + ': ' : '') + txt);
        });
        const authors = [];
        artEl.querySelectorAll('AuthorList > Author').forEach(a => {
          const ln = a.querySelector('LastName'), fn = a.querySelector('ForeName'), cn = a.querySelector('CollectiveName');
          if (ln) authors.push({ family: ln.textContent.trim(), given: (fn && fn.textContent.trim()) || '' });
          else if (cn) authors.push({ collective: cn.textContent.trim() });
        });
        const jTitle = artEl.querySelector('Journal > Title'), jAbbr = artEl.querySelector('Journal > ISOAbbreviation');
        const journal = (jTitle && jTitle.textContent.trim()) || (jAbbr && jAbbr.textContent.trim()) || '';
        const pubDate = artEl.querySelector('JournalIssue > PubDate');
        let year = '';
        if (pubDate) {
          const y = pubDate.querySelector('Year');
          year = y ? y.textContent.trim() : ((pubDate.querySelector('MedlineDate') && pubDate.querySelector('MedlineDate').textContent.match(/\d{4}/) || [''])[0]);
        }
        if (!year) { const ad = artEl.querySelector('ArticleDate Year'); if (ad) year = ad.textContent.trim(); }
        const vol = artEl.querySelector('JournalIssue > Volume');
        const iss = artEl.querySelector('JournalIssue > Issue');
        const pgn = artEl.querySelector('Pagination > MedlinePgn');
        let pages = pgn ? pgn.textContent.trim() : '';
        if (!pages) {
          const sp = artEl.querySelector('Pagination > StartPage'), ep = artEl.querySelector('Pagination > EndPage');
          if (sp) pages = sp.textContent.trim() + (ep ? '-' + ep.textContent.trim() : '');
        }
        let doi = '';
        artEl.querySelectorAll('ELocationID').forEach(el => { if (!doi && (el.getAttribute('EIdType') || '').toLowerCase() === 'doi') doi = el.textContent.trim(); });
        let pmc = '';
        art.querySelectorAll('PubmedData > ArticleIdList > ArticleId').forEach(el => {
          const t = (el.getAttribute('IdType') || '').toLowerCase();
          if (t === 'doi' && !doi) doi = el.textContent.trim();
          if (t === 'pmc') pmc = el.textContent.trim();
        });
        const display = authors.map(a => a.collective ? a.collective : (a.given ? a.given + ' ' + a.family : a.family));
        out.push({
          id: 'pmid:' + pmid,
          source: 'PubMed',
          title: title,
          authors: display,
          apaAuthors: formatApaAuthors(authors),
          journal: journal,
          year: year,
          volume: vol ? vol.textContent.trim() : '',
          issue: iss ? iss.textContent.trim() : '',
          pages: pages,
          citations: null,
          abstract: absParts.join(' '),
          doi: doi,
          pmid: pmid,
          oaUrl: '',
          links: {
            pubmed: 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/',
            doi: doi ? 'https://doi.org/' + doi : '',
            pmc: pmc ? 'https://www.ncbi.nlm.nih.gov/pmc/articles/' + pmc + '/' : ''
          }
        });
      });
    } catch (e) { throw new Error('PubMed 결과를 읽지 못했습니다'); }
    return out.filter(p => p.title);
  }

  /* ---------- OpenAlex ---------- */
  function invertAbstract(inv) {
    if (!inv) return '';
    const arr = [];
    Object.keys(inv).forEach(word => {
      (inv[word] || []).forEach(pos => { arr[pos] = word; });
    });
    return arr.filter(Boolean).join(' ');
  }

  function splitDisplayName(name) {
    // "Ji Hye Kim" → family Kim, given "Ji Hye" (근사치)
    const parts = String(name || '').trim().split(/\s+/);
    if (parts.length <= 1) return { collective: name || 'Unknown' };
    const family = parts.pop();
    return { family: family, given: parts.join(' ') };
  }

  async function searchOpenAlex(query, opts) {
    const p = new URLSearchParams();
    p.set('search', query);
    p.set('per-page', String(opts.perSource || 15));
    p.set('mailto', 'nurselab.workspace@gmail.com');
    const filters = [];
    if (opts.fromYear) filters.push('from_publication_date:' + opts.fromYear + '-01-01');
    if (opts.sort === 'latest') p.set('sort', 'publication_date:desc');
    else if (opts.sort === 'cited') p.set('sort', 'cited_by_count:desc');
    else p.set('sort', 'relevance_score:desc');
    if (filters.length) p.set('filter', filters.join(','));
    const res = await fetchWithTimeout('https://api.openalex.org/works?' + p.toString());
    const json = await res.json();
    return (json.results || []).map(w => {
      const rawAuthors = (w.authorships || []).map(a => a.author && a.author.display_name).filter(Boolean);
      const authorObjs = rawAuthors.map(splitDisplayName);
      const biblio = w.biblio || {};
      const doi = (w.doi || '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
      const pmid = w.ids && w.ids.pmid ? String(w.ids.pmid).replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//, '') : '';
      return {
        id: 'oa:' + (w.id || '').split('/').pop(),
        source: 'OpenAlex',
        title: w.display_name || w.title || '',
        authors: rawAuthors,
        apaAuthors: formatApaAuthors(authorObjs),
        journal: (w.primary_location && w.primary_location.source && w.primary_location.source.display_name) || '',
        year: w.publication_year ? String(w.publication_year) : '',
        volume: biblio.volume || '',
        issue: biblio.issue || '',
        pages: biblio.first_page ? (biblio.first_page + (biblio.last_page && biblio.last_page !== biblio.first_page ? '–' + biblio.last_page : '')) : '',
        citations: typeof w.cited_by_count === 'number' ? w.cited_by_count : null,
        abstract: invertAbstract(w.abstract_inverted_index),
        doi: doi,
        pmid: pmid,
        oaUrl: (w.open_access && w.open_access.oa_url) || (w.best_oa_location && w.best_oa_location.pdf_url) || '',
        links: {
          pubmed: pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/' : '',
          doi: doi ? 'https://doi.org/' + doi : '',
          openalex: w.id || ''
        }
      };
    }).filter(p => p.title);
  }

  /* ---------- CrossRef ---------- */
  async function searchCrossRef(query, opts) {
    const p = new URLSearchParams();
    p.set('query', query);
    p.set('rows', String(opts.perSource || 12));
    const filters = ['type:journal-article'];
    if (opts.fromYear) filters.push('from-pub-date:' + opts.fromYear + '-01-01');
    p.set('filter', filters.join(','));
    if (opts.sort === 'latest') { p.set('sort', 'published'); p.set('order', 'desc'); }
    else if (opts.sort === 'cited') { p.set('sort', 'is-referenced-by-count'); p.set('order', 'desc'); }
    p.set('select', 'DOI,title,author,container-title,issued,published,is-referenced-by-count,abstract,volume,issue,page,URL');
    const res = await fetchWithTimeout('https://api.crossref.org/works?' + p.toString());
    const json = await res.json();
    const items = (json.message && json.message.items) || [];
    return items.map(it => {
      const authorObjs = (it.author || []).map(a => a.family ? { family: a.family, given: a.given || '' } : { collective: a.name || '' });
      const issued = (it.issued && it.issued['date-parts'] && it.issued['date-parts'][0]) || [];
      const title = (it.title && it.title[0]) || '';
      const doi = it.DOI || '';
      return {
        id: 'doi:' + doi,
        source: 'CrossRef',
        title: stripHtml(title),
        authors: authorObjs.map(a => a.collective ? a.collective : (a.given ? a.given + ' ' + a.family : a.family)),
        apaAuthors: formatApaAuthors(authorObjs),
        journal: (it['container-title'] && it['container-title'][0]) || '',
        year: issued[0] ? String(issued[0]) : '',
        volume: it.volume || '',
        issue: it.issue || '',
        pages: it.page || '',
        citations: typeof it['is-referenced-by-count'] === 'number' ? it['is-referenced-by-count'] : null,
        abstract: stripHtml(it.abstract || ''),
        doi: doi,
        pmid: '',
        oaUrl: '',
        links: {
          doi: doi ? 'https://doi.org/' + doi : '',
          crossref: it.URL || ''
        }
      };
    }).filter(p => p.title);
  }

  /* ---------- APA 7판 ---------- */
  function initialsOf(given) {
    return String(given || '').split(/[\s.\-]+/).filter(Boolean)
      .map(w => w[0].toUpperCase() + '.').join(' ');
  }

  function formatApaAuthors(objs) {
    const list = (objs || []).filter(Boolean).map(a => {
      if (a.collective) return a.collective;
      const init = initialsOf(a.given);
      return init ? a.family + ', ' + init : a.family;
    });
    if (!list.length) return '';
    if (list.length === 1) return list[0];
    if (list.length === 2) return list[0] + ', & ' + list[1];
    if (list.length <= 20) return list.slice(0, -1).join(', ') + ', & ' + list[list.length - 1];
    return list.slice(0, 19).join(', ') + ', . . . ' + list[list.length - 1];
  }

  function apaReference(p) {
    const authors = p.apaAuthors || (p.authors || []).join(', ');
    const year = p.year ? '(' + p.year + ').' : '(n.d.).';
    const title = (p.title || '').replace(/\.$/, '');
    let s = (authors ? authors + ' ' : '') + year + ' ' + title + '.';
    if (p.journal) {
      s += ' ' + p.journal;
      if (p.volume) s += ', ' + p.volume + (p.issue ? '(' + p.issue + ')' : '');
      if (p.pages) s += ', ' + p.pages;
      s += '.';
    }
    if (p.doi) s += ' https://doi.org/' + p.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  function apaInText(p) {
    const fams = (p.authors || []).map(n => {
      const parts = String(n).trim().split(/\s+/);
      return parts[parts.length - 1] || n;
    }).filter(Boolean);
    const year = p.year || 'n.d.';
    if (!fams.length) return '(Unknown, ' + year + ')';
    if (fams.length === 1) return '(' + fams[0] + ', ' + year + ')';
    if (fams.length === 2) return '(' + fams[0] + ' & ' + fams[1] + ', ' + year + ')';
    return '(' + fams[0] + ' et al., ' + year + ')';
  }

  /* ---------- 통합 검색 ---------- */
  async function search(query, opts) {
    const tasks = [];
    if (opts.source === 'all' || opts.source === 'pubmed') tasks.push({ name: 'PubMed', p: searchPubMed(query, opts) });
    if (opts.source === 'all' || opts.source === 'openalex') tasks.push({ name: 'OpenAlex', p: searchOpenAlex(query, opts) });
    if (opts.source === 'crossref') tasks.push({ name: 'CrossRef', p: searchCrossRef(query, opts) });

    const settled = await Promise.allSettled(tasks.map(t => t.p));
    const errors = [];
    const merged = [];
    const seen = new Set();
    settled.forEach((r, i) => {
      if (r.status === 'rejected') { errors.push(tasks[i].name + ' 응답 없음'); return; }
      (r.value || []).forEach(item => {
        const key = (item.doi ? 'doi:' + item.doi.toLowerCase() : '') || (item.pmid ? 'pmid:' + item.pmid : '') || item.title.toLowerCase().slice(0, 80);
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(item);
      });
    });
    // 통합(전체) 검색: 관련도 순으로 소스가 골고루 섞이도록 순환 배치
    if (opts.source === 'all' && tasks.length > 1) {
      const buckets = tasks.map((t, i) => settled[i].status === 'fulfilled' ? (settled[i].value || []) : []);
      const byId = new Map(merged.map(m => [m, true]));
      const used = new Set();
      const order = [];
      let idx = 0;
      while (order.length < merged.length) {
        let added = false;
        for (const b of buckets) {
          while (idx < b.length) {
            const it = b[idx++];
            if (byId.has(it) && !used.has(it)) { used.add(it); order.push(it); added = true; break; }
          }
        }
        if (!added) break;
      }
      // 누락분 보충
      merged.forEach(m => { if (!used.has(m)) order.push(m); });
      if (opts.sort === 'cited') order.sort((a, b) => (b.citations || 0) - (a.citations || 0));
      if (opts.sort === 'latest') order.sort((a, b) => (parseInt(b.year) || 0) - (parseInt(a.year) || 0));
      return { items: order, errors };
    }
    return { items: merged, errors };
  }

  window.NLApi = { search, searchPubMed, searchOpenAlex, searchCrossRef, apaReference, apaInText, formatApaAuthors };
})();
