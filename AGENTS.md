# AGENTS.md — 开发要求

本项目《碎界 SHATTERVERSE》发布在 B 站 Toy（哔哩哔哩）平台。**已经因文案与图片内容被驳回四次**，
每次都要求整改后重新提审。下面是沉淀下来的硬性要求，请在任何改动前后都遵守。

## 一、提审包 = `pnpm build:toy` 的产物，不只是游戏画面

提交的必须是 **Toy 合规构建**：

```sh
pnpm build:toy     # tsc + vite（vite.toy.config.ts）+ 剥离站外产物
```

它和普通 `pnpm build` 的区别：

- `__TOY__ = true`：只走平台排行榜通道，**Chedda 客户端被 tree-shake 掉**（包里没有第三方服务与品牌）
- **角色类 Boss（绯樱/薇斯珀）在平台包内，台词为合规改写版**（2026-11-28 过审确认）：
  原版暗示句已全局替换（见 §2.7 与 git 历史），**不要改回原句**；新增/修改台词先过 §2.7 自查
- **无 sourcemap**（`.map` 会嵌入全量源码，是巨大的扫描面）
- 删除 `llms.txt` / `robots.txt` / `sitemap.xml` / `og-cover.png`（它们只为站外网页版存在）
- 清除 `index.html` 里**整套网页版机器**（第十次驳回教训）：canonical、**全部 og:\*、全部
  twitter:\***、robots、keywords、author、llms.txt 的 alternate 链接（指向被删文件的死链）、
  **整个 JSON-LD 结构化数据块**——这些在平台包里只传达一件事：这是外部个人网页的打包壳

普通 `pnpm build` 仍用于网页版（GitHub Pages），**不要拿它的 dist 提审**。

提审包里仍会被扫描的内容：

| 载体                             | 来源                | 说明                                     |
| -------------------------------- | ------------------- | ---------------------------------------- |
| `dist/assets/index-*.js`         | `src/` 构建产物     | 自动扫描，最常被点名                     |
| `dist/index.html`                | 根 `index.html`     | title/description/关键词都算文案         |
| `dist/*.png` / `*.svg` / `*.ico` | `public/`           | favicon、图标；**图内文字会被 OCR 识别** |
| `dist/assets/*.css`              | `src/ui/styles.css` | 同上，纯文本                             |

因此：**只看游戏里显示了什么是不够的**。任何进入 bundle 的字符串、任何写进图片的像素文字，都要按
下面的红线检查。

## 二、文案红线

### 2.1 词汇：生命值是「护盾」，不是「血」

- 用：护盾 / 护盾受损 / 护盾击穿 / 挡板 / 砖块 / 球体 / 强化 / 增益。
- 不用：死、杀、血、尸体、武器、弹药、军事、爆头、击杀。
- **疾病、毒、血类也要避开**（第五次驳回就是「瘟疫/疫病」）：疾病词改为腐蚀意象（瘟疫传播→腐蚀蔓延、
  疫病→腐蚀扩散），毒改为腐蚀（腐蚀之毒→深度腐蚀、毒爆→腐爆/剧爆），免疫→不受影响/対象外，
  处决→终结（英 executed→cleared、韩 처형→정리），砖块血量→砖块耐久（Brick durability /
  ブロック耐久 / 블록 내구도）。注意「免**疫**」里的疫同样会命中扫描。
- 已经改过的名字不要改回去：爆裂核心（BLAST CORE）、终末宣告（DECREE）、轨道打击、
  高能球芯、巨型球体、日珥之球、腐蚀蔓延、深度腐蚀。
- **投射物只说光点 / 球，不说弹丸 / 回击弹 / 追尾弾 / 추격탄**（2026-11-30：弹反协议卡最初写成
  「把弹丸打回成回击弹」，是军械-弹药词族的回潮；现为「把飞来的光点弹回成回击球」/「打ち返し球」/
  「되받아친 공」/ return ball）。射击场的「标靶」改用「标记」（精准标靶→精准标记）。
- 机制通用词可以保留：爆炸、暴击、炮台、弹幕、噩梦、深渊、完美接球、击碎、击败、湮灭砖。

### 2.2 不写夸大 / 绝对化表达

- 禁止：`0MB`、免安装、极致、最强、第一（作为宣传语时）、唯一、绝对、顶级。
- **「0MB」已经踩过两次雷**（promo 封面 → og:description + og-cover 徽章），不要再出现。

