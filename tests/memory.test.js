const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const memory = require('../src/shared/memory.js');
const storage = require('../src/shared/storage.js');

beforeEach(async function () {
  await storage.clearMemories();
  await storage.setSettings(storage.DEFAULT_SETTINGS);
});

test('normalizeText 清理零宽字符与多余空白', function () {
  assert.equal(memory.normalizeText('  a\u200bb \t c  \n'), 'ab c');
});

test('titleFrom 与 snippet 做截断', function () {
  assert.equal(memory.titleFrom('第一行\n第二行', 3), '第一行');
  assert.equal(memory.titleFrom('abcdefgh', 4), 'abcd…');
  assert.equal(memory.snippet('a\nb\nc', 20), 'a b c');
});

test('tokenize 支持中文二元切分与英文词', function () {
  const tokens = memory.tokenize('深度学习 DeepSeek');
  assert.ok(tokens.includes('学习'));
  assert.ok(tokens.includes('deepseek'));
});

test('score 让相关记忆排在无关记忆之前', function () {
  const relevant = memory.makeItem({ kind: 'qa', question: '如何配置长期记忆', answer: '保存在本地浏览器' });
  const irrelevant = memory.makeItem({ kind: 'qa', question: '今天天气怎么样', answer: '晴' });
  assert.ok(memory.score(relevant, '长期记忆') > memory.score(irrelevant, '长期记忆'));
});

test('search 按查询过滤并返回相关结果', function () {
  const a = memory.makeItem({ kind: 'qa', question: '如何配置长期记忆', answer: '保存在本地浏览器' });
  const b = memory.makeItem({ kind: 'qa', question: '今天天气怎么样', answer: '晴' });
  const found = memory.search([b, a], '长期记忆', 10);
  assert.equal(found[0].id, a.id);
  assert.equal(found.length, 1);
});

test('makeItem 对同一内容生成稳定去重键', function () {
  const x = memory.makeItem({ kind: 'note', content: '同一段内容' });
  const y = memory.makeItem({ kind: 'note', content: '同一段内容' });
  assert.equal(x.key, y.key);
});

test('formatForInject 生成带标识的记忆段落', function () {
  const item = memory.makeItem({ kind: 'qa', question: '如何配置长期记忆', answer: '保存在本地浏览器' });
  const text = memory.formatForInject([item], 'reference');
  assert.match(text, /长期记忆/);
  assert.match(text, /\*\*问\*\*：/);
  assert.equal(memory.formatForInject([item], 'reminder'), '');
});

