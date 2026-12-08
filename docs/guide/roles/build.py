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
用法：
  python3 docs/guide/roles/build.py            全部角色 → docs/guide/roles/out/<角色>.html + index.html
  python3 docs/guide/roles/build.py engineer   只生成一个
作用域（写画面时最外层要套上）：
  pages/<x>/index.wxss      → <div class="pg-<x>">…
  components/<y>/index.wxss → <div class="cp-<y>">…
  custom-tab-bar            → .cp-tabbar（用 common.js 的 tabbar()）
  电脑后台 admin.css         → <div class="pc">…（画面的 meta 写 {device: 'laptop'}）
"""
import re, sys, json, base64, pathlib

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


def build_role(d, css):
    folder = HERE / d['key']
    js = [icons_js(), assets_js(), read('common.js')]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('screens*.js'))]
    js += [f.read_text(encoding='utf-8') for f in sorted(folder.glob('flows*.js'))]
    js.append(read('engine.js'))
    faq = ''
    if (folder / 'faq.json').exists():
        import html as _h
        items = json.loads((folder / 'faq.json').read_text(encoding='utf-8'))
        faq = ('<section class="g-faq" aria-label="常见情况"><h2>常见情况</h2><dl>' +
               ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (_h.escape(x['q']), _h.escape(x['a'])) for x in items) + '</dl></section>')
    html = (read('page.html').replace('/*CSS*/', css).replace('<!--TITLE-->', d['title']).replace('<!--LEDE-->', d['lede']).replace('<!--FAQ-->', faq)
            .replace('/*JS*/', '\n'.join(js).replace('</script', '<\\/script')))
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    (out / (d['key'] + '.html')).write_text(html, encoding='utf-8')
    # 核对用：每一步结束时的样子全部摆出来
    (out / (d['key'] + '-gallery.html')).write_text(html.replace('<script>', '<script>window.GUIDE_GALLERY = true;', 1), encoding='utf-8')
    print('written', d['key'] + '.html', len(html) // 1024, 'KB')


def build_index(all_roles):
    cards = ''.join('<a class="g-role" href="%s.html"><b>%s</b><span>%s</span><i>看教程 ›</i></a>' % (d['key'], d['name'], d.get('desc', '')) for d in all_roles)
    html = (read('index.html').replace('/*CSS*/', read('chrome.css')).replace('<!--CARDS-->', cards))
    (HERE / 'out' / 'index.html').write_text(html, encoding='utf-8')
    print('written index.html')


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
        build_index(rs)
    if want_publish:
        publish()
