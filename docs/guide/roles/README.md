# 按角色的操作教程 · 怎么写

教程是一个会自己操作的手机：左边选看哪一段，中间手机里是小程序的画面，右边是这一步的说明和步骤。**画面必须和现在的小程序一模一样**——
样式不用写，`build.py` 会把 `miniprogram/**/*.wxss` 全部转成网页样式；你要做的是照着 wxml 把结构和类名原样拼出来。

## 目录

```
common.js      共用的小工具：GUIDE.screen / GUIDE.flow、S W P T X R、h、ico、avatar、urgency、WX.*、navBar、tabbar
engine.js      播放引擎，岗位页上的目录、播放条、步骤清单、标签也是它画的（不用改）
page.html / page.css   岗位页的模板和版式（Google Material 的样子；不用改）
chrome.css     手机 / 电脑外框、手指、核对页（不用改）
frame.css      手机外框、微信自带的弹窗等（缺什么微信原生的东西可以加在这里）
<角色>/meta.json、screens-*.js、flows-*.js
out/<角色>.html          成品
out/<角色>-gallery.html  每一步结束时的样子全部摆出来（核对用）
index.html / index.css / index.js   目录页；index.css 里的颜色、顶栏、标签（--m-*、.m-bar、.m-badge…）岗位页也在用
updates.json   更新记录：目录页和岗位页上的「新」「更新」标签、目录页最上面的大卡片和最下面的「更新记录」都从这里来
covers.json    目录页每段教程的封面用哪一步的画面（不写就自动挑）
out/index.html、out/covers-<角色>.js   目录页成品和它的封面（一个角色一个文件，点到哪个岗位才加载哪个）
```

## 目录页和「更新」标签

教程加了一段、或者某一段的步骤变了，在 `updates.json` 最前面加一条，再全部重新生成：

```json
{ "date": "2026-12-29", "title": "一句话说改了什么", "desc": "再补一句说明（可以不写）",
  "items": [ { "role": "engineer", "flow": "supp", "kind": "new" },        // 新增的一段 → 「新」
             { "role": "supervisor", "flow": "punch", "kind": "update", "steps": [6, 7, 8] },   // 步骤有增减、做法变了 → 「更新」；steps = 哪几步是新加的（从 1 数，可以不写）
             { "role": "common", "flow": "faq", "kind": "update" } ] }       // 常见问题用 flow: "faq"
```

- `role` 是角色文件夹的名字，`flow` 是 `GUIDE.flow('这个名字', …)`；写错了生成时会报错。
- 标签是打开页面时按日期算的：从 `date` 起保留 30 天（build.py 的 `TAG_DAYS`），到期自己消失，不用回来删。更新记录里那一条一直留着。
- 只改了措辞、步骤没变的不用写进来，免得满页都是标签。
- 岗位页上：左边目录里这一段带同样的标签，标题下面有一行「哪天新增 / 改了什么」，`steps` 里写的那几步在右边步骤清单上带「新」。
- 想让这次更新占最上面那张浅蓝色的大卡片，就给它加 `feature`（标题两行、一句说明、最多两个按钮、最多两部手机；手机用哪一段的第几步、滚到哪个 `data-t`）。照 `updates.json` 里现成的那条抄。大卡片始终显示最新一条带 `feature` 的更新。
- 封面默认从每段中间那一步往两边找一个没有弹窗盖着的画面。想指定就在 `covers.json` 里写：`{ "engineer/claim": { "step": 2, "sel": "tab-orders" } }`（`step` 从 1 数，和教程页上的「第几步」一样；`sel` 是要滚到眼前的那个 `data-t`，可以不写）。
- 封面是把画面代码真的跑一遍得到的，用 macOS 自带的 `osascript`。在别的系统上生成，目录页照样出来，只是没有封面。
- 岗位下面那行小字、封面的底色，在各角色 `meta.json` 的 `who` 和 `tint`（blue / green / yellow / red，不写就是浅灰）。

## 生成和上线

生成：`python3 docs/guide/roles/build.py <角色>`（只生成这一个角色，不动目录页）；不带角色名就是全部重新生成，包括目录页。

放到线上：`python3 docs/guide/roles/build.py --publish`（全部重新生成，成品不含核对页，连同目录页的封面一起放进 `server/.../wwwroot/admin/guide/`；线上地址 `/admin/guide/index.html`，老地址 `/admin/guide.html` 会转过去），然后照常打包部署后台。

## 画面怎么写（最重要）

