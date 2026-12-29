#!/usr/bin/env python3
"""
按角色的操作教程：生成器。

界面不是另画的：直接读小程序真实的样式文件（miniprogram/**/*.wxss），把 rpx 换成 px、
给每个页面 / 组件套一层作用域，再用和 wxml 一样的类名拼出页面。小程序样式改了，重新跑一遍这里就跟着变。

目录：
  common.js / engine.js / chrome.css / frame.css / page.html   所有角色共用
  <角色>/meta.json        {"title": "...", "lede": "...", "order": 1, "name": "售后工程师", "desc": "一句话"}
  <角色>/screens*.js      画面：GUIDE.screen(name, fn)
  <角色>/flows*.js        教程：GUIDE.flow(key, label, small, steps)
  index.html / index.css / index.js   目录页（Google Material 的样子）
  updates.json            更新记录：哪天、改了什么、涉及哪几段。目录页上的「新」「更新」标签、最上面的大卡片、最下面的更新记录都从这里来
  covers.json             目录页每段教程的封面用哪一步的画面（不写就用中间那一步）
用法：
  python3 docs/guide/roles/build.py            全部角色 → docs/guide/roles/out/<角色>.html + index.html + covers-<角色>.js
  python3 docs/guide/roles/build.py engineer   只生成一个（不重新生成目录页）
目录页的封面是把画面代码真的跑一遍截下来的，用 macOS 自带的 osascript（没有 node）；别的系统上没有 osascript 时目录页照样生成，只是没有封面。
作用域（写画面时最外层要套上）：
  pages/<x>/index.wxss      → <div class="pg-<x>">…
  components/<y>/index.wxss → <div class="cp-<y>">…
  custom-tab-bar            → .cp-tabbar（用 common.js 的 tabbar()）
  电脑后台 admin.css         → <div class="pc">…（画面的 meta 写 {device: 'laptop'}）
"""
import re, sys, json, base64, pathlib, hashlib, subprocess, tempfile, html as _html

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
MP = ROOT / 'miniprogram'
ADMIN = ROOT / 'server/src/Huotong.AfterSales.Api/wwwroot/admin'

TAGS = {'view': 'div', 'text': 'span', 'image': 'img', 'scroll-view': 'div'}


def conv_values(css):
    css = re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%g' % (float(m.group(1)) / 2)) + 'px', css)
    css = re.sub(r'(\d+)vh', lambda m: 'calc(var(--mp-vh) * %g)' % (int(m.group(1)) / 100), css)
    return css


def fix_selector(sel, scope, root_names):
    sel = sel.strip()
    if not sel:
        return sel
    # 小程序的标签选择器换成网页里对应的标签
    sel = re.sub(r'(?<![\w.#\-:\[=])(scroll-view|view|text|image)(?![\w\-])', lambda m: TAGS[m.group(1)], sel)
    for r in root_names:
        if sel == r or sel.startswith(r + ' ') or sel.startswith(r + '.') or sel.startswith(r + ':'):
            return scope + sel[len(r):]
    return scope + ' ' + sel


def scope_css(css, scope, root_names=('page', ':host')):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(css[k], 0)
            k += 1
        body = css[j + 1:k - 1]
        if head.startswith('@keyframes') or head.startswith('@font-face'):
            out.append(head + '{' + body + '}')
        elif head.startswith('@'):
            out.append(head + '{' + scope_css(body, scope, root_names) + '}')
        else:
            out.append(', '.join(fix_selector(s, scope, root_names) for s in head.split(',')) + ' {' + body.strip() + '}')
        i = k
    return '\n'.join(out)


