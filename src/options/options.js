(function () {
  'use strict';

  const storage = DSM.storage;
  const $ = function (id) { return document.getElementById(id); };
  const FIELDS = ['autoCapture', 'captureAssistant', 'autoInject', 'injectMode', 'injectBudget', 'maxInject', 'maxMemories', 'halfLifeDays'];

  function fill(settings) {
    FIELDS.forEach(function (key) {
      const node = $(key);
      if (!node) return;
      if (node.type === 'checkbox') node.checked = !!settings[key];
      else node.value = settings[key];
    });
  }

  function collect() {
    const patch = {};
    FIELDS.forEach(function (key) {
      const node = $(key);
      if (!node) return;
      if (node.type === 'checkbox') patch[key] = node.checked;
      else if (node.type === 'number') patch[key] = Math.max(Number(node.min || 0), Math.min(Number(node.max || 99999), Number(node.value) || 0));
      else patch[key] = node.value;
    });
    return patch;
  }

  function message(text) {
    $('msg').textContent = text;
    window.setTimeout(function () { $('msg').textContent = ''; }, 2200);
  }

  async function load() {
    fill(await storage.getSettings());
  }

  $('save').addEventListener('click', async function () {
    await storage.setSettings(collect());
    message('已保存');
  });

  $('reset').addEventListener('click', async function () {
    if (!window.confirm('恢复默认设置？记忆数据不会删除。')) return;
    await storage.setSettings(storage.DEFAULT_SETTINGS);
    await load();
    message('已恢复默认');
  });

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
      message('已导入 ' + count + ' 条记忆');
      await load();
    } catch (err) {
      window.alert('导入失败：' + err.message);
    }
    e.target.value = '';
  });

  $('clear').addEventListener('click', async function () {
    if (!window.confirm('确定清空全部记忆？此操作不可撤销。')) return;
    await storage.clearMemories();
    message('已清空');
  });

  load();
})();
