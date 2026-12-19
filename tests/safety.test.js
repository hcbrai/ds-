const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
function read(relative) {
  return fs.readFileSync(path.join(root, relative), 'utf8');
}

const NETWORK_PATTERN = /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\baxios\b/;

test('所有运行时脚本都不发起网络请求', function () {
  const files = [
    'src/shared/memory.js',
    'src/shared/storage.js',
    'src/content/content.js',
    'src/background/service-worker.js',
    'src/popup/popup.js',
    'src/options/options.js'
  ];
  files.forEach(function (file) {
    assert.doesNotMatch(read(file), NETWORK_PATTERN, file + ' 含网络请求代码');
  });
});

test('内容脚本不提交表单、不模拟回车、不点击发送', function () {
  const src = read('src/content/content.js');
  assert.doesNotMatch(src, /KeyboardEvent/);
  assert.doesNotMatch(src, /requestSubmit/);
  assert.doesNotMatch(src, /\.submit\s*\(/);
  assert.doesNotMatch(src, /keyCode/);
  assert.doesNotMatch(src, /dispatchEvent\([^)]*click/i);
});

test('manifest 仅申请存储权限与 DeepSeek 站点权限', function () {
  const manifest = JSON.parse(read('manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.deepEqual(manifest.host_permissions.sort(), [
    'https://chat.deepseek.com/*',
    'https://www.deepseek.com/*'
  ]);
});

test('运行时代码与注入记忆不使用 XML、SVG 或类 XML 标签，只使用 Markdown', function () {
  const files = [
    'src/shared/memory.js',
    'src/content/content.js'
  ];
  files.forEach(function (file) {
    const src = read(file);
    assert.doesNotMatch(src, /<svg/i, file + ' 含 SVG');
    assert.doesNotMatch(src, /<[a-zA-Z/][^>]*>/, file + ' 含 XML/HTML 标签');
    assert.doesNotMatch(src, /[【】]/, file + ' 含类 XML 的方括号标签');
  });
  const memory = require('../src/shared/memory.js');
  const item = memory.makeItem({ kind: 'qa', question: '问题', answer: '答案' });
  const text = memory.formatForInject([item], 'reference');
  assert.doesNotMatch(text, /<[^>]+>/);
  assert.doesNotMatch(text, /[【】]/);
  assert.match(text, /^### /);
});
