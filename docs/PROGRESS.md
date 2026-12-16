# 开发进度

以下为截至 2026-12-08 的历史记录。Phase 0 按调整后的范围完成，Phase 1 和 2 已完成，Phase 3 实现了单曲播放试点。

## 仓库与云端连接

代码已上传到 https://github.com/MillioApaski/serverless-music 的 main 分支，初次上传已核对Git tree一致，随后修正预览环境刷新与移动端导航问题。GitHub CI已全部通过：依赖安装、类型检查、66项测试、构建以及桌面/移动端6项Playwright测试。结果见 TEST_REPORT.md。

线上站点为 https://music.convert-alpha.cc 。已部署测试源与播放链路，采集了 Cloudflare Workers CPU 指标。

## Phase 0 · 已完成

2026-11-20 按用户确认的验收范围收尾。真实音源推迟到正式接入时验证，Access 专项验收与长期内存测试推迟到生产完善阶段。

| 验收项 | 状态 | 证据或缺口 |
| --- | --- | --- |
| pnpm TypeScript workspace | 已实现/验证 | 9 个 workspace 项目；typecheck / build |
| 浏览器 QuickJS Release WASM | 已实现/验证 | 实际浏览器异步解析及隔离检查 |
| 模拟 LX 源与自有测试音频 | 已实现/验证 | 自行编写脚本与 18秒 PCM 旋律 |
| 获准真实第三方音乐源 | 延期 | 尚无已核实授权、代表真实兼容需求的源 |
| 异步 HTTP Bridge | 本地及线上测试链路已验证 | 补齐生产 HTTP_LIMITER 后，QuickJS 初始化与同源 Bridge 在用户复测中通过 |
| 资源限额及异常恢复 | 已实现/局部验证 | 超时、内存上限、请求/响应/计时器配额；致命清理异常通过终止 Worker 回收 |
| 长期浏览器 WASM/RSS 无增长 | 延期 | 仅 1000 次本地 guest live allocations smoke test |
| Direct / Redirect / Proxy | 测试源线上通过 | 自有音频有声并播完，独立测试 Worker 的 Redirect 与 Proxy Range 已验证 |
| 实际外部音频代理 | 独立测试源通过 | 线上短 Range、整首串行下载与五路并发下载均通过 |
| Access JWT | 代码/本地验签已验证 | 本地签名测试证书验证负向样本 |
| 真实 Access 全站策略 | 专项验收延期 | 未登录会转登录页；用户截图确认已登录身份已验证；完整Allow策略及拒绝身份仍待验证 |
| PlaylistOut 适配 | 本地可行性已验证 | normalize 模块与 ID 保留通过测试。正式抓取和分页在 Phase 2 实现 |
| Workers 资源消耗 | 本轮 CPU 达标 | 会话 4 ms、Redirect 2 ms、短 Range Proxy 4 ms、完整 Proxy 串行/五路并发均为 2 ms。长期内存延期 |
| 浏览器自动化 | 当前用例已验证 | CUA交互及GitHub CI桌面/移动Chromium共6项Playwright测试通过；未替代真实移动设备验收 |

## Phase 1 · 已完成

Monorepo、GitHub CI、Cloudflare Workers 部署、基础界面及播放器均已就绪。播放器支持队列、下一首播放、上一首和下一首、顺序与随机、列表与单曲循环，并保留本机音量和播放顺序设置。用户已在线验证两首测试曲的队列切换。

## Phase 2 · 已完成

音乐搜索覆盖网易云与 QQ 音乐，支持人工确认跨平台录音关联。公开歌单导入覆盖网易云、QQ 音乐、酷我、咪咕和汽水音乐；支持分批选歌单、分页续读、失败重试、手动同步及 JSON / CSV 导入导出。网易云与 QQ 音乐支持公开主页选择。当前适配范围按实际公开接口能力收尾，酷狗及概念版的完整歌单和汽水音乐中的抖音收藏同步歌单留待完整回源可验后扩展。

## Phase 3 · 单曲试点

开放授权录音 [Carefree](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400037)，Kevin MacLeod（CC BY 4.0；未修改）。录音按 ISRC 或同一受控本地 ID 匹配，播放通过签名凭证和同源 Range 代理。该音源只能解析清单中的单曲，不能通过播放或 Bridge 接口提交任意地址。未匹配条目仍可正常导出。

本地预览通过桌面与移动视口 Chromium 自动化：歌单导入、原站 MP3 回源、实际解码播放、拖动进度均通过；同源 Range 接口返回 206 和精确的 64 字节。2026-12-08 08:35 UTC 已通过 Access 在生产 Worker v16 实测导入、播放 Carefree、跳转至 2:03、继续播放和暂停。此阶段不包括多平台播放、自动换源、第三方脚本导入或完整 LX 兼容。

## 2026-12-16 产品增量

- Phase 3：LX 事件、Promise、Buffer/编码、MD5/SHA-256、AES、压缩、表单、哈希缓存。非任意脚本兼容承诺，不支持 RSA、二进制表单或自动扩大权限。
- Phase 4：授权录音目录、混合歌单、明确匹配、换线路与冷却。未获授权的平台曲目保留元数据和导出，不提供解锁或付费曲库替代。
- Phase 5：4 小时检测及手动触发、版本化独立发布和回退，生产运行依赖工作流和分支权限。
- Phase 6：歌单编辑、收藏、历史、歌词、主题、备份、D1 与 IndexedDB，云端按单账号快照同步。
- Phase 7：移动布局、PWA、维护及部署说明。实际结果见 TEST_REPORT.md；未在生产实测的项目不视作验收。酷狗及概念版完整解析和汽水中的抖音收藏同步仍受上游限制。