### 2.3 商店/经济文案：兑换，不谈钱（第六次驳回）

星尘商店类文案用**游戏内语言**，避开金融与随机抽取词汇：

- 用：兑换 / 获得 / 发放 / 余额 / 扣除碎晶 / 里程碑自动发放 / 商店 / 补给。
- 不用：抽卡、计费、入账、钱包、充值、付费、收费、到账、提现、买（「买下后可随时切换」→
  「获得后可随时切换」）。日韩语同理（ガチャ/가챠/課金 一类也不出现）。
- `price` 作为商品**数据字段名**可以保留（不可见）；可见值层面一律「兑换」。
- 英文值避免 `pays / buy / wallet`：`earns / grants / Exchange / Stardust`（SHOP 页签名可保留）。
- `check:package` 词表已含 抽卡/计费/入账/钱包/充值/付费/收费/到账/提现。

### 2.4 主题/封禁类文案：自然意象，不谈奇幻实体与封禁（第七次驳回）

主题皮肤系统（樱花物语 / 深海秘境 / 翠影森林 / 锈色荒原）与选卡「封禁」功能的文案同样敏感：

- 不用：魔法、精灵、海神、神殿、封禁、封印（本周期这批新词触发驳回）。
- 用自然意象替代：樱花魔法扇→夜樱折扇、海神水流→潮汐水流、精灵树枝→翠叶枝条、
  魔法森林→幽绿森林、海底神殿→海底古城；日语 精霊→翠、魔法→天然/翠、封印→除外；
  韩语 해신→조수、마법→자연/푸른、정령→푸른 잎、봉인→제외；英文 Enchanted→Verdant、
  Elven→Verdant、Neptune→Tide、Temple→Ruins。
- 锈色荒原（废土风）走「荒凉但安静」的基调：可见文案只用 荒原 / 锈 / 台地 / 风车 / 齿轮 / 沙尘
  一类词，**不写「废土」二字**，也不出现武器 / 弹药 / 军事 / 骷髅 / 变异 / 核 一类末世惊悚词
  （「死寂」含死，写「沉寂」）。这是过审前的谨慎取舍，平台并未点名——想改叫「废土」只需动母本
  与四语字典（见第七节）。
- 主题母本 `src/render/themes/facts/<id>.ts` 与 `src/i18n/*.ts` 的 `shop.theme.*`/
  `shop.skin.*` 必须逐字一致（`tests/themes.test.ts` 会比对）——**改一处要同步改另一处**。
- 「封禁一张卡」的界面动作改用**禁用**（zh）/ 除外（ja）/ 제외（ko），英文 `ban` 值保留不变。
- `check:package` 词表已含 魔法/精灵/精霊/海神/神殿/封禁/封印 与 neptune/elven/enchanted。

### 2.5 不引导站外

- 文案里不写「网页版」「官网」「链接」「点此下载」之类指向站外的表述。
- **提审包里不得出现任何站外域名**：既包括项目自己的 GitHub Pages 地址（那是在宣传站外网页版），
  也包括第三方服务（CheddaBoards / `api.cheddaboards.com`）。`pnpm build:toy` 负责剥离前者，
  `__TOY__` 分支负责后者。
- 第三方品牌名（CheddaBoards）不得出现在平台包的任何位置，包括源码注释——sourcemap 已关闭，
  但 JS 与 HTML 里的字符串仍会被扫。
- `pnpm check:package` 会把 `ikaros-521.github.io`、`github.com`、`cheddaboards.com`、
  `cheddaboards` 以及 web-only 文件（`llms.txt`/`robots.txt`/`sitemap.xml`/`og-cover.png`）
  判为失败。

### 2.6 四语一起改

界面文案有 `zh / en / ja / ko` 四份（`src/i18n/`）。新增任何文案必须四份齐全，并同样遵守红线。
英文避免 `KILLER / WEAPON / DEATH / BOMB` 一类实词（`dead-center`、`deadeye` 这类构词无碍），
以及奇幻实体 `Enchanted / Elven / Neptune`（theme 场景用 `Verdant / Tide` 等自然词）。

### 2.7 角色台词红线（第十三轮探针 C 过审确认的最终触发点）

**Boss 台词随 i18n 字典进包**，而台词是文案审核最敏感的体裁——绯樱的
「有点意思。那就，再深一点。」「看清楚，这才是我的全貌。」被性暗示误判，
连累了第 8~12 轮的每一版提交。规则：

