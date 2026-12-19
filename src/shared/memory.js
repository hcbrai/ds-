(function (root) {
  'use strict';
  const DSM = (root.DSM = root.DSM || {});

  const STOP = new Set([
    '的', '了', '是', '我', '你', '他', '她', '它', '在', '有', '和', '就', '不', '人', '都', '一', '一个',
    '这', '那', '与', '及', '或', '也', '很', '到', '说', '要', '会', '着', '过', '吗', '呢', '吧', '啊',
    '请', '把', '被', '给', '从', '对', '为', '以', '而', '且', '但', '如果', '可以', '什么', '怎么',
    '如何', '为什么', '一下', '这个', '那个', '我们', '你们', '他们', '自己', '已经', '还是',
    'the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'is', 'are', 'for', 'on', 'with', 'it', 'this',
    'that', 'i', 'you', 'we', 'my', 'your', 'do', 'does', 'did', 'have', 'has', 'had'
  ]);

  const CATEGORY_LABELS = {
    preference: '偏好',
    fact: '事实',
    decision: '决定',
    lesson: '教训',
    note: '笔记',
    qa: '问答'
  };

  const CATEGORY_ORDER = ['preference', 'fact', 'decision', 'lesson', 'qa', 'note'];

  function hasCategory(cat) {
    return typeof cat === 'string' && Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, cat);
  }

  function createId() {
    const t = Date.now().toString(36).padStart(9, '0');
    const r = Math.random().toString(36).slice(2, 10).padEnd(8, '0');
    return ('m' + t + r).slice(0, 26);
  }

  function hash(str) {
    const s = String(str || '');
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function normalizeText(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function titleFrom(text, max) {
    const limit = max || 48;
    const line = normalizeText(text).split('\n').find(function (l) { return l.trim().length > 0; }) || '未命名记忆';
    return line.length > limit ? line.slice(0, limit) + '…' : line;
  }

  function snippet(text, max) {
    const limit = max || 140;
    const s = normalizeText(text).replace(/\n+/g, ' ');
    return s.length > limit ? s.slice(0, limit) + '…' : s;
  }

  function tokenize(text) {
    const s = normalizeText(text).toLowerCase();
    const out = [];
    const words = s.match(/[a-z0-9_]+/g) || [];
    for (const w of words) if (w.length > 1 && !STOP.has(w)) out.push(w);
    const han = s.match(/[\u4e00-\u9fff]+/g) || [];
    for (const seg of han) {
      for (let i = 0; i < seg.length; i++) {
        const c = seg[i];
        if (!STOP.has(c)) out.push(c);
        if (i < seg.length - 1) {
          const bg = seg.slice(i, i + 2);
          if (!STOP.has(bg)) out.push(bg);
        }
      }
    }
    return out;
  }

  function singleText(item) {
    if (!item) return '';
    if (item.kind === 'qa' && item.question) {
      return '问：' + item.question + (item.answer ? '\n答：' + item.answer : '');
    }
    return item.content || item.title || '';
  }

  function inferCategory(kind, text) {
    if (kind === 'qa') return 'qa';
    const s = normalizeText(text);
    if (/我喜欢|我偏好|我更喜欢|我习惯|以后都|以后一律|以后请|每次都|请总是|请始终|不要用|别用|叫我|称呼我|回答(要|尽量)|偏好|习惯/.test(s)) return 'preference';
    if (/决定|采用|选用|方案定|最终用|就按|确定为/.test(s)) return 'decision';
    if (/教训|踩坑|避免|下次不要|不要再|注意不要|别再|失误/.test(s)) return 'lesson';
    if (/我是|我的|我在|我用|我负责|项目叫|名字|事实/.test(s)) return 'fact';
    return 'note';
  }

  const SEGMENTER = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
    ? new Intl.Segmenter('zh', { granularity: 'word' })
    : null;

  function wordSegments(text) {
    const s = normalizeText(text);
    if (SEGMENTER) {
      const out = [];
      for (const seg of SEGMENTER.segment(s)) {
        if (seg.isWordLike) out.push(String(seg.segment).toLowerCase());
      }
      return out;
    }
    return tokenize(s).filter(function (t) { return t.length >= 2; });
  }

  function inferTags(text, max) {
    const toks = wordSegments(text).filter(function (t) { return t.length >= 2 && !STOP.has(t); });
    const freq = new Map();
    toks.forEach(function (t) { freq.set(t, (freq.get(t) || 0) + 1); });
    return Array.from(freq.entries())
      .sort(function (a, b) {
        if (b[1] !== a[1]) return b[1] - a[1];
        if (b[0].length !== a[0].length) return b[0].length - a[0].length;
        return a[0] < b[0] ? -1 : 1;
      })
      .slice(0, max || 4)
      .map(function (x) { return x[0]; });
  }

  function decayWeight(item, now, halfLifeDays) {
    const t = Math.max(item.updatedAt || 0, item.lastUsedAt || 0, item.createdAt || 0);
    if (!t) return 1;
    const ageDays = Math.max(0, ((now || Date.now()) - t) / 86400000);
    const half = halfLifeDays > 0 ? halfLifeDays : 30;
    return Math.pow(0.5, ageDays / half);
  }

  function parseTags(input) {
    if (Array.isArray(input)) {
      return input.map(function (s) { return normalizeText(s); }).filter(Boolean).slice(0, 12);
    }
    return normalizeText(input)
      .split(/[、,，;；\s]+/)
      .map(function (s) { return s.trim(); })
      .filter(Boolean)
      .slice(0, 12);
  }

  function makeItem(input) {
    const src = input || {};
    const kind = src.kind === 'qa' ? 'qa' : 'note';
    const content = normalizeText(src.content || '');
    const question = normalizeText(src.question || '');
    const answer = normalizeText(src.answer || '');
    const now = Date.now();
    const baseText = kind === 'qa' ? (question + '\n' + answer) : content;
    const category = hasCategory(src.category) ? src.category : inferCategory(kind, baseText);
    const tags = Array.isArray(src.tags) && src.tags.length
      ? src.tags.slice(0, 12).map(String)
      : inferTags(baseText, 4);
    return {
      id: src.id || createId(),
      key: src.key || hash(kind === 'qa' ? question.slice(0, 300) : content.slice(0, 300)),
      kind: kind,
      category: category,
      title: normalizeText(src.title || '') || titleFrom(kind === 'qa' ? question : content),
      content: content,
      question: question,
      answer: answer,
      tags: tags,
      pinned: !!src.pinned,
      usage: src.usage || 0,
      revisions: Array.isArray(src.revisions) ? src.revisions.slice(-5) : [],
      createdAt: src.createdAt || now,
      updatedAt: now,
      lastUsedAt: src.lastUsedAt || 0,
      sourceUrl: src.sourceUrl || ''
    };
  }

  function dedupeKey(item) {
    return item && item.key ? item.key : hash((item && item.content) || '');
  }

  function recency(item) {
    const ageDays = (Date.now() - (item.createdAt || Date.now())) / 86400000;
    return Math.max(0, 0.05 - ageDays * 0.0005);
  }

  function score(item, query) {
    const q = new Set(tokenize(query));
    if (!q.size) return (item.pinned ? 1 : 0) + recency(item);
    const hay = [item.title || '', item.content || '', item.question || '', item.answer || '', (item.tags || []).join(' ')].join(' ');
    const t = tokenize(hay);
    const seen = new Set();
    let hits = 0;
    for (const tok of t) {
      if (q.has(tok) && !seen.has(tok)) { hits++; seen.add(tok); }
    }
    if (!hits) return 0;
    const pin = item.pinned ? 0.12 : 0;
    return Math.min(1, hits / q.size + pin + recency(item));
  }

  function docTokens(item) {
    return tokenize([
      item.title || '',
      item.content || '',
      item.question || '',
      item.answer || '',
      (item.tags || []).join(' ')
    ].join(' '));
  }

  function buildStats(items) {
    const df = new Map();
    let totalLen = 0;
    const docs = items.map(function (item) {
      const toks = docTokens(item);
      totalLen += toks.length;
      const seen = new Set();
      toks.forEach(function (t) {
        if (!seen.has(t)) {
          seen.add(t);
          df.set(t, (df.get(t) || 0) + 1);
        }
      });
      return { item: item, toks: toks };
    });
    return { docs: docs, df: df, avgLen: totalLen / Math.max(1, docs.length), n: items.length };
  }

  function bm25One(doc, qTokens, stats) {
    const k1 = 1.2;
    const b = 0.75;
    const tf = new Map();
    doc.toks.forEach(function (t) { tf.set(t, (tf.get(t) || 0) + 1); });
    let s = 0;
    qTokens.forEach(function (t) {
      const f = tf.get(t) || 0;
      if (!f) return;
      const df = stats.df.get(t) || 0;
      const idf = Math.log(1 + (stats.n - df + 0.5) / (df + 0.5));
      s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * doc.toks.length / Math.max(1, stats.avgLen)));
    });
    return s;
  }

  function rank(items, query, opts) {
    const list = Array.isArray(items) ? items.filter(function (x) { return x && !x.superseded; }) : [];
    const o = opts || {};
    const now = o.now || Date.now();
    const halfLife = o.halfLifeDays || 30;
    const q = normalizeText(query);
    const qTokens = Array.from(new Set(tokenize(q)));
    const qLower = q.toLowerCase();
    const stats = buildStats(list);
    const scored = stats.docs.map(function (doc) {
      const item = doc.item;
      const w = decayWeight(item, now, halfLife);
      let rel = 0;
      if (qTokens.length) {
        rel = bm25One(doc, qTokens, stats);
        const title = String(item.title || '').toLowerCase();
        if (qLower && title.indexOf(qLower) >= 0) rel += 1.5;
      }
      const pin = item.pinned ? 1 : 0;
      const catBoost = item.category === 'preference' ? 0.15 : 0;
      let s;
      if (qTokens.length) {
        s = rel * 2 + pin * 0.6 + catBoost + w * 0.2 + Math.min(item.usage || 0, 20) * 0.005;
      } else {
        s = pin * 100 + catBoost * 10 + w * 5 + Math.min(item.usage || 0, 20) * 0.01;
      }
      return { item: item, score: s, rel: rel, weight: w };
    });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if ((b.item.updatedAt || 0) !== (a.item.updatedAt || 0)) return (b.item.updatedAt || 0) - (a.item.updatedAt || 0);
      return String(b.item.id).localeCompare(String(a.item.id));
    });
    return qTokens.length ? scored.filter(function (x) { return x.rel > 0; }) : scored;
  }

  function search(items, query, limit) {
    return rank(items, query, {}).slice(0, limit || 20).map(function (x) { return x.item; });
  }

  function categoryLabel(cat) {
    return CATEGORY_LABELS[cat] || CATEGORY_LABELS.note;
  }

  // DeepSeek 网页版已确认的路由：新对话为根路径，已有对话为 /a/chat/s/ 加对话ID。
  function isNewChatPath(pathname) {
    const p = String(pathname || '').split(/[?#]/)[0];
    return p === '' || /^\/+$/.test(p);
  }

  function normalizeMode(mode) {
    if (mode === 'full' || mode === 'prefix') return 'full';
    if (mode === 'reminder') return 'reminder';
    return 'map';
  }

  function coreItems(items) {
    return items.filter(function (it) { return it.pinned || it.category === 'preference'; })
      .sort(function (a, b) {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (a.createdAt || 0) - (b.createdAt || 0);
      })
      .slice(0, 8);
  }

  function buildMap(items) {
    const byCat = new Map();
    items.forEach(function (it) {
      const cat = hasCategory(it.category) ? it.category : 'note';
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(it);
    });
    const lines = [];
    CATEGORY_ORDER.forEach(function (cat) {
      const arr = byCat.get(cat);
      if (!arr || !arr.length) return;
      const latest = arr.reduce(function (m, it) { return Math.max(m, it.updatedAt || 0); }, 0);
      const tagFreq = new Map();
      arr.forEach(function (it) {
        const seen = new Set();
        wordSegments(singleText(it)).forEach(function (t) {
          if (t.length < 2 || STOP.has(t) || seen.has(t)) return;
          seen.add(t);
          tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
        });
      });
      const keys = Array.from(tagFreq.entries())
        .sort(function (a, b) {
          if (b[1] !== a[1]) return b[1] - a[1];
          if (b[0].length !== a[0].length) return b[0].length - a[0].length;
          return a[0] < b[0] ? -1 : 1;
        })
        .slice(0, 4)
        .map(function (x) { return x[0]; });
      const date = latest ? new Date(latest).toISOString().slice(5, 10) : '';
      lines.push('- ' + categoryLabel(cat) + '（' + arr.length + ' 条' + (date ? ' · ' + date + ' 更新' : '') + '）' + (keys.length ? '：' + keys.join('、') : ''));
    });
    return lines;
  }

  function itemLine(item) {
    if (item.kind === 'qa' && item.question) {
      return '**问**：' + snippet(item.question, 300) + (item.answer ? '\n   **答**：' + snippet(item.answer, 400) : '');
    }
    return snippet(item.content || item.title, 400);
  }

  function buildInjection(opts) {
    const o = opts || {};
    const all = (o.items || []).filter(function (it) { return it && !it.superseded; });
    const settings = o.settings || {};
    const mode = normalizeMode(settings.injectMode);
    if (mode === 'reminder') return { text: '', picked: [], mode: mode };
    if (!all.length) return { text: '', picked: [], mode: mode };

    const budget = Math.max(400, Number(settings.injectBudget) || 2400);
    const maxInject = Math.max(1, Math.min(100, Number(settings.maxInject) || 5));
    const query = normalizeText(o.query || '');
    const header = '### 长期记忆';
    const protocol = '> 使用说明：以下是本机长期记忆，与当前问题相关时直接参考，不必逐条复述；不需要可整段删除。';

    const picked = [];
    const pickedIds = new Set();
    const sections = [];

    const core = mode === 'map' ? coreItems(all) : [];
    const coreLines = core.map(function (it) {
      return '- ' + snippet(singleText(it).replace(/\n/g, ' '), 100);
    });
    const mapLines = mode === 'map' ? buildMap(all) : [];

    let used = header.length + 1 + protocol.length + 1;

    if (coreLines.length) {
      const coreSection = '#### 核心记忆\n' + coreLines.join('\n');
      if (used + coreSection.length + 4 <= budget) {
        sections.push(coreSection);
        used += coreSection.length + 2;
        core.forEach(function (it) { pickedIds.add(it.id); });
      }
    }

    if (mapLines.length) {
      const mapSection = '#### 记忆地图\n' + mapLines.join('\n');
      if (used + mapSection.length + 4 <= budget) {
        sections.push(mapSection);
        used += mapSection.length + 2;
      }
    }

    let ranked;
    if (mode === 'full') {
      ranked = all.slice().sort(function (a, b) {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
    } else {
      ranked = rank(all, query, { halfLifeDays: settings.halfLifeDays || 30 }).map(function (x) { return x.item; });
    }

    const entryLines = [];
    for (const item of ranked) {
      if (pickedIds.has(item.id)) continue;
      if (picked.length >= maxInject) break;
      const line = (picked.length + 1) + '. ' + itemLine(item);
      if (used + line.length + 2 > budget) {
        if (!picked.length) {
          const room = budget - used - 4;
          if (room > 30) {
            entryLines.push('1. ' + snippet(singleText(item), room));
            picked.push(item);
            pickedIds.add(item.id);
            used += room;
          }
        }
        break;
      }
      entryLines.push(line);
      picked.push(item);
      pickedIds.add(item.id);
      used += line.length + 2;
    }

    if (entryLines.length) {
      sections.push((mode === 'full' ? '#### 全部记忆' : '#### 相关记忆') + '\n' + entryLines.join('\n'));
    }

    const text = [header, '', protocol, '', sections.join('\n\n')].join('\n').trim();
    return { text: text, picked: picked, map: mapLines, mode: mode };
  }

  function formatForInject(items, mode) {
    const arr = Array.isArray(items) ? items : [];
    if (!arr.length) return '';
    if (mode === 'reminder') return '';
    const lines = [];
    if (mode === 'prefix') {
      lines.push('### 历史记忆', '');
      arr.forEach(function (it, i) {
        lines.push((i + 1) + '. ' + normalizeText(it.content || it.answer || it.title));
      });
    } else {
      lines.push('### 长期记忆（供参考，不需要可删除本段）', '');
      arr.forEach(function (it, i) {
        if (it.kind === 'qa' && it.question) {
          lines.push((i + 1) + '. **问**：' + snippet(it.question, 300));
          if (it.answer) lines.push('   **答**：' + snippet(it.answer, 300));
        } else {
          lines.push((i + 1) + '. ' + snippet(it.content || it.title, 400));
        }
      });
    }
    return lines.join('\n');
  }

  DSM.memory = {
    createId: createId,
    hash: hash,
    normalizeText: normalizeText,
    titleFrom: titleFrom,
    snippet: snippet,
    tokenize: tokenize,
    singleText: singleText,
    score: score,
    search: search,
    rank: rank,
    decayWeight: decayWeight,
    inferCategory: inferCategory,
    inferTags: inferTags,
    parseTags: parseTags,
    hasCategory: hasCategory,
    categoryLabel: categoryLabel,
    normalizeMode: normalizeMode,
    isNewChatPath: isNewChatPath,
    buildMap: buildMap,
    buildInjection: buildInjection,
    makeItem: makeItem,
    dedupeKey: dedupeKey,
    formatForInject: formatForInject,
    CATEGORY_LABELS: CATEGORY_LABELS,
    CATEGORY_ORDER: CATEGORY_ORDER,
    STOP: STOP
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DSM.memory;
})(typeof globalThis !== 'undefined' ? globalThis : this);
