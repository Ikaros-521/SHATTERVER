# 碎界 · 小红书小工具

在项目根目录运行 `pnpm build:xhs`。命令会做类型检查、离线构建、包扫描和解压比对。上传文件为根目录的 `SHATTERVERSE-<版本>-xhs.zip`。可直接用静态服务器预览 `dist-xhs/`，例如 `python -m http.server 4173 --bind 127.0.0.1 --directory dist-xhs`。

## 平台适配

- 复用原有 WebGL2 游戏、角色 Boss、图鉴、伙伴、主题、训练场和四语界面。立绘按需解码。设备需支持 WebGL2。
- `vite.xhs.config.ts` 与 `scripts/build-xhs.mjs` 生成根目录单入口、经典脚本、样式表和相对路径图片。构建检查 ES2017 语法、资源引用、禁用接口和包体上限。见[离线 H5 改写规范](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-rewrite)和[资源加载规则](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/capability-resource-loading)。
- 保留本机战绩，线上排名只使用小红书平台接口。关闭手工昵称设置和跨设备存档同步。诊断信息可在页面内查看、选择。
- 从客户端 9.46 起使用[小工具 Storage](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-storage)保存进度与关卡检查点。没有 SDK、版本未知、读取失败或写入未确认时会提示仅保留本次会话，不读写浏览器存储。重新打开可从上次成功保存的关卡边界续局。
- 小红书版关闭结算截图导出。构建检查最终 HTML 和 JS，防止相册写入和截图保存入口重新进入包内（JS-MEDIA-001）。
- 从 9.49 起读取[窗口信息](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-window-info)，9.55 起优先避让胶囊。页面隐藏或玩家暂停时停止游戏绘制，恢复后重置帧时钟。

## 小红书排行榜与权限

**上传时在创服平台勾选「用户头像昵称授权」**。客户端须为 9.51 或更高版本，并提供 `submitScore`、`getRankList` 和 `getMyRank`。缺少能力或版本未知时只显示本机战绩。遇到 1005 或 10003 会隐藏菜单与结算页的排行榜入口。详见[权限校验升级](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/notice-permission-check)和[排行榜文档](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/platform-api-leaderboard)。

平台提供前 100 名的昵称、名次和分数。昵称只在榜单内显示，读取结果在内存中缓存 30 秒，不写入存档。头像没有公开返回字段，列表使用游戏内球体图标。本人名次由平台单独提供，用同一榜位、同一周期的名次和分数匹配列表，重名不影响高亮。超出前 500 名时显示 500+。

| 榜位 | 内容 | 提交时机 |
| --- | --- | --- |
| 1 | 总榜、本周、今日、赛季榜 | 每局符合条件的成绩提交一次，由平台分周期 |
| 2 | 无尽榜 | 无尽模式 |
| 3 | 战役榜 | 闯关模式 |
| 4 | 深渊榜 | 深渊难度 |
| 5 | 连波榜 | 连波模式 |

训练、固定种子和零分对局不上传。各榜位的月排名沿用游戏赛季结算规则。平台分数上限为 100 万，游戏分数在 90 亿以内按万分为单位提交，更高分段使用对数换算，榜单显示时还原为游戏分数。已上线的榜位与换算规则需保持一致，见 `src/xhs/channel.ts`。

## 发布前验证

1. 执行 `pnpm test`。若已安装平台 CLI，对生成的 ZIP 执行 `redapp upload --file <ZIP路径> --type pkg --agent --dry-run`。
2. 按[ZIP 打包与验收](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/h5-zip)，使用同一 ZIP 在创服模拟器和 Android、iOS 真机检查首屏、按钮避让、拖动、选卡、暂停、回前台、重新打开续局和结算页。
3. 在 Android 真机按[图形稳定性自检](https://miniapp-sandbox.xiaohongshu.com/minitool/guide/docs/webgl-boundaries)检查角色首次出现、切换主题、反复进出和退出后的宿主画面。记录机型、系统、客户端版本与画质。桌面模拟的结果不能代替真机结论。
4. 在已授权的客户端完成一局正常计分对局，确认结算提示、总榜、对应模式榜与个人名次。再验证未授权时本机战绩仍可访问。
