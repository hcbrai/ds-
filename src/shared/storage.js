(function (root) {
  'use strict';
  const DSM = (root.DSM = root.DSM || {});
  const memory = DSM.memory || (typeof require === 'function' ? require('./memory.js') : null);

  const KEY_MEM = 'ds.longterm.memories.v2';
  const KEY_MEM_V1 = 'ds.longterm.memories.v1';
  const KEY_SET = 'ds.longterm.settings.v1';
  const KEY_AUDIT = 'ds.longterm.audit.v1';

  const DEFAULT_SETTINGS = {
    autoCapture: true,
    autoInject: true,
    injectMode: 'map',
    injectBudget: 2400,
    maxInject: 5,
    maxMemories: 500,
    captureAssistant: true,
    halfLifeDays: 30,
    decayThreshold: 0.15
  };

  const KV = (function () {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        get: function (keys) {
          return new Promise(function (res) { chrome.storage.local.get(keys, res); });
        },
        set: function (obj) {
          return new Promise(function (res) { chrome.storage.local.set(obj, res); });
        },
        remove: function (keys) {
          return new Promise(function (res) { chrome.storage.local.remove(keys, res); });
        }
      };
    }
    const map = new Map();
    return {
      get: function (keys) {
        const out = {};
        (Array.isArray(keys) ? keys : [keys]).forEach(function (k) { if (map.has(k)) out[k] = map.get(k); });
        return Promise.resolve(out);
      },
      set: function (obj) {
        Object.keys(obj).forEach(function (k) { map.set(k, obj[k]); });
        return Promise.resolve();
      },
      remove: function (keys) {
        (Array.isArray(keys) ? keys : [keys]).forEach(function (k) { map.delete(k); });
        return Promise.resolve();
      }
    };
  })();

  function normalizeSettings(s) {
    const out = Object.assign({}, DEFAULT_SETTINGS, s || {});
    if (out.injectMode === 'reference') out.injectMode = 'map';
    if (out.injectMode === 'prefix') out.injectMode = 'full';
    out.injectMode = memory.normalizeMode(out.injectMode);
    out.injectBudget = Math.max(400, Math.min(20000, Number(out.injectBudget) || 2400));
    out.maxInject = Math.max(1, Math.min(100, Number(out.maxInject) || 5));
    out.maxMemories = Math.max(10, Math.min(5000, Number(out.maxMemories) || 500));
    out.halfLifeDays = Math.max(1, Math.min(3650, Number(out.halfLifeDays) || 30));
    out.decayThreshold = Math.max(0, Math.min(1, Number(out.decayThreshold)));
    if (isNaN(out.decayThreshold)) out.decayThreshold = DEFAULT_SETTINGS.decayThreshold;
    out.autoCapture = !!out.autoCapture;
    out.autoInject = !!out.autoInject;
    out.captureAssistant = !!out.captureAssistant;
    return out;
  }

  async function getSettings() {
    const data = await KV.get(KEY_SET);
    return normalizeSettings(data[KEY_SET]);
  }

  function setSettings(patch) {
    return getSettings().then(function (cur) {
      const next = normalizeSettings(Object.assign({}, cur, patch || {}));
      return KV.set({ [KEY_SET]: next }).then(function () { return next; });
    });
  }

  async function audit(type, detail) {
    const data = await KV.get(KEY_AUDIT);
    const log = Array.isArray(data[KEY_AUDIT]) ? data[KEY_AUDIT] : [];
    log.unshift({ type: type, at: Date.now(), detail: detail || '' });
    await KV.set({ [KEY_AUDIT]: log.slice(0, 200) });
  }

  async function getAudit() {
    const data = await KV.get(KEY_AUDIT);
    return Array.isArray(data[KEY_AUDIT]) ? data[KEY_AUDIT].slice() : [];
  }

  function revivable(raw) {
    const item = memory.makeItem(raw);
    if (raw.createdAt) item.createdAt = raw.createdAt;
    if (raw.updatedAt) item.updatedAt = raw.updatedAt;
    if (raw.usage) item.usage = raw.usage;
    if (raw.lastUsedAt) item.lastUsedAt = raw.lastUsedAt;
    if (raw.key) item.key = raw.key;
    return item;
  }

  async function getMemories() {
    const data = await KV.get([KEY_MEM, KEY_MEM_V1]);
    let arr = data[KEY_MEM];
    if (!Array.isArray(arr)) {
      const old = data[KEY_MEM_V1];
      if (Array.isArray(old) && old.length) {
        arr = old.map(revivable);
        await KV.set({ [KEY_MEM]: arr });
      } else {
        arr = [];
      }
    }
    return arr.slice();
  }

  function saveMemories(list) {
    return KV.set({ [KEY_MEM]: Array.isArray(list) ? list : [] });
  }

  async function addMemory(input) {
    const list = await getMemories();
    const item = memory.makeItem(input);
    const idx = list.findIndex(function (x) { return x.key === item.key; });
    if (idx >= 0) {
      const prev = list[idx];
      if (prev.kind === 'qa' && item.kind === 'qa') {
        if (prev.content === item.content && prev.answer === item.answer) return prev;
        const revisions = (prev.revisions || []).slice(-4);
        revisions.push({ answer: prev.answer, at: prev.updatedAt || prev.createdAt || Date.now() });
        list[idx] = Object.assign({}, prev, {
          answer: item.answer,
          content: item.content,
          title: item.title,
          tags: item.tags,
          category: item.category,
          revisions: revisions,
          updatedAt: item.updatedAt
        });
        await audit('UPDATE', item.title);
        await audit('CONFLICT', '同一提问出现新回答：' + item.title);
      } else {
        if (prev.content === item.content) return prev;
        list[idx] = Object.assign({}, prev, {
          content: item.content,
          title: item.title,
          tags: item.tags,
          category: item.category,
          updatedAt: item.updatedAt
        });
        await audit('UPDATE', item.title);
      }
    } else {
      list.unshift(item);
      await audit('WRITE', item.title);
    }

    const settings = await getSettings();
    let next = list;
    if (list.length > settings.maxMemories) {
      const now = Date.now();
      next = list.slice().sort(function (a, b) {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return memory.decayWeight(b, now, settings.halfLifeDays) - memory.decayWeight(a, now, settings.halfLifeDays);
      }).slice(0, settings.maxMemories);
      await audit('ARCHIVE', '超出上限，按热度淘汰 ' + (list.length - settings.maxMemories) + ' 条');
    }
    await saveMemories(next);
    return item;
  }

  function updateMemory(id, patch) {
    return getMemories().then(function (list) {
      const idx = list.findIndex(function (x) { return x.id === id; });
      if (idx < 0) return null;
      list[idx] = Object.assign({}, list[idx], patch || {}, { updatedAt: Date.now() });
      return saveMemories(list).then(function () { return list[idx]; });
    });
  }

  function editMemory(id, patch) {
    return getMemories().then(function (list) {
      const idx = list.findIndex(function (x) { return x.id === id; });
      if (idx < 0) return null;
      const prev = list[idx];
      const p = patch || {};
      const kind = prev.kind === 'qa' ? 'qa' : 'note';
      const content = p.content !== undefined ? memory.normalizeText(p.content) : prev.content || '';
      const question = p.question !== undefined ? memory.normalizeText(p.question) : prev.question || '';
      const answer = p.answer !== undefined ? memory.normalizeText(p.answer) : prev.answer || '';
      if (kind === 'qa') {
        if (!question) throw new Error('问题不能为空');
      } else if (!content) {
        throw new Error('内容不能为空');
      }
      const textChanged = kind === 'qa'
        ? (question !== (prev.question || '') || answer !== (prev.answer || ''))
        : content !== (prev.content || '');
      const oldAutoTitle = memory.titleFrom(kind === 'qa' ? (prev.question || '') : (prev.content || ''));
      const customTitle = prev.title && prev.title !== oldAutoTitle ? prev.title : '';
      const titleInput = p.title !== undefined ? memory.normalizeText(p.title) : customTitle;
      const title = titleInput || memory.titleFrom(kind === 'qa' ? question : content);
      const tags = p.tags !== undefined
        ? memory.parseTags(p.tags)
        : (textChanged ? memory.inferTags(kind === 'qa' ? question + '\n' + answer : content, 4) : (prev.tags || []));
      const category = (p.category !== undefined && memory.hasCategory(p.category))
        ? p.category
        : (memory.hasCategory(prev.category) ? prev.category : memory.inferCategory(kind, kind === 'qa' ? question : content));
      const newKey = memory.hash(kind === 'qa' ? question.slice(0, 300) : content.slice(0, 300));
      const collision = list.some(function (x) { return x.id !== id && x.key === newKey; });
      const revisions = Array.isArray(prev.revisions) ? prev.revisions.slice(-4) : [];
      revisions.push({
        title: prev.title,
        content: prev.content,
        question: prev.question,
        answer: prev.answer,
        category: prev.category,
        tags: (prev.tags || []).slice(),
        at: prev.updatedAt || prev.createdAt || Date.now()
      });
      const now = Date.now();
      const next = Object.assign({}, prev, {
        kind: kind,
        content: content,
        question: question,
        answer: answer,
        title: title,
        category: category,
        tags: tags,
        key: collision ? prev.key : newKey,
        revisions: revisions,
        updatedAt: now,
        editedAt: now
      });
      list[idx] = next;
      return saveMemories(list).then(function () {
        return audit('EDIT', next.title).then(function () { return next; });
      });
    });
  }

  function deleteMemory(id) {
    return getMemories().then(function (list) {
      const next = list.filter(function (x) { return x.id !== id; });
      return saveMemories(next).then(function () {
        if (next.length !== list.length) audit('FORGET', id);
        return next.length !== list.length;
      });
    });
  }

  function clearMemories() {
    return saveMemories([]).then(function () { return audit('CLEAR', 'all'); });
  }

  function addQa(question, answer, sourceUrl) {
    return addMemory({ kind: 'qa', question: question, answer: answer, sourceUrl: sourceUrl || '' });
  }

  function addNote(content, sourceUrl) {
    return addMemory({ kind: 'note', content: content, sourceUrl: sourceUrl || '' });
  }

  function isoDate(ts) {
    return new Date(ts || Date.now()).toISOString();
  }

  function demoteHeadings(text) {
    return String(text == null ? '' : text).replace(/^### /gm, '#### ');
  }

  function itemToMarkdown(item) {
    const lines = [];
    lines.push('### ' + item.title);
    lines.push('');
    lines.push('- ID：' + item.id);
    lines.push('- 类别：' + (item.category || 'note'));
    if (item.tags && item.tags.length) lines.push('- 标签：' + item.tags.join('、'));
    lines.push('- 置顶：' + (item.pinned ? '是' : '否'));
    lines.push('- 更新：' + isoDate(item.updatedAt));
    lines.push('- 次数：' + (item.usage || 0));
    lines.push('');
    if (item.kind === 'qa') {
      lines.push('**问**：' + demoteHeadings(item.question));
      lines.push('**答**：' + demoteHeadings(item.answer));
    } else {
      lines.push(demoteHeadings(item.content));
    }
    return lines.join('\n');
  }

  async function exportData() {
    const items = await getMemories();
    const pinned = items.filter(function (x) { return x.pinned; });
    const rest = items.filter(function (x) { return !x.pinned; });
    const out = [
      '# DeepSeek 长期记忆备份',
      '',
      '- 导出时间：' + isoDate(Date.now()),
      '- 条目数：' + items.length,
      ''
    ];
    if (pinned.length) {
      out.push('## 置顶', '', pinned.map(itemToMarkdown).join('\n\n'), '');
    }
    if (rest.length) {
      out.push('## 记忆条目', '', rest.map(itemToMarkdown).join('\n\n'), '');
    }
    return out.join('\n').trim() + '\n';
  }

  function parseMetaValue(key, value) {
    const out = {};
    if (key === 'ID') out.id = value;
    else if (key === '类别') out.category = value;
    else if (key === '标签') {
      out.tags = value ? value.split(/[、,，]/).map(function (s) { return s.trim(); }).filter(Boolean) : [];
    } else if (key === '置顶') out.pinned = /^(是|true|1|yes)$/i.test(value);
    else if (key === '更新') {
      const t = Date.parse(value);
      if (!isNaN(t)) out.updatedAt = t;
    } else if (key === '次数') out.usage = Number(value) || 0;
    return out;
  }

  function parseMarkdown(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const items = [];
    let cur = null;
    let inMeta = false;
    let body = [];

    function flush() {
      if (!cur) return;
      const text = body.join('\n').trim();
      const entry = Object.assign({}, cur.meta);
      entry.title = cur.meta.title;
      const qMatch = text.match(/\*\*问\*\*：([\s\S]*?)\n\*\*答\*\*：/);
      const aMatch = text.match(/\*\*答\*\*：([\s\S]*)$/);
      if (qMatch && aMatch) {
        entry.kind = 'qa';
        entry.question = qMatch[1].trim();
        entry.answer = aMatch[1].trim();
      } else {
        entry.kind = 'note';
        entry.content = text;
      }
      items.push(entry);
      cur = null;
      body = [];
    }

    for (const line of lines) {
      const h = line.match(/^### (.+)$/);
      if (h) {
        flush();
        cur = { meta: { title: h[1].trim() }, metaSeen: 0 };
        inMeta = true;
        continue;
      }
      if (!cur) continue;
      if (inMeta) {
        if (line.trim() === '') {
          if (cur.metaSeen === 0) continue;
          inMeta = false;
          continue;
        }
        const m = line.match(/^-\s*([^：:]+)[：:]\s*(.*)$/);
        if (m) {
          Object.assign(cur.meta, parseMetaValue(m[1].trim(), m[2].trim()));
          cur.metaSeen++;
          continue;
        }
        inMeta = false;
      }
      body.push(line);
    }
    flush();
    return items;
  }

  async function importData(input) {
    const raw = String(input == null ? '' : input).trim();
    if (!raw) throw new Error('文件为空');
    let parsed;
    let legacySettings = null;
    if (raw.charAt(0) === '{') {
      const data = JSON.parse(raw);
      if (!data || data.app !== 'ds-longterm-memory') throw new Error('文件格式不匹配');
      parsed = Array.isArray(data.memories) ? data.memories : [];
      legacySettings = data.settings || null;
    } else {
      parsed = parseMarkdown(raw);
      if (!parsed.length) throw new Error('没有识别到记忆条目');
    }
    const existing = await getMemories();
    const byKey = new Map();
    existing.forEach(function (x) { byKey.set(x.key, x); });
    let added = 0;
    parsed.forEach(function (rawItem) {
      const item = revivable(rawItem);
      if (!byKey.has(item.key)) {
        byKey.set(item.key, item);
        added++;
      }
    });
    const merged = Array.from(byKey.values()).sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    await saveMemories(merged);
    if (legacySettings) await setSettings(legacySettings);
    await audit('IMPORT', '导入 ' + added + ' 条');
    return merged.length;
  }

  function bumpUsage(id) {
    return getMemories().then(function (list) {
      const idx = list.findIndex(function (x) { return x.id === id; });
      if (idx < 0) return null;
      list[idx].usage = (list[idx].usage || 0) + 1;
      list[idx].lastUsedAt = Date.now();
      return saveMemories(list).then(function () { return list[idx]; });
    });
  }

  DSM.storage = {
    KEYS: { memories: KEY_MEM, settings: KEY_SET, audit: KEY_AUDIT },
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getSettings: getSettings,
    setSettings: setSettings,
    getMemories: getMemories,
    saveMemories: saveMemories,
    addMemory: addMemory,
    addQa: addQa,
    addNote: addNote,
    updateMemory: updateMemory,
    editMemory: editMemory,
    deleteMemory: deleteMemory,
    clearMemories: clearMemories,
    getAudit: getAudit,
    exportData: exportData,
    importData: importData,
    parseMarkdown: parseMarkdown,
    bumpUsage: bumpUsage
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DSM.storage;
})(typeof globalThis !== 'undefined' ? globalThis : this);
