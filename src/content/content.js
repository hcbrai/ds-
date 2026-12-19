(function (win) {
  'use strict';

  if (win.__dsMemoryLoaded) return;
  win.__dsMemoryLoaded = true;

  const doc = win.document;
  const memory = DSM.memory;
  const storage = DSM.storage;

  const CSS = `
  :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
  * { box-sizing: border-box; }
  .ds-launcher {
    position: fixed; right: 22px; bottom: 112px; width: 48px; height: 48px; border-radius: 16px;
    border: 0; cursor: pointer; z-index: 2147483640; display: flex; align-items: center; justify-content: center;
    background: linear-gradient(145deg, #4d6bfe, #6d5cf6); color: #fff;
    box-shadow: 0 8px 24px rgba(77,107,254,.38); transition: transform .16s ease, box-shadow .16s ease;
  }
  .ds-launcher:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(77,107,254,.48); }
  .ds-mark { font-size: 20px; font-weight: 700; line-height: 1; letter-spacing: 0; }
  .ds-badge {
    position: absolute; top: -6px; right: -6px; min-width: 19px; height: 19px; padding: 0 5px;
    border-radius: 10px; background: #ff5a5f; color: #fff; font-size: 11px; line-height: 19px;
    text-align: center; font-weight: 600; border: 2px solid #fff;
  }
  .ds-panel {
    position: fixed; right: 22px; bottom: 172px; width: 384px; max-height: min(70vh, 620px);
    display: none; flex-direction: column; z-index: 2147483641; overflow: hidden;
    border-radius: 18px; border: 1px solid var(--ds-border, #e3e6ef);
    background: var(--ds-bg, #fff); color: var(--ds-fg, #1b1f2a);
    box-shadow: 0 20px 60px rgba(15, 23, 42, .22);
  }
  .ds-head { display:flex; align-items:center; gap:8px; padding:14px 16px 10px; }
  .ds-head h3 { margin:0; font-size:15px; font-weight:650; flex:1; letter-spacing:.2px; }
  .ds-count { font-size:11px; color:var(--ds-muted,#8a90a2); background:var(--ds-soft,#f2f4fa); padding:3px 8px; border-radius:10px; }
  .ds-icon-btn { border:0; background:transparent; color:var(--ds-muted,#8a90a2); cursor:pointer; width:26px; height:26px; border-radius:8px; display:flex; align-items:center; justify-content:center; font-size:16px; }
  .ds-icon-btn:hover { background:var(--ds-soft,#f2f4fa); color:var(--ds-fg,#1b1f2a); }
  .ds-searchwrap { padding:0 16px 10px; }
  .ds-search { width:100%; height:36px; border-radius:10px; border:1px solid var(--ds-border,#e3e6ef); background:var(--ds-soft,#f7f8fc); color:var(--ds-fg,#1b1f2a); padding:0 12px; font-size:13px; outline:none; }
  .ds-search:focus { border-color:#4d6bfe; background:var(--ds-bg,#fff); }
  .ds-tools { display:flex; flex-wrap:wrap; gap:6px; padding:0 16px 10px; }
  .ds-chip { border:1px solid var(--ds-border,#e3e6ef); background:var(--ds-bg,#fff); color:var(--ds-fg,#1b1f2a); font-size:12px; padding:6px 10px; border-radius:9px; cursor:pointer; }
  .ds-chip:hover { border-color:#4d6bfe; color:#4d6bfe; }
  .ds-chip.on { background:#4d6bfe; border-color:#4d6bfe; color:#fff; }
  .ds-inject {
    display:flex; align-items:center; justify-content:center; gap:7px; width:calc(100% - 32px); margin:0 16px 10px;
    height:40px; border:0; border-radius:11px; cursor:pointer; color:#fff; font-size:13px; font-weight:650;
    background:linear-gradient(145deg,#4d6bfe,#6d5cf6); box-shadow:0 6px 16px rgba(77,107,254,.28);
  }
  .ds-inject:hover { filter:brightness(1.06); }
  .ds-inject small { font-weight:400; opacity:.85; font-size:11px; }
  .ds-note { margin:0 16px 8px; font-size:11px; line-height:1.5; color:var(--ds-muted,#8a90a2); }
  .ds-list { overflow-y:auto; padding:0 10px 6px; flex:1; min-height:80px; }
  .ds-item { border-radius:12px; padding:10px 10px 8px; margin:0 0 6px; border:1px solid transparent; background:var(--ds-soft,#f7f8fc); }
  .ds-item:hover { border-color:var(--ds-border,#e3e6ef); }
  .ds-item-top { display:flex; align-items:center; gap:6px; }
  .ds-pin { border:0; background:transparent; cursor:pointer; font-size:14px; color:#c7cbd8; padding:0 2px; }
  .ds-pin.on { color:#f7a928; }
  .ds-title { font-size:13px; font-weight:600; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ds-kind { font-size:10px; color:#4d6bfe; background:rgba(77,107,254,.1); padding:2px 6px; border-radius:6px; }
  .ds-body { font-size:12px; line-height:1.55; color:var(--ds-sub,#565d70); margin:6px 0 8px; word-break:break-word; }
  .ds-actions { display:flex; gap:6px; }
  .ds-act { border:0; border-radius:7px; font-size:11px; padding:5px 9px; cursor:pointer; background:var(--ds-bg,#fff); color:var(--ds-sub,#565d70); border:1px solid var(--ds-border,#e3e6ef); }
  .ds-act:hover { color:#4d6bfe; border-color:#4d6bfe; }
  .ds-act.danger:hover { color:#ff5a5f; border-color:#ff5a5f; }
  .ds-item-editing { border-color:#4d6bfe; background:var(--ds-bg,#fff); }
  .ds-edit-head { font-size:11px; font-weight:650; color:#4d6bfe; margin-bottom:8px; }
  .ds-field { display:flex; flex-direction:column; gap:4px; margin:0 0 8px; font-size:11px; color:var(--ds-muted,#8a90a2); }
  .ds-input { width:100%; border:1px solid var(--ds-border,#e3e6ef); border-radius:8px; background:var(--ds-bg,#fff); color:var(--ds-fg,#1b1f2a); padding:7px 9px; font:inherit; font-size:12px; line-height:1.5; resize:vertical; outline:none; }
  .ds-input:focus { border-color:#4d6bfe; }
  .ds-edit-actions { display:flex; justify-content:flex-end; gap:6px; }
  .ds-act.primary { background:#4d6bfe; border-color:#4d6bfe; color:#fff; }
  .ds-act.primary:hover { color:#fff; filter:brightness(1.06); }
  .ds-empty { text-align:center; color:var(--ds-muted,#8a90a2); font-size:12px; padding:26px 10px; line-height:1.7; }
  .ds-foot { display:flex; align-items:center; gap:8px; padding:10px 16px 13px; border-top:1px solid var(--ds-border,#e3e6ef); }
  .ds-foot span { flex:1; font-size:11px; color:var(--ds-muted,#8a90a2); }
  .ds-foot button { border:0; background:transparent; color:#4d6bfe; font-size:12px; cursor:pointer; padding:4px 6px; }
  .ds-toast { position:fixed; left:50%; bottom:24px; transform:translateX(-50%) translateY(12px); opacity:0; pointer-events:none; z-index:2147483646; background:rgba(27,31,42,.94); color:#fff; font-size:12px; padding:9px 16px; border-radius:10px; transition:opacity .2s, transform .2s; max-width:80vw; text-align:center; }
  .ds-toast.show { opacity:1; transform:translateX(-50%) translateY(0); }
  @media (prefers-color-scheme: dark) {
    .ds-panel { --ds-bg:#1e2230; --ds-fg:#eef1f8; --ds-soft:#272c3d; --ds-border:#363c50; --ds-muted:#8f97ac; --ds-sub:#b9c0d2; }
  }
  `;

  const state = {
    settings: null,
    memories: [],
    query: '',
    panelOpen: false,
    injectedPaths: new Set(),
    injectRetries: 0,
    lastHref: win.location.href,
    observer: null,
    debounce: null,
    host: null,
    shadow: null,
    panel: null,
    list: null,
    search: null,
    badge: null,
    editingId: null,
    editDraft: null,
    toast: null,
    toastTimer: null
  };

  function el(tag, opts, kids) {
    const node = doc.createElement(tag);
    if (opts) {
      Object.keys(opts).forEach(function (k) {
        const v = opts[k];
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k === 'style') node.setAttribute('style', v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v !== null && v !== undefined && v !== false) node.setAttribute(k, v === true ? '' : v);
      });
    }
    (kids || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    });
    return node;
  }

  function showToast(message) {
    if (!state.toast) return;
    state.toast.textContent = message;
    state.toast.classList.add('show');
    win.clearTimeout(state.toastTimer);
    state.toastTimer = win.setTimeout(function () { state.toast.classList.remove('show'); }, 2400);
  }

  async function loadState() {
    state.settings = await storage.getSettings();
    state.memories = await storage.getMemories();
  }

  function messageCandidates() {
    const selectors = [
      '[data-message-id]',
      '[data-role]',
      '.ds-message',
      '.message-item',
      '.chat-message',
      '[class*="message-item"]',
      '[class*="message-row"]'
    ];
    for (const sel of selectors) {
      let found = [];
      try { found = Array.prototype.slice.call(doc.querySelectorAll(sel)); } catch (e) { found = []; }
      if (found.length >= 2) return found;
    }
    return [];
  }

  function roleOf(node) {
    const role = String(node.getAttribute('data-role') || '').toLowerCase();
    if (role === 'user' || role === 'human') return 'user';
    if (role === 'assistant' || role === 'ai' || role === 'bot') return 'assistant';
    const cls = String(node.className || '').toLowerCase();
    if (/user|human/.test(cls)) return 'user';
    if (/assistant|ai-message|bot|ds-markdown/.test(cls)) return 'assistant';
    if (node.querySelector('.ds-markdown')) return 'assistant';
    return 'unknown';
  }

  function textOf(node) {
    const target = node.querySelector('.ds-markdown') || node;
    return memory.normalizeText(target.innerText || target.textContent || '');
  }

  function extractPairs() {
    const msgs = [];
    messageCandidates().forEach(function (node) {
      const role = roleOf(node);
      const text = textOf(node);
      if (role === 'unknown' || text.length < 2) return;
      msgs.push({ role: role, text: text });
    });
    const pairs = [];
    for (let i = 0; i < msgs.length; i++) {
      if (msgs[i].role !== 'user') continue;
      for (let j = i + 1; j < Math.min(msgs.length, i + 3); j++) {
        if (msgs[j].role === 'assistant') {
          pairs.push({ question: msgs[i].text, answer: msgs[j].text });
          break;
        }
      }
    }
    return pairs;
  }

  async function captureAll() {
    if (!state.settings || !state.settings.autoCapture) return 0;
    const pairs = extractPairs();
    const known = new Set(state.memories.map(function (m) { return m.key; }));
    let added = 0;
    for (const pair of pairs) {
      const question = pair.question.slice(0, 2000);
      const answer = state.settings.captureAssistant ? pair.answer.slice(0, 4000) : '';
      if (question.length < 2) continue;
      const key = memory.hash(question.slice(0, 300));
      if (known.has(key)) continue;
      known.add(key);
      await storage.addQa(question, answer, win.location.href);
      added++;
    }
    if (added) {
      await loadState();
      render();
      showToast('已保存 ' + added + ' 条新记忆到本地');
    }
    return added;
  }

  function observeMessages() {
    if (state.observer) state.observer.disconnect();
    state.observer = new MutationObserver(function () {
      win.clearTimeout(state.debounce);
      state.debounce = win.setTimeout(function () { captureAll(); }, 1200);
    });
    state.observer.observe(doc.body, { childList: true, subtree: true });
  }

  function findInput() {
    const selectors = [
      'textarea[data-testid="chat-input"]',
      'textarea',
      '[contenteditable="true"]',
      '#chat-input',
      '.chat-input',
      '[class*="chat-input"]'
    ];
    const candidates = [];
    selectors.forEach(function (sel) {
      let nodes = [];
      try { nodes = Array.prototype.slice.call(doc.querySelectorAll(sel)); } catch (e) { nodes = []; }
      nodes.forEach(function (n) {
        const r = n.getBoundingClientRect();
        if (r.width > 120 && r.height > 20 && r.top > win.innerHeight * 0.35) candidates.push(n);
      });
    });
    return candidates[0] || null;
  }

  function setNativeValue(node, value) {
    const proto = node.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(node, value);
    else node.value = value;
  }

  function insertText(text) {
    const node = findInput();
    if (!node) {
      showToast('未找到输入框，请点击页面输入框后重试');
      return false;
    }
    node.focus();
    const block = String(text || '');
    if (!block) return false;
    if (node.isContentEditable) {
      const sel = win.getSelection();
      const range = doc.createRange();
      range.selectNodeContents(node);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      let done = false;
      try { done = doc.execCommand('insertText', false, '\n' + block + '\n'); } catch (e) { done = false; }
      if (!done) {
        const frag = doc.createDocumentFragment();
        frag.appendChild(doc.createTextNode('\n' + block + '\n'));
        range.insertNode(frag);
        range.collapse(false);
      }
    } else {
      const current = node.value || '';
      const start = typeof node.selectionStart === 'number' ? node.selectionStart : current.length;
      const prefix = start > 0 && !/\s$/.test(current.slice(0, start)) ? '\n' : '';
      const chunk = prefix + block + '\n';
      setNativeValue(node, current.slice(0, start) + chunk + current.slice(start));
      const pos = start + chunk.length;
      try { node.setSelectionRange(pos, pos); } catch (e) {}
    }
    node.dispatchEvent(new win.Event('input', { bubbles: true }));
    return true;
  }

  async function tryAutoInject() {
    const settings = state.settings;
    if (!settings || !settings.autoInject) return;
    // 仅在新对话首页自动注入；已有对话页面只走手动注入
    if (!memory.isNewChatPath(win.location.pathname)) return;
    const key = win.location.pathname + win.location.search;
    if (state.injectedPaths.has(key)) return;
    const node = findInput();
    if (!node) {
      state.injectRetries++;
      if (state.injectRetries < 15) win.setTimeout(tryAutoInject, 800);
      return;
    }
    state.injectRetries = 0;
    if (readInputText()) {
      state.injectedPaths.add(key);
      return;
    }
    if (settings.injectMode === 'reminder') {
      state.injectedPaths.add(key);
      showToast('本机有 ' + state.memories.length + ' 条记忆，可点右下角按钮查看');
      return;
    }
    const result = memory.buildInjection({ items: state.memories, query: '', settings: settings });
    if (!result.text) return;
    if (insertText(result.text)) {
      state.injectedPaths.add(key);
      showToast('已把长期记忆放入输入框（未发送）');
    }
  }

  function readInputText() {
    const node = findInput();
    if (!node) return '';
    if (node.isContentEditable) return memory.normalizeText(node.innerText || node.textContent || '');
    return memory.normalizeText(node.value || '');
  }

  function injectOnce() {
    const inputText = readInputText();
    if (inputText && inputText.indexOf('### 长期记忆') >= 0) {
      showToast('输入框里已有一段长期记忆，请先发送或删除后再注入');
      return false;
    }
    const query = memory.normalizeText(state.query) || inputText;
    const result = memory.buildInjection({
      items: state.memories,
      query: query,
      settings: state.settings
    });
    if (!result.text) {
      showToast(state.memories.length ? '没有匹配的记忆可注入' : '还没有记忆可注入');
      return false;
    }
    if (insertText(result.text)) {
      showToast('已注入长期记忆（' + result.picked.length + ' 条相关，未发送）');
      return true;
    }
    return false;
  }

  function singleText(item) {
    if (item.kind === 'qa' && item.question) {
      return '问：' + item.question + (item.answer ? '\n答：' + item.answer : '');
    }
    return item.content || item.title || '';
  }

  function startEdit(item) {
    state.editingId = item.id;
    state.editDraft = {
      title: item.title || '',
      content: item.content || '',
      question: item.question || '',
      answer: item.answer || '',
      category: item.category || '',
      tags: (item.tags || []).join('、')
    };
    render();
  }

  function cancelEdit() {
    state.editingId = null;
    state.editDraft = null;
    render();
  }

  async function saveEdit(item) {
    const d = state.editDraft || {};
    const patch = {};
    if (d.title !== (item.title || '')) patch.title = d.title;
    if (d.tags !== ((item.tags || []).join('、'))) patch.tags = d.tags;
    if (item.kind === 'qa') {
      if (d.question !== (item.question || '')) patch.question = d.question;
      if (d.answer !== (item.answer || '')) patch.answer = d.answer;
    } else {
      if (d.content !== (item.content || '')) patch.content = d.content;
      if (d.category && d.category !== (item.category || '')) patch.category = d.category;
    }
    if (!Object.keys(patch).length) { cancelEdit(); return; }
    try {
      const updated = await storage.editMemory(item.id, patch);
      if (!updated) { showToast('未找到这条记忆'); cancelEdit(); return; }
      state.editingId = null;
      state.editDraft = null;
      await loadState();
      render();
      showToast('已保存修改');
    } catch (err) {
      showToast((err && err.message) || '保存失败');
    }
  }

  function editField(label, control) {
    return el('label', { class: 'ds-field' }, [el('span', { text: label }), control]);
  }

  function boundInput(tag, key, opts) {
    const attrs = Object.assign({
      class: 'ds-input',
      oninput: function (e) { if (state.editDraft) state.editDraft[key] = e.target.value; }
    }, opts || {});
    const node = el(tag, attrs);
    node.value = (state.editDraft && state.editDraft[key]) || '';
    return node;
  }

  function categorySelect() {
    const sel = el('select', {
      class: 'ds-input',
      onchange: function (e) { if (state.editDraft) state.editDraft.category = e.target.value; }
    }, memory.CATEGORY_ORDER.map(function (c) {
      return el('option', { value: c, text: memory.categoryLabel(c) });
    }));
    sel.value = (state.editDraft && state.editDraft.category) || 'note';
    return sel;
  }

  function renderEditItem(item) {
    const rows = [
      el('div', { class: 'ds-edit-head', text: item.kind === 'qa' ? '编辑问答' : '编辑记忆' })
    ];
    if (item.kind === 'qa') {
      rows.push(editField('问题', boundInput('textarea', 'question', { rows: 2, placeholder: '问题内容' })));
      rows.push(editField('答案', boundInput('textarea', 'answer', { rows: 4, placeholder: '答案内容' })));
    } else {
      rows.push(editField('内容', boundInput('textarea', 'content', { rows: 4, placeholder: '记忆内容' })));
      rows.push(editField('分类', categorySelect()));
    }
    rows.push(editField('标题（留空自动生成）', boundInput('input', 'title', { type: 'text', placeholder: '标题' })));
    rows.push(editField('标签（用顿号或逗号分隔）', boundInput('input', 'tags', { type: 'text', placeholder: '标签1、标签2' })));
    rows.push(el('div', { class: 'ds-edit-actions' }, [
      el('button', { class: 'ds-act', text: '取消', onclick: function (e) { e.stopPropagation(); cancelEdit(); } }),
      el('button', { class: 'ds-act primary', text: '保存', onclick: function (e) { e.stopPropagation(); saveEdit(item); } })
    ]));
    return el('div', {
      class: 'ds-item ds-item-editing',
      onkeydown: function (e) { if (e.key === 'Escape') { e.stopPropagation(); cancelEdit(); } }
    }, rows);
  }

  function render() {
    if (!state.list) return;
    state.list.innerHTML = '';
    const query = memory.normalizeText(state.query);
    const items = memory.search(state.memories, query, 60);
    state.badge.textContent = String(state.memories.length);
    if (!items.length) {
      state.list.appendChild(el('div', { class: 'ds-empty', text: query ? '没有匹配的记忆。' : '还没有记忆。\n正常对话即可自动捕获，或点“保存选中”。' }));
      return;
    }
    items.forEach(function (item) {
      if (state.editingId === item.id) {
        state.list.appendChild(renderEditItem(item));
        return;
      }
      const pin = el('button', {
        class: 'ds-pin' + (item.pinned ? ' on' : ''),
        title: item.pinned ? '取消置顶' : '置顶',
        text: item.pinned ? '★' : '☆',
        onclick: async function (e) {
          e.stopPropagation();
          await storage.updateMemory(item.id, { pinned: !item.pinned });
          await loadState();
          render();
        }
      });
      const kind = el('span', { class: 'ds-kind', text: memory.categoryLabel(item.category) });
      const title = el('div', {
        class: 'ds-title',
        text: item.title,
        title: '双击编辑',
        ondblclick: function (e) { e.stopPropagation(); startEdit(item); }
      });
      const body = el('div', {
        class: 'ds-body',
        text: memory.snippet(singleText(item), 180),
        ondblclick: function (e) { e.stopPropagation(); startEdit(item); }
      });
      const insert = el('button', {
        class: 'ds-act',
        text: '插入输入框',
        onclick: async function (e) {
          e.stopPropagation();
          await storage.bumpUsage(item.id);
          if (insertText(memory.formatForInject([item], 'reference'))) showToast('已插入输入框（未发送）');
        }
      });
      const edit = el('button', {
        class: 'ds-act',
        text: '编辑',
        onclick: function (e) {
          e.stopPropagation();
          startEdit(item);
        }
      });
      const remove = el('button', {
        class: 'ds-act danger',
        text: '删除',
        onclick: async function (e) {
          e.stopPropagation();
          await storage.deleteMemory(item.id);
          await loadState();
          render();
        }
      });
      state.list.appendChild(el('div', { class: 'ds-item' }, [
        el('div', { class: 'ds-item-top' }, [pin, title, kind]),
        body,
        el('div', { class: 'ds-actions' }, [insert, edit, remove])
      ]));
    });
  }

  function togglePanel(force) {
    state.panelOpen = typeof force === 'boolean' ? force : !state.panelOpen;
    state.panel.style.display = state.panelOpen ? 'flex' : 'none';
    if (state.panelOpen) render();
  }

  function buildUI() {
    state.host = el('div', { id: 'ds-memory-root' });
    doc.documentElement.appendChild(state.host);
    state.shadow = state.host.attachShadow({ mode: 'open' });

    const style = doc.createElement('style');
    style.textContent = CSS;
    state.shadow.appendChild(style);

    state.badge = el('span', { class: 'ds-badge', text: '0' });
    const launcher = el('button', {
      class: 'ds-launcher',
      title: '长期记忆'
    }, [el('span', { class: 'ds-mark', text: '忆' }), state.badge]);
    launcher.addEventListener('click', function (e) {
      e.stopPropagation();
      togglePanel();
    });
    state.shadow.appendChild(launcher);

    state.search = el('input', {
      class: 'ds-search',
      type: 'search',
      placeholder: '搜索记忆…',
      oninput: function (e) { state.query = e.target.value; render(); }
    });

    const captureChip = el('button', {
      class: 'ds-chip',
      text: '自动捕获',
      onclick: async function () {
        const next = !state.settings.autoCapture;
        state.settings = await storage.setSettings({ autoCapture: next });
        captureChip.classList.toggle('on', next);
        showToast(next ? '已开启自动捕获' : '已关闭自动捕获');
      }
    });
    const injectChip = el('button', {
      class: 'ds-chip',
      text: '自动注入',
      onclick: async function () {
        const next = !state.settings.autoInject;
        state.settings = await storage.setSettings({ autoInject: next });
        injectChip.classList.toggle('on', next);
        showToast(next ? '新对话页将自动注入（不发送）' : '已关闭自动注入，仅手动注入');
      }
    });
    captureChip.classList.toggle('on', !!state.settings.autoCapture);
    injectChip.classList.toggle('on', !!state.settings.autoInject);

    state.list = el('div', { class: 'ds-list' });

    state.panel = el('div', { class: 'ds-panel' }, [
      el('div', { class: 'ds-head' }, [
        el('h3', { text: '长期记忆' }),
        el('span', { class: 'ds-count', text: '本地保存' }),
        el('button', { class: 'ds-icon-btn', title: '关闭', text: '×', onclick: function () { togglePanel(false); } })
      ]),
      el('div', { class: 'ds-searchwrap' }, [state.search]),
      el('button', {
        class: 'ds-inject',
        title: 'Alt + M',
        onclick: function () { injectOnce(); }
      }, [
        document.createTextNode('一键注入全部记忆'),
        el('small', { text: ' Alt+M' })
      ]),
      el('div', { class: 'ds-tools' }, [
        el('button', {
          class: 'ds-chip',
          text: '保存本轮',
          onclick: async function () {
            const pairs = extractPairs();
            if (!pairs.length) { showToast('没有识别到完整问答'); return; }
            const p = pairs[pairs.length - 1];
            await storage.addQa(p.question.slice(0, 2000), p.answer.slice(0, 4000), win.location.href);
            await loadState();
            render();
            showToast('已保存本轮对话');
          }
        }),
        el('button', {
          class: 'ds-chip',
          text: '保存选中',
          onclick: async function () {
            const text = memory.normalizeText(win.getSelection().toString());
            if (!text) { showToast('先在页面上选中一段文字'); return; }
            await storage.addNote(text.slice(0, 8000), win.location.href);
            await loadState();
            render();
            showToast('已保存选中内容');
          }
        }),
        captureChip,
        injectChip
      ]),
      el('div', { class: 'ds-note', text: '双击条目或点“编辑”可修改记忆；仅新对话页可自动注入，其他页面手动一键注入。只写入输入框，不发送、不联网。' }),
      state.list,
      el('div', { class: 'ds-foot' }, [
        el('span', { text: '数据仅存本机浏览器' }),
        el('button', { text: '设置', onclick: function () { chrome.runtime.sendMessage({ type: 'DSM_OPEN_OPTIONS' }); } })
      ])
    ]);

    state.shadow.appendChild(state.panel);

    state.toast = el('div', { class: 'ds-toast' });
    state.shadow.appendChild(state.toast);
  }

  async function init() {
    await loadState();
    buildUI();
    render();
    observeMessages();
    tryAutoInject();

    win.addEventListener('keydown', function (e) {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        injectOnce();
      }
    });

    function onRouteMaybeChanged() {
      if (win.location.href === state.lastHref) return;
      state.lastHref = win.location.href;
      state.injectRetries = 0;
      if (memory.isNewChatPath(win.location.pathname)) {
        state.injectedPaths.delete(win.location.pathname + win.location.search);
      }
      tryAutoInject();
    }

    win.addEventListener('popstate', onRouteMaybeChanged);
    win.setInterval(onRouteMaybeChanged, 1500);

    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      if (changes[storage.KEYS.memories] || changes[storage.KEYS.settings]) {
        loadState().then(render);
      }
    });

    chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
      if (!message || !message.type) return;
      if (message.type === 'DSM_INSERT') {
        sendResponse({ ok: insertText(message.text) });
      } else if (message.type === 'DSM_CAPTURE') {
        captureAll().then(function (n) { sendResponse({ ok: true, count: n }); });
        return true;
      } else if (message.type === 'DSM_REFRESH') {
        loadState().then(function () { render(); sendResponse({ ok: true }); });
        return true;
      }
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