- **女性（或任何人形）角色的台词，逐句过"暗示"自查**：任何在别处可读出双关的句子
  （深/浅、全貌、上/下、今晚/独处……）一律换写。写完念一遍，想象脱离游戏语境出现在
  文案审核里会被怎么读。
- **当前台词 = 合规改写版**（2026-11-28 过审确认）：四语字典 `characterBoss` 段即改写后的
  文案，网页版与平台包共用这一套；暗示句原句只存在于 git 历史里，**不要改回去**。
- 修改/新增台词：逐句过上面的暗示自查，四语同步，然后走第五节全流程
  （`verify-dialogue.mjs` 会校验暗示句清零与合规台词在场）。

## 三、图片红线（第八、九次驳回：立绘血迹与受创意象）

- 图片里**不要出现文字**，除非确有必要；有必要时，文字同样遵守第二节全部规则（会被 OCR 扫描）。
- **图片内容同样审核。第八次驳回**：薇斯珀 stage-4/5 立绘血迹随包上线被点名。**第九次驳回**：
  用 deblood 只换色相还不够——脸上暗紫流淌痕仍读作"受伤的脸"，撕裂衣+痛苦表情+淤青痕的
  "受创少女"整体意象照卡。最终解法：stage-4/5 改用 stage-3 母本渐进压暗（表现"渐渐虚弱"，
  不表现"挨打受伤"）。
- **红线细则**：出场图片（webp/png）目检清单——血/流血痕、淤青、伤口、扭曲痛苦表情、撕裂裸露、
  断肢、恐怖意象，全都不行。"战损"用**磨损装备、压暗、去饱和**表达，不用**人体伤害**表达。
  面部任何形式的流痕（无论什么颜色）都不安全。
- `tools/boss-cut/deblood.py` 仍留在管线里（`stages.py` 出图自动调用）作为血迹兜底，但**它
  只能除血色，不能把受伤画面变成安全画面**——新图组的"受损态"要么让画师直接画装备破损版，
  要么用压暗/去饱和派生，别拿带伤原图洗色交差。
- `check:package` 扫不了图片内容——每轮提审前人工看一遍 `dist/assets/*.webp`（尤其新图），
  放大看脸部。
- `og-cover.png` 不进提审包（`build:toy` 会删）；网页版需要改它时用
  `promo/scripts/make_og_cover.mjs` 重生成，不要手改 PNG。
- 新增任何 `public/` 图片或 SVG：先自查是否有站外 logo、二维码、绝对化文案、军事/死亡意象。

## 四、数据表红线（最隐蔽的一类）

**任何"数据表"都会被 bundler 原样打进包**：黑名单、过滤词、测试夹具、字典、示例文本。
2026-11-26 的驳回就是因为昵称屏蔽词表 `src/net/blocklist.ts` 的明文（法轮功、六四、色情、
约炮、nigger、porn、casino……）被原样打进 JS，扫描器无法区分"屏蔽数据"与"展示文案"。

规则：

- 敏感词表**不得以明文出现在 `src/`**。当前做法：编码存储 + 运行时可解码，
  可读母本放在不进包的 `docs/nickname-blocklist.md`。
- 修改词表：编辑 `docs/nickname-blocklist.md` → 运行 `node scripts/encode-blocklist.mjs`
  → `tests/blocklist.test.ts` 会守住两边一致。
- 其它同类数据（成就名、过滤规则、邮件模板、示例姓名）同理：先问"它会不会进 bundle"。

## 五、提审前检查清单

```sh
pnpm build:toy     # tsc + Toy 合规构建，产出可直接打包的 dist/
pnpm check:package # 扫描 dist/：敏感词、夸大表达、站外域名、web-only 产物
pnpm test          # 全量测试，含文案词汇守门
```

三项全绿后，再人工过一遍本次改动涉及的图片（尤其新图），然后 **zip `dist/` 提交**。

`check:package` 覆盖：

- 政治敏感词（中文）
- 色情 / 毒品 / 赌博 / 极端主义词（中英文）
- 英文 slur
- 暴力 / 疾病 / 毒 / 血类词汇（中日韩）
- 商店 / 金融 / 抽卡类词汇（抽卡 / 计费 / 入账 / 钱包 / 充值 / 付费 / 收费 / 到账 / 提现）
- 奇幻实体与封禁词（魔法 / 精灵 / 精霊 / 海神 / 神殿 / 封禁 / 封印 + neptune / elven / enchanted）
- 夸大表达（0MB 等）
- 站外域名（`ikaros-521.github.io` / `github.com` / `cheddaboards.com`）与第三方品牌 `cheddaboards`
- web-only 文件（`llms.txt` / `robots.txt` / `sitemap.xml` / `og-cover.png`）

