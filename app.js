import {
  dayStart,
  day,
  key,
  pad,
  shift,
  sum,
  byApp,
  periods,
  valid,
  label,
  clean,
} from './time.js';
import { all, save, api, pages, deviceKey, local, linked, device, synchronize } from './store.js';
const $ = (s) => document.querySelector(s);
const main = $('main'),
  sheet = $('dialog');
const icons = {
  home: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  settings:
    'M10 3h4l.6 2.2 2.4 1.4 2.3-.6 2 3.5-1.7 1.7v2.2l1.7 1.6-2 3.5-2.4-.6-2.3 1.3L14 21h-4l-.6-2-2.3-1.2-2.4.6-2-3.5 1.7-1.7V11L2.7 9.4l2-3.5 2.3.7 2.4-1.4zM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18L18 6',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  cloud: 'M6 18a4.5 4.5 0 0 1-.5-9A7 7 0 0 1 19 10a4.1 4.1 0 0 1-1 8ZM9 12l2 2 4-4',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1m-7 8v4m-3 0h6',
  sound:
    'M3 16v-4a9 9 0 0 1 18 0v4M3 14a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2zm18 0a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  edit: 'M4 16l12-12q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  bars: 'M4 19v-7m8 7V4m8 15V9',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
};
const icon = (i) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[i] + '"/></svg>';
const esc = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const minute = 60000,
  today = () => dayStart(Date.now()),
  names = ['每日说', 'B站听力'];