def all_wxss():
    """小程序所有样式：先全局，再页面，最后组件（组件的同名类压过页面的）"""
    parts = ['/* app.wxss */\n' + scope_css(conv_values((MP / 'app.wxss').read_text(encoding='utf-8')), '.mp')]
    for f in sorted(MP.glob('pages/*/index.wxss')):
        parts.append('/* %s */\n' % f.parent.name + scope_css(conv_values(f.read_text(encoding='utf-8')), '.mp .pg-' + f.parent.name))
    for f in sorted(MP.glob('components/*/index.wxss')):
        parts.append('/* %s */\n' % f.parent.name + scope_css(conv_values(f.read_text(encoding='utf-8')), '.mp .cp-' + f.parent.name))
    parts.append('/* custom-tab-bar */\n' + scope_css(conv_values((MP / 'custom-tab-bar/index.wxss').read_text(encoding='utf-8')), '.mp .cp-tabbar'))
    return '\n'.join(parts)


def admin_css():
    """电脑后台的样式，套在 .pc 里"""
    return '/* admin.css */\n' + scope_css((ADMIN / 'css/admin.css').read_text(encoding='utf-8'), '.mp .pc', (':root', 'html', 'body'))


def assets_js():
    """小程序里用到的图片（assets/ 下的 svg / png）做成 ASSET['ui/claim.svg'] 这样的表"""
    items = {}
    for f in sorted((MP / 'assets').rglob('*')):
        if f.suffix.lower() in ('.svg', '.png') and f.stat().st_size < 60000:
            mime = 'image/svg+xml' if f.suffix.lower() == '.svg' else 'image/png'
            items[str(f.relative_to(MP / 'assets'))] = 'data:%s;base64,%s' % (mime, base64.b64encode(f.read_bytes()).decode())
    return 'var ASSET = ' + json.dumps(items) + ';'


def icons_js():
    s = (MP / 'utils/icons.js').read_text(encoding='utf-8')
    return '(function(){' + s[:s.index('module.exports')] + 'window.mpIcon = get;})();'


def read(name):
    return (HERE / name).read_text(encoding='utf-8')


def roles():
    out = []
    for m in sorted(HERE.glob('*/meta.json')):
        d = json.loads(m.read_text(encoding='utf-8'))
        d['key'] = m.parent.name
        out.append(d)
    return sorted(out, key=lambda d: d.get('order', 99))


def logo_html():
    f = HERE / 'supervisor-pc/screens-0-logo.js'
    m = re.search(r"mark:\s*'([^']+)'", f.read_text(encoding='utf-8')) if f.exists() else None
    return '<img alt="" src="%s">' % m.group(1) if m else ''


def load_updates():
    return sorted(json.loads(read('updates.json')), key=lambda u: u['date'], reverse=True) if (HERE / 'updates.json').exists() else []