## 六、相关文件索引

| 文件                              | 作用                                                                                   |
| --------------------------------- | -------------------------------------------------------------------------------------- |
| `vite.toy.config.ts`              | Toy 构建（`__TOY__ = true`、无 sourcemap）                                             |
| `scripts/build-toy.mjs`           | Toy 包构建 + 剥离站外产物                                                              |
| `tests/tutorial.test.ts`          | 教程文案的「平台审核词汇」正则守门（禁 死/杀/血/武器/弹药/军事/尸体）                  |
| `tests/blocklist.test.ts`         | 词表编码与文档母本的一致性守门                                                         |
| `docs/nickname-blocklist.md`      | 屏蔽词表的可读母本（不进 dist）                                                        |
| `scripts/encode-blocklist.mjs`    | 重新生成编码词表                                                                       |
| `scripts/check-package.mjs`       | 发布包扫描（词表 + 站外 + 夸大表达）                                                   |
| `promo/scripts/make_og_cover.mjs` | 网页版 og 封面重生成（勿手改 PNG，不进提审包）                                         |
| `src/render/themes/`              | 主题皮肤系统（目录、美术、绘制器、运行时——见第八节）                                   |
| `src/render/shaders/sprites.ts`   | 主题精灵的独立着色器程序（按需编译，不进 `instances.ts`）                              |
| `tests/themes.test.ts`            | 主题目录、判定、存档、「不改物理」与文案的守门                                         |
| `docs/boss/stages.md`             | 图组 Boss（薇斯珀）：一个角色每个阶段换一张图，怎么加下一个；第七节是弹幕系统          |
| `tools/boss-cut/`                 | 立绘 → 对齐的 WebP 与打击区表（Python，不进包；原图在 `art-src/`，不进仓库）           |
| `src/game/character.ts`           | 角色类 Boss 的通用定义与圆盘；各角色在 `src/game/hiyou.ts`、`src/game/vesper.ts`       |
| `src/game/bossShots.ts`           | Boss 招式与弹丸：投放图案注册表 + 弹丸规格，加招式/弹丸看 `docs/boss/stages.md` 第七节 |
| `src/game/bulletFlight.ts`        | 弹丸飞行模块与机器人落点预判；**墙体反弹规则 `offWalls`**（三面墙各弹一次、第二次撞墙碎）——世界步进 / 机器人 / 落点标记共用，改规则只改这里 |
| `src/game/guidance.ts`            | 制导：按次锁定目标。角色类 Boss 的圆盘优先于砖（`World.guideAims`，护盾护着的核心不锁）；砖阵 Boss 的部件仍是普通砖目标 |
| `src/game/latticeBoss.ts`         | 砖块 Boss 的招式轮盘；图案按关卡解锁的阶梯在 `bossShots.ts` 的 `PATTERN_LEVELS`        |
| `tests/boss-patterns.test.ts`     | 弹幕守门：新图案逐发验「落点在挡板够得着的范围」——加图案必过；环射 / 螺旋验「一块挡板接得完」（`tests/landings.ts` 的 `coverable`），环射固定 8 发（`RING_SHOTS`）别加弹数 |
| `tests/boss-balance.test.ts`      | 机器人打整场：守住第 10、15 关 Boss 的时长与残血连发——改招式或耐打值必跑，别拍脑袋     |

## 七、改名的连锁点

强化改名时，别只改 `src/game/upgrades/defs.ts`：

- `src/game/starters.ts` 的初始协议 `desc` 会引用强化名
- `src/i18n/*.ts` 四语文案各有对应条目
- 更新日志 `src/i18n/zh.ts` 的 `changelog.versions`（若点名了该强化）

`rg '旧名' src tests` 确认无残留后再构建。

主题部件或套装改名时：中文母本在 `src/render/themes/facts/<id>.ts`，四语在 `src/i18n/*.ts` 的
`shop.theme.<id>` 与 `shop.skin.<id>_{paddle,ball,bg}`（中文须与母本逐字一致，测试会比对）。

## 八、主题皮肤系统（`src/render/themes/`）