test('formatForInject 只输出 Markdown，不含 XML 或类 XML 标签', function () {
  const item = memory.makeItem({ kind: 'qa', question: '问题', answer: '答案' });
  const ref = memory.formatForInject([item], 'reference');
  const prefix = memory.formatForInject([item], 'prefix');
  [ref, prefix].forEach(function (text) {
    assert.match(text, /^### /);
    assert.doesNotMatch(text, /<[^>]+>/);
    assert.doesNotMatch(text, /[【】]/);
    assert.doesNotMatch(text, /<\/?[a-zA-Z]/);
  });
});

test('默认开启自动注入，但仅限新对话页面', function () {
  assert.equal(storage.DEFAULT_SETTINGS.autoInject, true);
});

test('一键注入可把多条记忆格式化为一个段落', function () {
  const a = memory.makeItem({ kind: 'qa', question: '问题一', answer: '答案一' });
  const b = memory.makeItem({ kind: 'note', content: '笔记二' });
  const text = memory.formatForInject([a, b], 'reference');
  assert.match(text, /问题一/);
  assert.match(text, /笔记二/);
  assert.match(text, /1\./);
  assert.match(text, /2\./);
});

test('addQa 对相同提问去重，内容变化则更新', async function () {
  const first = await storage.addQa('同一个问题', '旧答案');
  const second = await storage.addQa('同一个问题', '新答案');
  assert.equal(first.key, second.key);
  const list = await storage.getMemories();
  assert.equal(list.length, 1);
  assert.equal(list[0].answer, '新答案');
});

test('导出后再导入可完整恢复记忆', async function () {
  await storage.addNote('一条笔记');
  const json = await storage.exportData();
  await storage.clearMemories();
  assert.equal((await storage.getMemories()).length, 0);
  const count = await storage.importData(json);
  assert.equal(count, 1);
  assert.equal((await storage.getMemories())[0].content, '一条笔记');
});

test('importData 拒绝不匹配的文件格式', async function () {
  await assert.rejects(function () { return storage.importData('{"app":"other"}'); }, /文件格式不匹配/);
});

test('buildInjection 地图模式输出核心记忆、地图与相关条目', function () {
  const pref = memory.makeItem({ kind: 'note', content: '我喜欢回答简洁，先给结论' });
  const qa = memory.makeItem({ kind: 'qa', question: '如何配置长期记忆', answer: '在本地浏览器保存' });
  const result = memory.buildInjection({
    items: [pref, qa],
    query: '长期记忆怎么配置',
    settings: Object.assign({}, storage.DEFAULT_SETTINGS, { injectMode: 'map', injectBudget: 2400 })
  });
  assert.match(result.text, /^### 长期记忆/);
  assert.match(result.text, /#### 核心记忆/);
  assert.match(result.text, /#### 记忆地图/);
  assert.match(result.text, /#### 相关记忆/);
  assert.doesNotMatch(result.text, /<[^>]+>/);
  assert.equal(result.mode, 'map');
  assert.ok(result.picked.length >= 1);
});

test('buildInjection 遵守字符预算', function () {
  const items = [];
  for (let i = 0; i < 30; i++) {
    items.push(memory.makeItem({ kind: 'note', content: '第 ' + i + ' 条记忆内容，' + '补充说明'.repeat(20) }));
  }
  const result = memory.buildInjection({
    items: items,
    query: '记忆',
    settings: Object.assign({}, storage.DEFAULT_SETTINGS, { injectMode: 'full', injectBudget: 600, maxInject: 100 })
  });
  assert.ok(result.text.length <= 640, '实际长度 ' + result.text.length);
  assert.ok(result.picked.length < 30);
});

test('buildInjection reminder 模式不注入任何文本', function () {
  const item = memory.makeItem({ kind: 'note', content: '一条记忆' });
  const result = memory.buildInjection({ items: [item], query: '', settings: { injectMode: 'reminder' } });
  assert.equal(result.text, '');
});

test('inferCategory 识别偏好、决定、教训与问答', function () {
  assert.equal(memory.inferCategory('note', '我喜欢回答简洁一点'), 'preference');
  assert.equal(memory.inferCategory('note', '方案定为使用浏览器扩展'), 'decision');
  assert.equal(memory.inferCategory('note', '踩坑记录：下次不要再这样'), 'lesson');
  assert.equal(memory.inferCategory('qa', '随便问问'), 'qa');
});

test('decayWeight 随年龄衰减', function () {
  const fresh = memory.makeItem({ kind: 'note', content: '新记忆' });
  fresh.updatedAt = Date.now();
  const old = memory.makeItem({ kind: 'note', content: '旧记忆' });
  const day = 86400000;
  old.updatedAt = Date.now() - 90 * day;
  old.createdAt = old.updatedAt;
  const wf = memory.decayWeight(fresh, Date.now(), 30);
  const wo = memory.decayWeight(old, Date.now(), 30);
  assert.ok(wf > wo);
  assert.ok(wo < 0.2);
});

test('Markdown 导出为纯 Markdown 且可完整回读', async function () {
  await storage.addQa('如何配置长期记忆', '在本地浏览器保存');
  await storage.addNote('我喜欢回答简洁，先给结论');
  const md = await storage.exportData();
  assert.match(md, /^# DeepSeek 长期记忆备份/);
  assert.doesNotMatch(md, /<[^>]+>/);
  await storage.clearMemories();
  const count = await storage.importData(md);
  assert.equal(count, 2);
  const list = await storage.getMemories();
  const qa = list.find(function (x) { return x.kind === 'qa'; });
  assert.ok(qa);
  assert.equal(qa.question, '如何配置长期记忆');
  assert.equal(qa.answer, '在本地浏览器保存');
  const note = list.find(function (x) { return x.kind === 'note'; });
  assert.equal(note.content, '我喜欢回答简洁，先给结论');
  assert.equal(note.category, 'preference');
});

test('旧版 JSON 备份仍可导入（迁移兼容）', async function () {
  const legacy = JSON.stringify({
    app: 'ds-longterm-memory',
    version: 1,
    settings: { injectMode: 'reference' },
    memories: [{ kind: 'note', content: '旧版笔记', createdAt: 1700000000000, updatedAt: 1700000000000 }]
  });
  const count = await storage.importData(legacy);
  assert.equal(count, 1);
  const list = await storage.getMemories();
  assert.equal(list[0].content, '旧版笔记');
  const settings = await storage.getSettings();
  assert.equal(settings.injectMode, 'map');
});

test('parseTags 支持顿号、逗号、分号与空白分隔', function () {
  assert.deepEqual(memory.parseTags('中文、代码, 偏好；简洁  deepseek'), ['中文', '代码', '偏好', '简洁', 'deepseek']);
  assert.deepEqual(memory.parseTags(['  标签A ', '', '标签B']), ['标签A', '标签B']);
  assert.deepEqual(memory.parseTags(''), []);
});

test('editMemory 修改笔记内容并重算标题、标签与去重键', async function () {
  const saved = await storage.addNote('旧内容：方案定为使用 React');
  await storage.updateMemory(saved.id, { pinned: true });
  await storage.bumpUsage(saved.id);
  const before = (await storage.getMemories())[0];
  const updated = await storage.editMemory(saved.id, { content: '新内容：方案定为使用 Vue，回答请简洁' });
  assert.equal(updated.content, '新内容：方案定为使用 Vue，回答请简洁');
  assert.match(updated.title, /新内容/);
  assert.notEqual(updated.key, before.key);
  assert.equal(updated.key, memory.hash('新内容：方案定为使用 Vue，回答请简洁'));
  assert.equal(updated.pinned, true);
  assert.equal(updated.usage, 1);
  assert.equal(updated.createdAt, before.createdAt);
  assert.ok(updated.editedAt >= before.updatedAt);
  assert.ok(updated.revisions.length >= 1);
  assert.equal(updated.revisions[updated.revisions.length - 1].content, before.content);
  const log = await storage.getAudit();
  assert.ok(log.some(function (e) { return e.type === 'EDIT'; }));
});

test('editMemory 支持只改标题、只改分类与标签', async function () {
  const saved = await storage.addNote('记录一段普通笔记');
  const renamed = await storage.editMemory(saved.id, { title: '自定义标题' });
  assert.equal(renamed.title, '自定义标题');
  assert.equal(renamed.content, '记录一段普通笔记');
  assert.equal(renamed.tags.length, (await storage.getMemories())[0].tags.length);
  const categorized = await storage.editMemory(saved.id, { category: 'decision', tags: '架构、选型' });
  assert.equal(categorized.category, 'decision');
  assert.deepEqual(categorized.tags, ['架构', '选型']);
});

test('editMemory 支持编辑问答并校验空内容', async function () {
  const qa = await storage.addQa('旧问题是什么', '旧答案');
  const updated = await storage.editMemory(qa.id, { question: '新问题是什么', answer: '新答案' });
  assert.equal(updated.question, '新问题是什么');
  assert.equal(updated.answer, '新答案');
  assert.equal(updated.key, memory.hash('新问题是什么'));
  await assert.rejects(function () { return storage.editMemory(qa.id, { question: '   ' }); }, /问题不能为空/);
  const note = await storage.addNote('一条笔记');
  await assert.rejects(function () { return storage.editMemory(note.id, { content: '' }); }, /内容不能为空/);
});

test('editMemory 找不到条目时返回 null，且不与其他条目撞键', async function () {
  assert.equal(await storage.editMemory('missing-id', { content: 'x' }), null);
  const a = await storage.addNote('第一条内容');
  const b = await storage.addNote('第二条内容');
  const edited = await storage.editMemory(a.id, { content: '第二条内容' });
  assert.equal(edited.key, a.key);
  assert.equal(edited.content, '第二条内容');
  const list = await storage.getMemories();
  assert.equal(list.filter(function (x) { return x.id === b.id; })[0].content, '第二条内容');
});

test('isNewChatPath 仅识别 DeepSeek 已确认的新对话根路径', function () {
  assert.equal(memory.isNewChatPath('/'), true);
  assert.equal(memory.isNewChatPath(''), true);
  assert.equal(memory.isNewChatPath('/?model=deepseek-chat'), true);
  assert.equal(memory.isNewChatPath('/a/chat/s/abc-123'), false);
  assert.equal(memory.isNewChatPath('/a/chat/s/abc-123/'), false);
  assert.equal(memory.isNewChatPath('/chat'), false);
  assert.equal(memory.isNewChatPath('/new'), false);
  assert.equal(memory.isNewChatPath('/a/chat/new'), false);
  assert.equal(memory.isNewChatPath('/sign_in'), false);
});