def build_role(d, css):
    folder = HERE / d['key']
    # 页面上「新」「更新」标签、哪几步是新加的、用到的图标，交给 engine.js
    info = {'role': d['key'], 'days': TAG_DAYS, 'icons': {k: ICONS[k] for k in ('play_arrow', 'pause', 'replay', 'check', 'arrow_forward', 'person')},
            'updates': [{'date': u['date'], 'items': [it for it in u['items'] if it['role'] == d['key']]} for u in load_updates()]}
    info['updates'] = [u for u in info['updates'] if u['items']]
    js = [icons_js(), assets_js(), read('common.js')]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('screens*.js'))]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('flows*.js'))]
    js.append('var GUIDE_PAGE = %s;' % json.dumps(info, ensure_ascii=False))
    js.append(read('engine.js'))
    faq = ''
    if (folder / 'faq.json').exists():
        items = json.loads((folder / 'faq.json').read_text(encoding='utf-8'))
        faq = ('  <section class="p-faq" id="faq" aria-label="常见问题"><h2>常见问题</h2><div class="p-faq-l">' +
               ''.join('<details><summary><span>%s</span>%s</summary><p>%s</p></details>' % (_html.escape(x['q']), svg('expand_more'), _html.escape(x['a'])) for x in items) + '</div></section>')
    page = read('page.html')
    for name in ICONS:
        page = page.replace('<!--ic:%s-->' % name, svg(name))
    page = (page.replace('/*CSS*/', css + '\n' + read('index.css') + '\n' + read('page.css')).replace('<!--LOGO-->', logo_html()).replace('<!--ROLE-->', d['key'])
            .replace('<!--NAME-->', _html.escape(d['name'])).replace('<!--LEDE-->', _html.escape(d['lede'])).replace('<!--FAQ-->', faq)
            .replace('/*JS*/', '\n'.join(js).replace('</script', '<\\/script')))
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    (out / (d['key'] + '.html')).write_text(page, encoding='utf-8')
    # 核对用：每一步结束时的样子全部摆出来
    (out / (d['key'] + '-gallery.html')).write_text(page.replace('<script>', '<script>window.GUIDE_GALLERY = true;', 1), encoding='utf-8')
    print('written', d['key'] + '.html', len(page) // 1024, 'KB')


# ---------------------------------------------------------------- 目录页
# Google Material Icons 的官方图形（24 格），目录页上用到的几个
ICONS = {
    'search': 'M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z',
    'arrow_forward': 'M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z',
    'play_arrow': 'M8 5v14l11-7z',
    'schedule': 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
    'check': 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
    'close': 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
    'history': 'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z',
    'expand_more': 'M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z',
    'arrow_back': 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
    'chevron_right': 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z',
    'skip_previous': 'M6 6h2v12H6zm3.5 6l8.5 6V6z',
    'skip_next': 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z',
    'pause': 'M6 19h4V5H6v14zm8-14v14h4V5h-4z',
    'replay': 'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z',
    'person': 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z',
}
TAG_DAYS = 30          # 「新」「更新」标签保留几天
LOG_SHOWN = 3          # 更新记录先显示几条，再早的收起来
SUGGEST = ['补卡', '删除工单', '收费', '打卡', '导出', '登录']


def svg(name):
    return '<svg class="m-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="%s"/></svg>' % ICONS[name]


# 把一个角色的画面代码跑一遍：每一段教程、每一步结束时的画面（和核对页 *-gallery.html 摆出来的一样）
_JXA_HEAD = ('ObjC.import("Foundation"); var window = this; '
             'function btoa(s) { var c = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", o = "", i = 0; for (; i < s.length; i += 3) { '
             'var x = s.charCodeAt(i), y = s.charCodeAt(i + 1), z = s.charCodeAt(i + 2), n = (x << 16) | ((y || 0) << 8) | (z || 0); '
             'o += c[n >> 18] + c[(n >> 12) & 63] + (isNaN(y) ? "=" : c[(n >> 6) & 63]) + (isNaN(z) ? "=" : c[n & 63]); } return o; }')
_JXA_TAIL = r"""
;(function () {
  function applyAll(step) {
    var v = { name: '', state: {} }, sel = [];
    step.ops.forEach(function (o) {
      if (o.op === 'screen') v = { name: o.name, state: Object.assign({}, o.state) };
      else if (o.op === 'type') { v.state[o.key] = o.text; sel.push(o.key); }
      else if (o.op === 'set') Object.assign(v.state, o.patch);
      else if (o.op === 'tap' || o.op === 'reveal') sel.push(o.sel);
    });
    v.state.focus = ''; v.sel = sel.reverse();
    return v;
  }
  var res = GUIDE.flows.map(function (f) {
    var dur = 0;   // 这一段自己播完大约多久
    f.steps.forEach(function (s) { s.ops.forEach(function (o) { dur += o.op === 'wait' ? o.ms : o.op === 'tap' ? 900 : o.op === 'type' ? 500 + o.text.length * 75 : o.op === 'reveal' ? 500 : 150; }); });
    return { key: f.key, label: f.label, small: f.small, n: f.steps.length, dur: dur, titles: f.steps.map(function (s) { return s.title; }),
      covers: f.steps.map(function (st) {
        var v = applyAll(st), lap = GUIDE.meta[v.name].device === 'laptop';
        return { lap: lap, sel: v.sel, html: '<div class="mp">' + (lap ? '' : WX.status()) + GUIDE.screens[v.name](v.state) + '</div>' };
      }) };
  });
  $.NSString.alloc.initWithUTF8String(JSON.stringify(res)).writeToFileAtomicallyEncodingError(OUTPATH, true, 4, null);
})();
"""


def flows_plain(d):
    """没有 osascript 时的退路：只从 flows*.js 里读出每段的名字、说明、步骤标题，没有封面和时长"""
    out = []
    for f in sorted((HERE / d['key']).glob('flows*.js')):
        for part in re.split(r"(?=GUIDE\.flow\()", f.read_text(encoding='utf-8')):
            m = re.match(r"GUIDE\.flow\('([\w-]+)',\s*'([^']*)',\s*'([^']*)'", part)
            if m:
                titles = re.findall(r"\{\s*title:\s*'((?:[^'\\]|\\.)*)'", part)
                out.append({'key': m.group(1), 'label': m.group(2), 'small': m.group(3), 'n': len(titles), 'dur': 0, 'titles': titles, 'covers': None})
    return out


def flows_data(d):
    folder = HERE / d['key']
    js = [_JXA_HEAD, icons_js(), assets_js(), read('common.js')]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('screens*.js'))]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('flows*.js'))]
    with tempfile.TemporaryDirectory() as tmp:
        src, out = pathlib.Path(tmp) / 'run.js', pathlib.Path(tmp) / 'out.json'
        src.write_text('\n'.join(js) + '\nvar OUTPATH = %s;' % json.dumps(str(out)) + _JXA_TAIL, encoding='utf-8')
        try:
            r = subprocess.run(['osascript', '-l', 'JavaScript', str(src)], capture_output=True, text=True)
        except FileNotFoundError:
            print('  ! 没有 osascript，%s 的封面没有生成' % d['key'])
            return flows_plain(d)
        if r.returncode or not out.exists():
            raise SystemExit('生成 %s 的封面时画面代码报错：%s' % (d['key'], (r.stderr or '').strip()[:600]))
        return json.loads(out.read_text(encoding='utf-8'))


