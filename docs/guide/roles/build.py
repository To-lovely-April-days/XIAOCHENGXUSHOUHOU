#!/usr/bin/env python3
"""
按角色的操作教程：生成器。

界面不是另画的：直接读小程序真实的样式文件（miniprogram/**/*.wxss），把 rpx 换成 px、
给每个页面 / 组件套一层作用域，再用和 wxml 一样的类名拼出页面。所以小程序样式改了，重新跑一遍这里就跟着变。

用法：python3 docs/guide/roles/build.py   → 生成 docs/guide/roles/out/*.html
"""
import re, base64, pathlib

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
MP = ROOT / 'miniprogram'
OLD = ROOT / 'server/src/Huotong.AfterSales.Api/wwwroot/admin/guide.html'

CHROME = ['btn', 'controls', 'demo', 'device', 'eyebrow', 'finger', 'laptop', 'lede', 'now-count', 'now', 'phone', 'screen', 'scroll', 'side', 'stage', 'steps', 'step', 'tabs', 'tab', 'where', 'who', 'wrap']

TAGS = {'view': 'div', 'text': 'span', 'image': 'img', 'scroll-view': 'div', 'button': 'button', 'input': 'input', 'textarea': 'textarea'}


def conv_values(css):
    css = re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%g' % (float(m.group(1)) / 2)) + 'px', css)
    css = re.sub(r'(\d+)vh', lambda m: 'calc(var(--mp-vh) * %g)' % (int(m.group(1)) / 100), css)
    return css


def fix_selector(sel, scope):
    sel = sel.strip()
    if not sel:
        return sel
    # 小程序的标签选择器换成网页里对应的标签
    sel = re.sub(r'(?<![\w.#\-:\[=])(scroll-view|view|text|image)(?![\w\-])', lambda m: TAGS[m.group(1)], sel)
    if sel.startswith('page'):
        return scope + sel[4:]
    if sel.startswith(':host'):
        return scope + sel[5:]
    return scope + ' ' + sel


def scope_css(css, scope):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i, n = [], 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            break
        head = css[i:j].strip()
        # 找到配对的右括号
        depth, k = 1, j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(css[k], 0)
            k += 1
        body = css[j + 1:k - 1]
        if head.startswith('@keyframes') or head.startswith('@font-face'):
            out.append(head + '{' + body + '}')
        elif head.startswith('@'):
            out.append(head + '{' + scope_css(body, scope) + '}')
        else:
            sels = ', '.join(fix_selector(s, scope) for s in head.split(','))
            out.append(sels + ' {' + body.strip() + '}')
        i = k
    return '\n'.join(out)


def wxss(path, scope):
    return '/* ' + path + ' */\n' + scope_css(conv_values((MP / path).read_text(encoding='utf-8')), scope)


def data_uri(path):
    b = (MP / path).read_bytes()
    mime = 'image/svg+xml' if path.endswith('.svg') else 'image/png'
    return 'data:%s;base64,%s' % (mime, base64.b64encode(b).decode())


def icons_js():
    s = (MP / 'utils/icons.js').read_text(encoding='utf-8')
    s = s[:s.index('module.exports')]
    return '(function(){' + s + 'window.mpIcon = get;})();'


def chrome_css():
    """网页本身的版式（左边设备、右边步骤）沿用登录注册教程那一页的"""
    s = OLD.read_text(encoding='utf-8')
    a = s.index('<style>') + 7
    b = s.index('/* ---------- 小程序界面')
    c = s.index('/* ---------- 常见情况')
    d = s.index('</style>')
    css = s[a:b] + s[c:d]
    # 这些类名和小程序里的 .tab / .btn / .tabs 会撞，统一加 g- 前缀
    return re.sub(r'\.(' + '|'.join(CHROME) + r')(?![\w-])', r'.g-\1', css)


def build(name, title, lede, styles, screens_js, flows_js, tabs_html):
    css = [chrome_css(), (HERE / 'frame.css').read_text(encoding='utf-8'), wxss('app.wxss', '.mp')]
    css += [wxss(p, '.mp ' + sc) for p, sc in styles]
    engine = (HERE / 'engine.js').read_text(encoding='utf-8')
    html = (HERE / 'page.html').read_text(encoding='utf-8')
    html = (html.replace('/*CSS*/', '\n'.join(css)).replace('<!--TITLE-->', title).replace('<!--LEDE-->', lede)
            .replace('<!--TABS-->', tabs_html)
            .replace('/*JS*/', icons_js() + '\nvar ASSET = {claim: "' + data_uri('assets/ui/claim.svg') + '"};\n' +
                     screens_js + '\n' + flows_js + '\n' + engine))
    out = HERE / 'out'
    out.mkdir(exist_ok=True)
    (out / (name + '.html')).write_text(html, encoding='utf-8')
    print('written', out / (name + '.html'), len(html))


if __name__ == '__main__':
    build('engineer', '售后工程师怎么用', '下面的手机会自己操作一遍，界面和你手机里的小程序一样。可以随时暂停，也可以点右边的步骤直接跳过去看。',
          [('pages/home/index.wxss', '.pg-home'), ('pages/orders/index.wxss', '.pg-orders'), ('pages/order-detail/index.wxss', '.pg-order-detail'),
           ('components/home-engineer/index.wxss', '.cp-home-engineer'), ('custom-tab-bar/index.wxss', '.cp-tabbar'),
           ('components/nav-bar/index.wxss', '.cp-nav-bar'), ('components/urgency-tag/index.wxss', '.cp-urgency-tag'),
           ('components/avatar/index.wxss', '.cp-avatar'), ('components/ui-icon/index.wxss', '.cp-ui-icon')],
          (HERE / 'screens.js').read_text(encoding='utf-8'), (HERE / 'flows-engineer.js').read_text(encoding='utf-8'),
          '<button class="g-tab" role="tab" data-flow="claim" aria-selected="true">接单<small>在大厅认领工单</small></button>')