1. 先读这个页面真实的 `miniprogram/pages/<x>/index.wxml`（以及它用到的组件的 wxml）和 `index.js` 里拼数据的那部分。
2. 照着 wxml 写 HTML 字符串：`<view>`→`<div>`，`<text>`→`<span>`，`<image>`→`<img>`，`<scroll-view>`→`<div>`（横向滑动的加类名 `mp-sx`），`<input>`/`<textarea>`→`<div>` 里放文字（占位字用页面自己的 placeholder-class）。
   **类名、嵌套层级一个都不能改、不能少**，条件分支按这一步的真实状态取。
3. 最外层套作用域，样式才会生效：
   - 页面：`<div class="pg-<页面目录名>">…</div>`，例如 `pages/order-detail` → `pg-order-detail`
   - 组件：`<div class="cp-<组件目录名>">…</div>`，例如 `components/home-sales` → `cp-home-sales`（放在页面里它该在的位置）
   - `ui-icon`、`avatar`、`urgency-tag`、`nav-bar`、底部菜单用 common.js 里现成的 `ico()`、`avatar()`、`urgency()`、`navBar()`、`tabbar(role, on)`；
     其它小组件（`status-tag`、`empty`、`progress-bar`、`assign-sheet`、`sales-sheet` 等）照它的 wxml 写，外面套 `cp-<名字>`。
4. 界面上的字（标题、按钮、提示、状态文案、弹窗内容）**从 wxml / js 里原样抄**，不要自己编界面上没有的东西。
   `wx.showModal` / `showToast` / `showLoading` / `showActionSheet` 用 `WX.modal()` / `WX.toast()` / `WX.actionSheet()`，文字照 js 里的抄。
5. 自定义导航栏的页面（几乎都是）顶部固定占 88px：sticky 的 `top` 写 88px；`statusBarHeight`=44，`navBarHeight`=44，右上角胶囊让出的宽度 `sideWidth`=97。
6. rpx 已经按 2rpx = 1px 换算；wxml 里行内 style 的 rpx 自己除以 2，`size="20"` 这类图标尺寸就是 20px。
7. 图片：`assets/` 下的用 `ASSET['ui/claim.svg']`；图标用 `mpIcon(name, color)`（名字见 `miniprogram/utils/icons.js`）。用户上传的照片、地图用纯色占位块（写清楚是什么，比如灰底上写「现场照片」），不要用真人照片、不要画商标。
8. 画面用 `GUIDE.screen('前缀-名字', function (s) { return '…'; })` 登记，`s` 是这一步的状态（开没开弹窗、填了什么字）。名字加上你这一组的前缀，免得和别人撞。
   要被手指点的元素加 `data-t="名字"`；要逐字输入的框加 `data-t="<key>"` 并显示 `s[key]`（`s.focus === key` 时是正在输入）。
9. 演示数据：人名、公司、电话、单号都是编的（不要用真实同事的名字，电话用 138 0000 xxxx 这种），同一段教程里前后要对得上。

## 教程怎么写

```js
GUIDE.flow('claim', '接单', '在大厅认领工单', [
  { title: '打开小程序，点底部的「大厅」', desc: '大白话说清楚这一步做什么、为什么。', who: '你',   // who 不写就是「你」；别人做的写「售后主管」等
    ops: [S('eng-home'), W(1400), P('tab-orders'), S('eng-hall'), W(500)] },
]);
```

- `S(画面, 初始状态)` 换画面；`W(毫秒)` 停一下；`P('x')` 手指点 `data-t="x"`；`T('key', '文字')` 点一下再逐字输入；`X({...})` 改状态；`R('x')` 把某个元素滚到看得见。
- 每一步的第一个动作必须是 `S(...)`，并且带上这一步开始时应有的完整状态（因为可以直接跳到任何一步）。
- 一步做一件事，标题是动作（「点右边的认领，再点确认」），说明用大白话，写清楚点哪里、会看到什么、有什么要注意的。6 步左右一段，最多 9 步。
- 流程要和真实的小程序一致：点了什么之后是弹窗、是跳页面还是提示，照 js 里的逻辑来。

## 不要做的事

- 不要改 `miniprogram/`、`server/` 下的任何文件，不要改 common.js / engine.js / build.py / chrome.css / page.* / index.*（需要共用的新工具，写在自己的 screens 文件里；确实要加微信原生样式可以在 frame.css **末尾追加**）。
- 不要 git commit / push，不要打开浏览器。
- 写完跑 `python3 docs/guide/roles/build.py <角色>`，再用下面的命令检查脚本语法（没有 node）：
  `osascript -l JavaScript -e 'ObjC.import("Foundation"); var s=$.NSString.stringWithContentsOfFileEncodingError("<文件绝对路径>",4,null).js; try{new Function(s); "ok"}catch(e){"BAD "+e}'`
- 拿不准、和真实界面可能有出入的地方，写进 `<角色>/NOTES.md`（哪一段、哪个画面、哪里没把握），不要瞎编。