_OVERLAY = re.compile(r'class="[^"]*(?:mask|backdrop|overlay|wx-toast|wx-modal|modal)[^"]*"')


def auto_cover(f):
    """封面默认用哪一步：从中间那一步往两边找，挑一个没有弹窗、提示盖着的画面（盖着的话封面是灰的）"""
    n, mid = f['n'], f['n'] // 2
    order = sorted(range(n), key=lambda i: (abs(i - mid), i))
    return next((f['covers'][i] for i in order if not _OVERLAY.search(f['covers'][i]['html'])), f['covers'][mid])


def dur_text(ms):
    if not ms:
        return ''
    s = ms / 1000
    return '约 1 分钟' if s >= 50 else '约 %d 秒' % (max(2, round(s / 10)) * 10)


def md(date):
    y, m, dd = date.split('-')
    return '%d月%d日' % (int(m), int(dd))


def device_html(c, sel):
    return ('<div class="g-device %s"><div class="g-screen"><div class="g-scroll cv-scroll" data-sel="%s">%s</div></div></div>'
            % ('g-laptop' if c['lap'] else 'g-phone', _html.escape(json.dumps(sel, ensure_ascii=False)), c['html']))


def build_index(all_roles, css):
    e = _html.escape
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    data = {d['key']: flows_data(d) for d in all_roles}
    picks = json.loads(read('covers.json')) if (HERE / 'covers.json').exists() else {}
    names = {d['key']: d['name'] for d in all_roles}
    labels = {(k, f['key']): f['label'] for k, fl in data.items() for f in fl}
    labels[('common', 'faq')] = '常见问题'
    updates = load_updates()
    for u in updates:
        for it in u['items']:
            if (it['role'], it['flow']) not in labels:
                raise SystemExit('updates.json 里的 %s/%s 找不到对应的教程' % (it['role'], it['flow']))

    def href(role, flow):
        return '%s.html#%s' % (role, flow)

    # 封面：一个角色一个文件，目录页上点到哪个岗位才加载哪个
    for f in out.glob('covers-*.js'):
        f.unlink()
    cover_urls = {}
    for d in all_roles:
        k, cov = d['key'], {}
        for f in data[k]:
            if not f['covers']:
                continue
            p = picks.get(k + '/' + f['key'], {})
            c = f['covers'][min(max(p['step'], 1), f['n']) - 1] if p.get('step') else auto_cover(f)   # step 从 1 数，和教程页上的「第几步」一样
            cov[f['key']] = {'lap': c['lap'], 'sel': [p['sel']] if p.get('sel') else c['sel'], 'html': c['html']}
        if cov:
            body = '(window.GUIDE_COVERS = window.GUIDE_COVERS || {})[%s] = %s;' % (json.dumps(k), json.dumps(cov, ensure_ascii=False))
            (out / ('covers-%s.js' % k)).write_text(body, encoding='utf-8')
            cover_urls[k] = 'covers-%s.js?v=%s' % (k, hashlib.md5(body.encode('utf-8')).hexdigest()[:8])
            print('written covers-%s.js' % k, len(body) // 1024, 'KB')

    # 卡片
    cards = ''
    for d in all_roles:
        k, tint = d['key'], ('t-' + d['tint']) if d.get('tint') else ''
        for f in data[k]:
            meta = ' · '.join(x for x in [dur_text(f['dur']), '%d 步' % f['n']] if x)
            cards += ('<article class="m-card %s" data-role="%s" data-flow="%s" data-text="%s" hidden><div class="m-cv"></div><div class="m-cb"><span class="m-eb">%s</span>'
                      '<h3><a class="m-go" href="%s">%s</a></h3><p>%s</p><div class="m-meta">%s<span>%s</span><span class="m-play">%s</span></div></div></article>'
                      % (tint, k, f['key'], e(d['name'] + f['label'] + f['small'] + ''.join(f['titles'])), e(d['name']), href(k, f['key']), e(f['label']), e(f['small']),
                         svg('schedule'), meta, svg('play_arrow')))
        faq_file = HERE / k / 'faq.json'
        if faq_file.exists():
            qs = [x['q'] for x in json.loads(faq_file.read_text(encoding='utf-8'))]
            cards += ('<article class="m-card %s" data-role="%s" data-flow="faq" data-text="%s" hidden><div class="m-cv is-faq"><div class="m-faq">%s</div></div><div class="m-cb"><span class="m-eb">%s</span>'
                      '<h3><a class="m-go" href="%s">常见问题</a></h3><p>登录不上、收不到提醒、忘了打卡</p><div class="m-meta"><span>%d 条</span><span class="m-play">%s</span></div></div></article>'
                      % (tint, k, e(d['name'] + '常见问题' + ''.join(qs)), ''.join('<div>%s</div>' % e(x) for x in qs[::-1][:4]), e(d['name']), href(k, 'faq'), len(qs), svg('arrow_forward')))
    roles_html = ''.join('<button type="button" class="m-role" data-role="%s" aria-pressed="false">%s<span>%s</span></button>' % (d['key'], svg('check'), e(d['name'])) for d in all_roles)

    # 最上面的大卡片：最新一条带 feature 的更新
    feat = ''
    fu = next((u for u in updates if u.get('feature')), None)
    if fu:
        ft = fu['feature']
        phones = ''
        for i, ph in enumerate(ft.get('phones', [])[:2]):
            f = next((x for x in data[ph['role']] if x['key'] == ph['flow']), None)
            if f and f['covers']:
                c = f['covers'][min(max(ph.get('step', 1), 1), f['n']) - 1]
                phones += '<div class="m-ph %s">%s<span>%s</span></div>' % ('ab'[i], device_html(c, [ph['sel']] if ph.get('sel') else c['sel']), e(ph.get('label', '')))
        btns = ''.join('<a class="m-btn %s" href="%s">%s%s</a>' % ('is-f' if i == 0 else 'is-o', href(b['role'], b['flow']), e(b['label']), svg('arrow_forward') if i == 0 else '')
                       for i, b in enumerate(ft.get('buttons', [])[:2]))
        feat = ('  <section class="m-feat" aria-label="最近更新"><div class="m-feat-t"><span class="m-badge new" data-fresh="%s">新 · %s</span><h2>%s</h2><p>%s</p><div class="m-feat-b">%s</div></div>'
                '<div class="m-feat-ph" aria-hidden="true">%s</div></section>' % (fu['date'], md(fu['date']), '<br>'.join(e(x) for x in ft['title']), e(ft['desc']), btns, phones))

    # 更新记录
    log = ''
    if updates:
        lis = ''
        for i, u in enumerate(updates):
            links = ''.join('<a class="m-chip" href="%s"><small>%s</small>%s</a>' % (href(it['role'], it['flow']), e(names[it['role']]), e(labels[(it['role'], it['flow'])])) for it in u['items'])
            lis += ('<li%s><div class="m-log-i">%s</div><div><time>%s</time><b>%s</b><p>%s</p><div class="m-lk">%s</div></div></li>'
                    % (' hidden' if i >= LOG_SHOWN else '', svg('history'), md(u['date']), e(u['title']), e(u.get('desc', '')), links))
        more = '<button type="button" class="m-tbtn m-more" id="more">更早的更新%s</button>' % svg('expand_more') if len(updates) > LOG_SHOWN else ''
        log = '  <section class="m-log" id="log"><h2>更新记录</h2><ol>%s</ol>%s</section>' % (lis, more)

    logo = logo_html()
    dir_data = {'days': TAG_DAYS, 'first': all_roles[0]['key'], 'who': {d['key']: d.get('who', '') for d in all_roles}, 'covers': cover_urls,
                'updates': [{'date': u['date'], 'items': [{'role': it['role'], 'flow': it['flow'], 'kind': it['kind']} for it in u['items']]} for u in updates]}
    page = read('index.html')
    for name in ICONS:
        page = page.replace('<!--ic:%s-->' % name, svg(name))
    page = (page.replace('/*CSS*/', css + '\n' + read('index.css')).replace('<!--LOGO-->', logo)
            .replace('<!--SUGG-->', ''.join('<button type="button" class="m-chip" data-q="%s">%s</button>' % (x, x) for x in SUGGEST))
            .replace('<!--FEAT-->', feat).replace('<!--ROLES-->', roles_html).replace('<!--CARDS-->', cards).replace('<!--LOG-->', log)
            .replace('/*DATA*/', json.dumps(dir_data, ensure_ascii=False).replace('</', '<\\/')).replace('/*JS*/', read('index.js').replace('</script', '<\\/script')))
    (out / 'index.html').write_text(page, encoding='utf-8')
    print('written index.html', len(page) // 1024, 'KB')


def publish():
    """把成品（不含核对页）放进后台的静态目录：线上地址是 /admin/guide/index.html"""
    import shutil
    dst = HERE.parents[2] / 'server/src/Huotong.AfterSales.Api/wwwroot/admin/guide'
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    for f in sorted((HERE / 'out').glob('*.html')):
        if not f.name.endswith('-gallery.html'):
            shutil.copy(f, dst / f.name)
    for f in sorted((HERE / 'out').glob('covers-*.js')):   # 目录页的封面
        shutil.copy(f, dst / f.name)
    print('published to', dst)


if __name__ == '__main__':
    if '--publish' in sys.argv:
        sys.argv.remove('--publish')
        want_publish = True
    else:
        want_publish = False
    css = '\n'.join([read('chrome.css'), read('frame.css'), all_wxss(), admin_css()])
    only = sys.argv[1:]
    rs = roles()
    for d in rs:
        if not only or d['key'] in only:
            build_role(d, css)
    if not only:
        build_index(rs, css)
    if want_publish:
        publish()