四套主题（樱花物语 / 深海秘境 / 翠影森林 / 锈色荒原）各含弹板、球体、背景三个部件，可单件兑换与装备，
也可整套装一键装备。全部程序化绘制，没有图片资源。

- **目录与美术分离**：`ids.ts`（标识符）→ `facts/<id>.ts`（名称、价格、配色）→ `catalog.ts`
  （货架与兑换 / 装备判定）。商店、存档、钱包镜像**只**依赖这条链，不含任何着色器源码。
  `art/<id>.ts`（背景 GLSL + 粒子配方）、`paint/<id>.ts`（弹板 / 球体绘制器）、`index.ts`（注册表）
  只有 WebGL 渲染层才加载。微信小游戏包目前不带主题场景——别把 `art/` 接进 `catalog.ts` 或
  `render/skins.ts`。
- **不动原有渲染**：`shaders/instances.ts`（砖块、挡板、光晕）保持原样。主题精灵走独立程序
  `shaders/sprites.ts`，只在该帧确有精灵时才编译；编译失败只让主题退回原版弹板 / 球体，不影响
  游戏。物理、碰撞、输入一律不碰——`tests/themes.test.ts` 有「穿戴全套主题后模拟逐位一致」的守门。
- **新增一套主题**：`ids.ts` 的 `THEME_IDS` → `facts/<id>.ts` → `art/<id>.ts` → `paint/<id>.ts` →
  `catalog.ts` 的 `THEME_FACTS` 与 `index.ts` 的 `ART` / `PAINTERS` → 四语字典的 `shop.theme.<id>`
  与 `shop.skin.<id>_{paddle,ball,bg}` → `src/ui/themeArt.ts` 的缩略图（纯图形，不含文字）。
  游戏核心、商店逻辑、存档格式都不用改。
- 主题文案同样遵守第二节（含 2.3 的「兑换、不谈钱」）；`tests/themes.test.ts` 对主题文案单独守门。
- **场景着色器的字符串连同注释一起进包**：GLSL 注释也是被扫描的文案，守第二节，且不能带反引号
  （模板字符串里带反引号会让 TS 直接报错）。
- **画主题时实测出来的四条**（做锈色荒原时量的，下一套直接用）：
  - 帧画面经 ACES 色调映射再叠泛光，**没有 gamma 编码**：中灰 0.45 出来约 150/255，再吃泛光就近白。
    要「深色金属」得把底色压到 0.2 左右，加性点光只在反馈瞬间给。
  - 球体绘制器画在自带的**加性**热核光之前：1.5r 以内的精灵会被冲白，金属件放 1.6r~2r，
    并把母本的 `halo` 调低，否则齿环成了奶白光圈。
  - 地标可见性别乘 `wide`（随窗口宽度渐变）：4:3 与近方形窗口会落在 0~1 之间，地标成了半透明
    幽灵。按栏宽门控（`room`），并避开高度固定的 HUD 栏板（约 414px，矮窗口上会压到场地中线以下）。
  - 桌面 16:9 下 `ext.x` 恒在 1.87 左右（窗口宽 / 场地**高**），两栏各约 1.12 个单位；手机竖屏
    `ext.x`≈0.8，没有栏，靠场地下方那一条撑画面。
  - 距离场「包围盒外返回 `1e5`」的写法，`fill()` 会把盒缘读成形状（`fwidth` 撞上跳变，盒内最后一行
    /列整排上色，樱花树的黑线就是这么来的，且只在盒缘切开 2×2 像素块时出现）。这类**被裁剪的距离**
    一律走 preamble 的 `fillCulled()`（羽化宽度封顶 3 窗口像素）；**不要全局改 `fill()`**——
    封顶 ≤8px 会动到别的场景的陡坡羽化（锈色荒原台地）。扁椭圆的描边带别用 `sdEllipse` 廉价近似
    （等值线在扁平处漂移，带粗细不匀、水中央出假带）：像森林水池那样用参数化角找最近点的距离，
    配包围盒 + `fillCulled()`。
- 锈色荒原用到的共享件：`shaders/sprites.ts` 的齿轮 `SHAPE_GEAR`、风滚草 `SHAPE_TUMBLE`、钢板
  `SHAPE_GIRDER`、尘团 `SHAPE_PUFF`；环境层的 `tumbleweed`（贴着 `ThemeLayer.begin` 传下的地面线
  弹跳）；粒子 `PK_DUST`（`drawParticlePool` 里画成哑光尘团，放在场面之下）。