const time = (t) => {
  const d = new Date(t);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const localTime = (t) => key(t) + 'T' + time(t) + ':' + pad(new Date(t).getSeconds());
const dateText = (t) =>
  new Date(t).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' });
function duration(ms, big = false) {
  const m = Math.floor(ms / minute),
    h = Math.floor(m / 60),
    n = (x) => (big ? '<b>' + x + '</b>' : x);
  if (ms > 0 && !m) return n(Math.max(1, Math.floor(ms / 1000))) + ' 秒';
  return (h ? n(h) + ' 小时 ' : '') + (m % 60 || !h ? n(m % 60) + ' 分钟' : '');
}
let rows = [],
  selected = today(),
  month = periods(today()).month[0],
  range = 7,
  status = '',
  pending = 0,
  active = false,
  again = false,
  timer,
  lastDay = today(),
  demo = false;
const page = () =>
  ['calendar', 'settings'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home';
function toast(msg) {
  $('#toast').textContent = msg;
  $('#toast').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => ($('#toast').hidden = true), 3200);
}
function syncText() {
  $('#sync').innerHTML =
    icon('cloud') + '<span>' + (demo ? '退出示例' : status || '仅本机') + '</span>';
  $('#sync').setAttribute('aria-label', demo ? '退出示例' : status + '，点击同步');
  $('#sync').title = demo ? '退出示例' : status + ' · 点击同步';
}
function sample() {
  const data = [];
  for (let i = 0; i < 110; i++) {
    if (i % 11 === 4 || i % 9 === 3) continue;
    names.forEach((app, j) => {
      const start = shift(today(), -i) + (j ? 14 : 8) * 3600000;
      data.push({
        id: crypto.randomUUID(),
        app,
        start,
        end: start + minute * (i ? 12 + ((i * 23 + j * 27) % 54) : j ? 54 : 38),
        device: j ? 'Mac' : 'iPhone',
      });
    });
  }
  return data.sort((a, b) => b.start - a.start);
}
async function refresh() {
  const stored = await all();
  rows = demo ? sample() : stored.filter((r) => !r.deleted).sort((a, b) => b.start - a.start);
  pending = stored.filter((r) => r.pending).length;
  render();
}
async function sync(notify = false) {
  if (demo) return;
  if (active) {
    again = true;
    return;
  }
  if (!linked()) {
    status = '仅本机';
    syncText();
    if (notify) location.hash = 'settings';
    return;
  }
  active = true;
  status = '同步中';
  syncText();
  try {
    await synchronize();
    status = local ? '本地已保存' : '已同步';
    if (notify) toast('同步完成');
  } catch (e) {
    status = navigator.onLine ? '同步待重试' : '离线保存';
    if (notify) toast(e.message);
  } finally {
    active = false;
    await refresh();
    if (again) {
      again = false;
      sync();
    }
  }
}
async function write(records) {
  if (demo) return;
  await save(records);
  sheet.close();
  await refresh();
  sync();
}
const sourceIcon = (a) =>
  '<span class="mark m' +
  names.indexOf(a) +
  '">' +
  icon(a === names[0] ? 'mic' : a === names[1] ? 'sound' : 'book') +
  '</span>';
function details(t) {
  const [lo, hi] = day(t),
    list = rows.filter((r) => r.start < hi && r.end > lo);
  const prefix = t === today() ? '今日' : dateText(t).split('星')[0];
  return (
    '<section class="records"><div class="title"><h2>' +
    prefix +
    '记录</h2><span>' +
    list.length +
    ' 段 · ' +
    duration(sum(list, [lo, hi])) +
    '</span></div>' +
    (list.length
      ? list
          .map(
            (r) =>
              '<button class="entry" data-edit="' +
              r.id +
              '">' +
              sourceIcon(r.app) +
              '<span><strong>' +
              esc(r.app) +
              '</strong><small>' +
              esc(r.device) +
              (r.pending && linked() ? ' · 待同步' : '') +
              '</small></span><span class="interval">' +
              time(Math.max(r.start, lo)) +
              ' – ' +
              (r.end >= hi ? '24:00' : time(r.end)) +
              '</span><strong>' +
              duration(Math.min(r.end, hi) - Math.max(r.start, lo)) +
              '</strong>' +
              icon('next') +
              '</button>'
          )
          .join('')
      : '<div class="empty">' +
        icon('book') +
        '<span>还没有学习记录</span><button data-add>补录一段</button>' +
        (!rows.length && !demo ? '<button data-demo>看示例</button>' : '') +
        '</div>') +
    '</section>'
  );
}
function chart() {
  const list = Array.from({ length: range }, (_, i) => shift(today(), i - range + 1)),
    values = list.map((t) => sum(rows, day(t)));
  const peak = Math.max(...values),
    step = Math.max(15, Math.ceil(peak / minute / 60) * 15);
  return (
    '<section class="trend"><div class="title"><h2>学习趋势</h2><div class="switch">' +
    [7, 30]
      .map(
        (n) =>
          '<button data-range="' +
          n +
          '" class="' +
          (n === range ? 'on' : '') +
          '">近 ' +
          n +
          ' 天</button>'
      )
      .join('') +
    '</div></div><div class="graph">' +
    [4, 3, 2, 1, 0]
      .map(
        (n) =>
          '<div class="rule" style="bottom:' + n * 25 + '%"><span>' + step * n + '</span></div>'
      )
      .join('') +
    '<span class="unit">分钟</span><div class="cols r' +
    range +
    '">' +
    list
      .map((t, i) => {
        const label =
          t === today()
            ? '今天'
            : range === 7
              ? '周' + '日一二三四五六'[new Date(t).getDay()]
              : i % 6 === 0
                ? key(t).slice(5).replace('-', '/')
                : '';
        const info = dateText(t) + ' · ' + duration(values[i]);
        return (
          '<button data-day="' +
          t +
          '" aria-label="' +
          info +
          '" title="' +
          info +
          '"><i style="height:' +
          Math.max(1.2, (values[i] / (step * 4 * minute)) * 100) +
          '%"></i><span>' +
          label +
          '</span></button>'
        );
      })
      .join('') +
    '</div></div></section>'
  );
}
function home() {
  const t = today(),
    p = periods(t),
    total = sum(rows, day(t)),
    apps = byApp(rows, day(t));
  for (const name of names) if (!apps.some(([k]) => k === name)) apps.push([name, 0]);
  return (
    '<section class="hero"><div class="heroDate">今日学习<span>' +
    dateText(t) +
    '</span></div><div class="total">' +
    duration(total, true) +
    '</div><div class="stats">' +
    Object.values(p)
      .map(
        (span, i) =>
          '<div><span>' +
          ['本周', '本月', '今年'][i] +
          '</span><strong>' +
          duration(sum(rows, span)) +
          '</strong></div>'
      )
      .join('') +
    '</div></section><div class="pair">' +
    chart() +
    '<section class="sources"><div class="title"><h2>今日分布</h2><span>按软件</span></div>' +
    apps
      .map(
        ([name, ms]) =>
          '<div class="source">' +
          sourceIcon(name) +
          '<div><div class="title"><strong>' +
          esc(name) +
          '</strong><span>' +
          duration(ms) +
          '</span></div><div class="track"><i style="width:' +
          (total ? (ms / total) * 100 : 0) +
          '%"></i></div></div></div>'
      )
      .join('') +
    '<small class="note">' +
    (apps.reduce((v, x) => v + x[1], 0) > total
      ? '部分时段重叠，今日总计已去重'
      : '同一时段只计入总时长一次') +
    '</small></section></div>' +
    details(t)
  );
}
function level(n) {
  return n ? Math.min(4, Math.ceil(n / minute / 30)) : 0;
}
function shortTime(ms) {
  const n = Math.floor(ms / minute);
  return n >= 60 ? Math.floor(n / 60) + 'h' + pad(n % 60) : n ? n + '分' : '<1分';
}
function calendar() {
  const d = new Date(month),
    year = d.getFullYear(),
    begin = +new Date(year, 0, 1),
    limit = +new Date(year + 1, 0, 1),
    next = +new Date(year, d.getMonth() + 1, 1);
  const grid = [],
    heat = [],
    daily = new Map();
  for (const r of rows) {
    for (let t = dayStart(r.start); t < r.end; t = shift(t, 1)) {
      if (!daily.has(t)) daily.set(t, []);
      daily.get(t).push(r);
    }
  }
  const ms = (t) => sum(daily.get(t) || [], day(t));
  for (let t = begin; t < limit; t = shift(t, 1)) {
    const val = ms(t),
      desc = key(t) + ' · ' + duration(val);
    heat.push(
      '<button data-day="' +
        t +
        '" title="' +
        desc +
        '" aria-label="' +
        desc +
        '" class="l' +
        level(val) +
        '" ' +
        (t > today() ? 'disabled' : '') +
        '></button>'
    );
    if (t >= month && t < next)
      grid.push(
        '<button class="' +
          (selected === t ? 'chosen' : '') +
          '" data-day="' +
          t +
          '" ' +
          (t > today() ? 'disabled' : '') +
          '>' +
          new Date(t).getDate() +
          '<small>' +
          (val ? shortTime(val) : '') +
          '</small></button>'
      );
  }
  return (
    '<section><div class="title"><h2>' +
    year +
    ' 年 ' +
    (d.getMonth() + 1) +
    ' 月</h2><div class="switch"><button aria-label="上个月" data-month="-1">' +
    icon('prev') +
    '</button><button data-day="' +
    today() +
    '">今天</button><button aria-label="下个月" data-month="1" ' +
    (next > today() ? 'disabled' : '') +
    '>' +
    icon('next') +
    '</button></div></div><div class="grid">' +
    [...'一二三四五六日'].map((x) => '<span>' + x + '</span>').join('') +
    '<i style="display:contents"></i>' +
    grid.join('') +
    '</div><style>.grid button:first-of-type{grid-column:' +
    (((d.getDay() + 6) % 7) + 1) +
    '}</style></section>' +
    details(selected) +
    '<section><div class="title"><h2>' +
    year +
    ' 年学习热力图</h2><span>' +
    duration(sum(rows, [begin, limit])) +
    '</span></div><div class="year"><div class="heat" style="--offset:' +
    (((new Date(begin).getDay() + 6) % 7) + 1) +
    '">' +
    heat.join('') +
    '</div></div><small class="legend">少 <i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> 多</small></section>'
  );
}
function settings() {
  return (
    '<h1>设置</h1><section><h2>数据同步</h2><p>' +
    (pages
      ? linked()
        ? '记录会同步到已连接的拾时数据库，网络中断时先保存在本机。'
        : '当前只保存在此浏览器，可直接补录、导入和导出。跨设备同步需要能访问拾时云端。'
      : local
        ? '当前使用这台电脑上的本地 D1，记录不会上传到 Cloudflare。'
        : linked()
          ? '此浏览器已连接，离线修改将在恢复联网后同步。'
          : '输入部署时生成的管理密钥后，本机记录将合并到云端。') +
    ' 待同步 ' +
    pending +
    ' 条。</p><div class="actions">' +
    (pages
      ? '<button data-probe>检测同步服务</button><button data-pair>' +
        (linked() ? '更新同步码' : '连接同步') +
        '</button>'
      : !local
        ? '<button data-auth>' + (linked() ? '更新密钥' : '连接云端') + '</button>'
        : '') +
    (!pages && linked()
      ? '<button data-connect>接入学习软件</button><button data-sources>管理授权</button>' +
        (local ? '' : '<button data-dashboard>连接 GitHub 版</button>')
      : '') +
    '</div></section>' +
    '<section><h2>记录偏好</h2><p>本机名称用于区分手动补录的来源。统计按查看设备的当地时间划分，每周从周一开始。</p><button data-device>' +
    esc(device()) +
    ' · 修改名称</button></section>' +
    '<section><h2>数据备份</h2><p>导出全部有效记录，不包含密钥。导入会按记录编号合并，保留已有记录。</p><div class="actions"><button data-export>导出 JSON</button><button data-import>导入备份</button><input hidden type="file" id="file" accept=".json"></div></section>' +
    '<section><h2>拾时 1.0</h2><p>每日说和 B站听力接入后默认自动计时。进入练习或展开听力工作台就开始，退出或切到后台就停止。无需打开拾时，开关在各学习软件的设置里。</p><button data-demo>查看示例数据</button></section>'
  );
}
function render() {
  const view = page();
  $('nav').innerHTML = Object.entries({ home: '概览', calendar: '日历', settings: '设置' })
    .filter(([i]) => !demo || i !== 'settings')
    .map(
      ([i, v]) =>
        '<a href="#' +
        i +
        '" ' +
        (view === i ? 'aria-current="page"' : '') +
        '>' +
        icon(i) +
        v +
        '</a>'
    )
    .join('');
  syncText();
  $('#add').innerHTML = icon('plus') + '补录';
  $('#add').disabled = demo;
  main.innerHTML =
    (demo ? '<button class="banner" data-demo>正在预览示例数据 · 退出预览</button>' : '') +
    (view === 'calendar' ? calendar() : view === 'settings' && !demo ? settings() : home());
  if (view === 'calendar') {
    const grid = $('.year'),
      target = $('.heat [data-day="' + selected + '"]');
    if (target) grid.scrollLeft = target.offsetLeft - grid.offsetLeft - grid.clientWidth / 2;
  }
}
function modal(title, body, onSubmit, ok = '保存') {
  sheet.innerHTML =
    '<form><div class="title"><h2>' +
    title +
    '</h2><button type="button" class="bare" aria-label="关闭" data-close>' +
    icon('close') +
    '</button></div>' +
    body +
    '<p class="err" role="alert"></p>' +
    (onSubmit ? '<button class="primary" type="submit">' + ok + '</button>' : '') +
    '</form>';
  if (!sheet.open) sheet.showModal();
  $('form').onsubmit = async (e) => {
    e.preventDefault();
    const submit = e.submitter;
    if (submit) submit.disabled = true;
    try {
      await onSubmit?.(Object.fromEntries(new FormData(e.target)));
    } catch (error) {
      $('.err').textContent = error.message;
    } finally {
      if (submit) submit.disabled = false;
    }
  };
}
function edit(r) {
  const t = page() === 'calendar' ? selected : today();
  const end =
    r?.end || (t === today() ? Math.floor(Date.now() / minute) * minute : t + 19 * 3600000);
  const start = r?.start || end - 30 * minute;
  const options = [...new Set([...names, ...rows.map((v) => v.app), '纸质阅读'])];
  modal(
    r ? '编辑记录' : '补录学习时间',
    '<label>学习软件或活动<input required name="app" list="options" maxlength="32" placeholder="如 每日说、纸质阅读" value="' +
      esc(r?.app || '') +
      '"></label><datalist id="options">' +
      options.map((x) => '<option value="' + esc(x) + '"></option>').join('') +
      '</datalist>' +
      '<div class="suggest">' +
      names.map((n) => '<button type="button" data-name="' + n + '">' + n + '</button>').join('') +
      '</div>' +
      '<label>开始时间<input type="datetime-local" step="1" name="start" required value="' +
      localTime(start) +
      '"></label><label>结束时间<input type="datetime-local" step="1" name="end" required value="' +
      localTime(end) +
      '"></label>' +
      '<div class="title"><span id="diff"></span>' +
      (r
        ? '<button type="button" data-remove="' + r.id + '" class="danger">删除记录</button>'
        : '') +
      '</div>',
    async (v) => {
      const obj = {
        id: r?.id || crypto.randomUUID(),
        device: r?.device || device(),
        app: v.app.trim(),
        start: +new Date(v.start),
        end: +new Date(v.end),
      };
      if (!valid(obj)) throw Error('请输入名称与有效时段，单次最长 24 小时');
      if (obj.end > Date.now() + 1000) throw Error('结束时间不能晚于现在');
      if (page() === 'calendar') {
        selected = dayStart(obj.start);
        month = periods(selected).month[0];
      }
      await write([obj]);
      toast('记录已保存');
    }
  );
  const update = () => {
    const start = +new Date($('[name=start]').value),
      end = +new Date($('[name=end]').value);
    $('#diff').textContent = end > start ? '共 ' + duration(end - start) : '请检查起止时间';
  };
  $('form').oninput = update;
  update();
}
const field = (name, title, value = '') =>
  '<label>' +
  title +
  '<input name="' +
  name +
  '" required maxlength="32" value="' +
  esc(value) +
  '"></label>';
async function sources() {
  const list = await api('sources');
  modal(
    '管理授权',
    list
      .map(
        (s) =>
          '<div class="title"><span>' +
          esc(s.app) +
          ' · ' +
          esc(s.device) +
          '</span><button type="button" data-revoke="' +
          s.id +
          '">撤销</button></div>'
      )
      .join('') || '<p>尚未授权任何学习软件。</p>'
  );
}
function connect() {
  modal(
    '接入学习软件',
    '<label>软件名称<input required maxlength="32" name="app" list="apps" value="每日说"></label><datalist id="apps"><option>每日说</option><option>B站听力</option></datalist>' +
      field('device', '来源设备', 'iPhone') +
      '<p>每个设备和软件单独授权。接入码只能新增记录，不能读取、修改或删除记录。</p>',
    async (v) => {
      const { key } = await api('sources', v);
      modal(
        '接入码已生成',
        '<p>请复制到对应设备上接入版的「连接拾时」。接入码只显示一次，请勿分享。</p><textarea readonly rows="4" id="code">' +
          location.origin +
          '#' +
          key +
          '</textarea><button type="button" data-copy>复制接入码</button>'
      );
    },
    '生成接入码'
  );
}
async function importFile(file) {
  if (!file) return;
  const json = JSON.parse(await file.text());
  if (
    json?.format !== 'shishi-1' ||
    !Array.isArray(json.rows) ||
    json.rows.some((r) => !valid(r) || r.end > Date.now() + 60000)
  )
    throw Error('备份格式或时间有误');
  const existing = new Set(rows.map((r) => r.id)),
    fresh = [
      ...new Map(
        json.rows.filter((r) => !existing.has(r.id)).map((r) => [r.id, clean(r)])
      ).values(),
    ];
  if (!fresh.length) return toast('没有需要导入的记录');
  modal(
    '导入备份',
    '<p>将新增 ' + fresh.length + ' 条记录，包括备份中曾删除的记录。现有记录不会被覆盖。</p>',
    async () => {
      await write(fresh);
      toast('导入完成');
    },
    '确认导入'
  );
}
async function click(b) {
  const a = b.dataset;
  if ((b.id === 'sync' && demo) || 'demo' in a) {
    demo = !demo;
    location.hash = 'home';
    await refresh();
    if (!demo) sync();
    return;
  }
  if (b.id === 'sync') return sync(true);
  if ('close' in a) return sheet.close();
  if (a.day) {
    selected = +a.day;
    month = periods(selected).month[0];
    location.hash = 'calendar';
    render();
    return;
  }
  if (a.month) {
    const d = new Date(month);
    month = +new Date(d.getFullYear(), d.getMonth() + Number(a.month), 1);
    selected = month;
    return render();
  }
  if (a.range) {
    range = +a.range;
    return render();
  }
  if (demo) return toast('示例仅供预览');
  if ('name' in a) {
    $('[name=app]').value = a.name;
    return;
  }
  if ('add' in a || b.id === 'add') return edit();
  if (a.edit) return edit(rows.find((r) => r.id === a.edit));
  if (a.remove)
    return modal(
      '删除这段记录？',
      '<p>已连接的设备同步后也会删除这段记录。</p>',
      async () => write([{ id: a.remove, deleted: true }]),
      '确认删除'
    );
  if ('device' in a)
    return modal('本机名称', field('device', '名称', device()), (v) => {
      if (!label(v.device)) throw Error('请输入设备名称');
      localStorage.setItem(deviceKey, v.device.trim());
      sheet.close();
      render();
    });
  if (pages && 'probe' in a) {
    b.disabled = true;
    b.textContent = '检测中…';
    try {
      const r = await fetch(pages + '/api/status', {
        signal: AbortSignal.timeout(7000),
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
      });
      if (!r.ok || !(await r.json()).ready) throw Error();
      modal('同步服务可达', '<p>此设备可以访问拾时云端。连接后即可同步学习记录。</p>');
    } catch {
      modal(
        '暂时连不上同步服务',
        '<p>本机补录、日历和备份仍可使用。请换网络重试，或使用「导出 JSON」在其他设备导入。</p>'
      );
    } finally {
      b.disabled = false;
      b.textContent = '检测同步服务';
    }
    return;
  }
  if (pages && 'pair' in a)
    return modal(
      '连接同步',
      '<label>设备同步码<input type="password" autocomplete="off" required name="code" placeholder="sync- 开头"></label><p>在已连接的拾时云端版「设置 → 连接 GitHub 版」生成。只在个人设备使用。此浏览器会保存同步码，并合并本机与云端记录。</p>',
      async (v) => {
        const code = v.code.trim();
        if (!/^sync-[a-f0-9-]{72}$/.test(code)) throw Error('请使用设备同步码，请勿输入管理密钥。');
        await api('records?since=9007199254740991', null, code);
        localStorage.setItem('shishi.pages.sync', code);
        sheet.close();
        await sync(true);
      },
      '连接并同步'
    );
  if (!pages && 'dashboard' in a)
    return modal(
      '连接 GitHub 版',
      field('device', '设备名称', 'iPhone') +
        '<p>设备同步码允许读取、修改和删除学习记录，不能管理授权。可在「管理授权」中撤销。</p>',
      async (v) => {
        const { key } = await api('sources', {
          device: v.device,
          app: '拾时同步',
          dashboard: true,
        });
        modal(
          '设备同步码',
          '<p>只在自己的拾时 GitHub 版「设置 → 连接同步」中使用，不要分享。</p><textarea readonly rows="4" id="code">' +
            esc(key) +
            '</textarea><button type="button" data-copy>复制同步码</button>'
        );
      },
      '生成同步码'
    );
  if (!pages && 'auth' in a)
    return modal(
      '连接云端',
      '<label>管理密钥<input name="key" type="password" required autocomplete="off"></label><p>仅在自己的设备上保存密钥。其他软件请使用单独的接入码。</p>',
      async (v) => {
        await api('sources', null, v.key.trim());
        localStorage.admin = v.key.trim();
        sheet.close();
        await sync(true);
      },
      '连接并同步'
    );
  if ('connect' in a) return connect();
  if ('sources' in a) return sources();
  if (a.revoke)
    return modal(
      '撤销授权？',
      '<p>保留原有记录，停止接收这台设备的新记录。</p>',
      async () => {
        await api('sources', { remove: a.revoke });
        await sources();
      },
      '确认撤销'
    );
  if ('copy' in a) {
    $('#code').select();
    await navigator.clipboard.writeText($('#code').value);
    b.textContent = '已复制';
    return;
  }
  if ('export' in a) {
    const anchor = document.createElement('a');
    anchor.download = '拾时-' + key(Date.now()) + '.json';
    anchor.href = URL.createObjectURL(
      new Blob([JSON.stringify({ format: 'shishi-1', rows: rows.map(clean) })], {
        type: 'application/json',
      })
    );
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
  }
  if ('import' in a) {
    const input = $('#file');
    input.onchange = () =>
      importFile(input.files[0]).catch(() => toast('无法读取，请选择有效的拾时备份'));
    input.click();
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && (!b.form || b.type !== 'submit')) click(b).catch((e) => toast(e.message));
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});
window.addEventListener('online', () => sync());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) sync();
});
setInterval(() => {
  if (!document.hidden) {
    if (lastDay !== today()) {
      lastDay = today();
      render();
    }
    if (page() !== 'settings' && !sheet.open) sync();
  }
}, 60000);
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => toast('离线缓存初始化失败'));
refresh()
  .then(() => sync())
  .catch(() => {
    main.textContent = '无法访问本机存储，请允许此站点使用浏览器存储后重试。';
  });
