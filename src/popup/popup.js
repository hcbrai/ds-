(function () {
  'use strict';

  const memory = DSM.memory;
  const storage = DSM.storage;
  const $ = function (id) { return document.getElementById(id); };
  let items = [];

  async function load() {
    items = await storage.getMemories();
    render();
  }

  function render() {
    const query = memory.normalizeText($('q').value);
    const list = memory.search(items, query, 40);
    $('sub').textContent = items.length + ' 条记忆 · 本机存储';
    const box = $('list');
    box.innerHTML = '';
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = query ? '没有匹配的记忆。' : '还没有记忆。\n在 DeepSeek 正常对话即可自动捕获。';
      box.appendChild(empty);
      return;
    }
    list.forEach(function (item) {
      const row = document.createElement('div');
      row.className = 'row';
      const title = document.createElement('div');
      title.className = 't';
      title.textContent = item.title;
      const sub = document.createElement('div');
      sub.className = 's';
      const raw = item.kind === 'qa' ? ('问：' + item.question + ' 答：' + item.answer) : item.content;
      sub.textContent = memory.snippet(raw, 100);
      row.appendChild(title);
      row.appendChild(sub);
      row.title = '点击插入当前 DeepSeek 输入框（不发送）';
      row.addEventListener('click', async function () {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tabs.length) return;
        try {
          const result = await chrome.tabs.sendMessage(tabs[0].id, {
            type: 'DSM_INSERT',
            text: memory.formatForInject([item], 'reference')
          });
          if (result && result.ok) window.close();
          else window.alert('未找到输入框，请先打开 DeepSeek 网页。');
        } catch (e) {
          window.alert('当前页面不是 DeepSeek，或扩展尚未加载。');
        }
      });
      box.appendChild(row);
    });
  }

  $('q').addEventListener('input', render);
  $('settings').addEventListener('click', function () { chrome.runtime.openOptionsPage(); });

  $('export').addEventListener('click', async function () {
    const json = await storage.exportData();
    const blob = new Blob([json], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ds-memory-' + new Date().toISOString().slice(0, 10) + '.md';
    a.click();
    URL.revokeObjectURL(url);
  });

  $('import').addEventListener('click', function () { $('file').click(); });
  $('file').addEventListener('change', async function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const count = await storage.importData(await file.text());
      window.alert('已导入，共 ' + count + ' 条记忆。');
      await load();
    } catch (err) {
      window.alert('导入失败：' + err.message);
    }
    e.target.value = '';
  });

  $('clear').addEventListener('click', async function () {
    if (!window.confirm('确定清空全部记忆？此操作不可撤销。')) return;
    await storage.clearMemories();
    await load();
  });

  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area === 'local' && changes[storage.KEYS.memories]) load();
  });

  load();
})();
