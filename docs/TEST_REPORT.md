# Phase 0 测试报告

日期：2026-11-17。执行环境：Linux、Node v24.22.1、pnpm11.25.0、QuickJS0.32.0 Release Sync；真实浏览器为当前远程 Chrome。未在实际 Cloudflare Workers执行生产测试。

## 自动测试与构建

| 检查 | 实际结果 |
| --- | --- |
| pnpm typecheck | 通过 |
| pnpm test | 最新本地结果：6个文件，70项全部通过（含新增4项生产限流路由测试） |
| pnpm build | Vite与Worker构建通过；一个Release WASM资源 |
| Wrangler deploy --dry-run | 通过本地打包检查；不是部署成功 |
| Playwright test --list | 6 条测试可发现，包含桌面和移动配置 |
| Playwright实际 suite | GitHub CI：桌面 3/3、移动 Chromium 3/3，全部通过（8.1 秒） |
| GitHub Actions CI | 修正后全部通过：安装、类型检查、66项测试、构建、6项端到端测试 |

原始结果：[Vitest JSON](evidence/vitest.json)。

66项覆盖：QuickJS真实WASM异步回调、Promise任务调度、定时器、取消请求、无限循环、无初始化、无响应、内存上限、重复调用guest分配、隔离、致命异常后的Worker回收；Access签名及错误issuer/audience/exp/伪造邮箱；敏感请求头、保留IP、路径/端口/协议、逐跳重定向及响应大小；凭证篡改/用户绑定；Range/HEAD/取消/非音频上游；歌单原始ID、版本保留、部分失败；播放器快速切换、autoplay与生命周期。

## 实际浏览器交互

通过页面真实按钮执行，并读取可见结果。该轮五项结果为：

| 检查 | 结果 | 本轮墙钟时间 |
| --- | --- | --- |
| QuickJS初始化及同源HTTP Bridge | 通过 | 231 ms |
| window/document/fetch/IndexedDB隔离 | 通过 | 145 ms |
| 无限循环中断 | 通过 | 3122 ms |
| 超时后的新实例恢复 | 通过 | 115 ms |
| Range206、Content-Range、64字节 | 通过 | 11 ms |

最终复测仍为5/5，通过耗时依次为227、139、3134、144、12ms；Direct播放进度推进到5.5秒，Redirect完整播放到18秒。

另实际操作：Proxy试听出现“暂停”状态，跨页面后进度推进到6.6秒；将进度拖到12秒后暂停，页面显示12.4秒；JSON示例读取1首、无重复/失败，并显示`tx:owned-example-id`。这是自有生成的测试PCM，不是第三方音乐平台的播放成功证明。

## 1000 次WASM调用 smoke benchmark

原始数据：[poc-benchmark.json](evidence/poc-benchmark.json)。

| 指标 | 实测值 |
| --- | --- |
| 本地模块初始化墙钟 | 54.33 ms |
| 调用次数 | 1000 |
| 单次请求墙钟P50 | 4.40 ms |
| 单次请求墙钟P95 | 4.73 ms |
| QuickJS guest live bytes，调用前/后 | 100050 / 100050 |
| QuickJS guest live bytes差值 | 0 |
| Cloudflare Workers CPU P95 | 未测，null |

HTTP传输是受控fixture函数；WASM及Promise调度是真实执行。统计包括2ms轮询的墙钟等待，不能用于推算WorkersCPU，也不能证明外部网络时延。guest memory_used_size不是WASM线性内存或浏览器RSS；仅说明该1000次简单用例没有累积活跃guest分配。

## 仍存在的限制

- 已观察到特定大量字符串分配+中断组合导致QuickJS清理GC断言。测试通过的是整个Worker强制销毁与新实例恢复，不是该路径优雅释放。错误实例不得复用。
- 线上真实音源、LX加密/压缩兼容、真实歌单分页仍未完成。外部源注册表为空。
- Cloudflare API权限检查：Access、Workers、Zone读取均403；没有部署或CPU指标。没有运行真实Access登录或伪造真实服务会话。
- 未验证PWA、iOS后台播放、真实移动设备与长期内存；未接入D1，不能声称跨用户持久化同步完成。
- 未启用任何具有部署秘密或可写GitHub权限的社区脚本检测任务。

结论：本地架构核心链路有实测支持，Phase0的外部验收仍被阻塞。没有足够证据宣称完整项目可用或CPU目标已达标。

## GitHub首轮CI与修正

[首轮运行](https://github.com/MillioApaski/serverless-music/actions/runs/44048098727)中，66项测试、类型检查和构建通过；Playwright首次执行2/6通过。trace确认：首次加载Worker依赖后Vite刷新页面，清空验证状态；移动端还存在装饰区域水平溢出，导致导航点击目标与实际可视区域错位。

修正：端到端测试改为读取构建产物的Vite preview，复用仅本地的API适配器；开发模式提前优化Worker依赖；限制水平溢出、均分移动导航命中区域；切换页面回到顶部。测试增加视口宽度断言并等待音源注册表加载。未使用force点击或跳过失败检查。[修正后运行](https://github.com/MillioApaski/serverless-music/actions/runs/44049106360)全部通过：66项单元/集成测试、构建、桌面与移动 Chromium 的6项Playwright测试；浏览器用例耗时8.1秒。受测代码commit为`5b6369cff4c125425e6dbfe2068c95a5d4b04ee6`。后续仅补充此文档和证据，不改变受测代码。

原始CI状态及测试摘要见 [github-ci.json](evidence/github-ci.json)。Cloudflare权限在本次恢复工作后再次验证仍返回403；没有发生生产部署或DNS修改。

## 2026-11-18 生产限流配置回归

用户线上截图显示4/5：宿主隔离、无限循环中断、恢复、Range通过；QuickJS初始化和HTTP Bridge失败，错误为“请求限流尚未配置”。这说明实际网关已允许已登录访问，但生产Worker缺HTTP_LIMITER绑定。未将此截图记录成5/5。

新增绑定：HTTP_LIMITER，namespace_id=1461127045，120次/60秒；使用现有已验证用户ID作为key。Cloudflare按接入点近似限流。新增4项生产路由测试明确stub认证边界，检查缺绑定返回503、允许时Bridge成功、拒绝时429，以及Bridge/播放会话共享同一用户key；实际Access验签仍由既有安全用例覆盖。

本地验证：70/70测试、类型检查、构建及Wrangler生产dry-run全部通过。Wrangler明确输出 env.HTTP_LIMITER (120 requests/60s) / Rate Limit。CI增加相同生产打包检查。随后用户部署修复并完成线上复测，结果见下方。

### 修复后线上复测

用户在 `music.convert-alpha.cc` 登录后复测，浏览器检查 **5/5 通过**。用户确认自有测试音频可听，截图显示 Direct 播放进度达到 0:18 / 0:18。

| 浏览器检查 | 结果 | 墙钟耗时 |
| --- | --- | ---: |
| QuickJS 初始化与 HTTP Bridge | 通过 | 2489 ms |
| 宿主对象隔离 | 通过 | 365 ms |
| 无限循环中断 | 通过 | 3370 ms |
| 超时后的新实例恢复 | 通过 | 366 ms |
| 自有音频 Range 字节读取 | 通过，206 / Content-Range / 64 字节 | 84 ms |

证据来自用户截图和试听反馈。

## 2026-11-20 云端测试及 Phase 0 收尾

独立测试 Worker 提供自有 WAV。线上 Redirect 返回 302，Proxy 的 `Range: bytes=0-63` 返回 206、`Content-Range: bytes 0-63/576044` 和 64 字节正文。

| Cloudflare Workers 请求 | 样本 | CPU P95 | CPU 最大值 | 成功响应 |
| --- | ---: | ---: | ---: | ---: |
| 创建播放会话 | 60 | 4 ms | 14 ms | 60 × 200 |
| Redirect | 30 | 2 ms | 3 ms | 30 × 302 |
| Proxy 64 字节 Range | 30 | 4 ms | 7 ms | 30 × 206 |
| Proxy 完整 WAV，串行 | 30 | 2 ms | 2 ms | 30 × 200 |
| Proxy 完整 WAV，五路并发 | 30 | 2 ms | 5 ms | 30 × 200 |

统计使用 Cloudflare 调用日志的 CPU 毫秒值。完整下载每次读取 576044 字节。各组 P95 均低于 6 ms。

Phase 0 按用户确认的范围收尾。真实音源接入、Access 专项验收与长期内存测试延期。

## 2026-11-20 Phase 2 元数据与公开歌单

使用本地 Worker 路由向真实平台请求数据。以「晴天」搜索时，两平台的前两页分别返回 20 首曲目。公开歌单完整分页实测如下。

| 平台 | 公开歌单 ID | 分页 | 唯一曲目 | 缺失 |
| --- | --- | ---: | ---: | ---: |
| 网易云音乐 | 2756674066 | 7 | 613 | 0 |
| QQ 音乐 | 9044196528 | 7 | 637 | 0 |

80 项单元和集成测试通过。浏览器测试使用受控接口响应复现导入中断与跨平台人工确认。


## Phase 2 收尾实测

使用本地 Workers 运行时和真实公开上游，检查公开主页、短链及平台分页。

| 场景 | 实际结果 |
| --- | --- |
| 网易云公开主页短链 | 两页、47 个公开歌单 |
| QQ 音乐公开主页 | 6 个公开歌单 |
| QQ 音乐歌单短链 | 两页、165 首，零失败 |
| 酷我音乐 | 四页、355 首，零失败 |
| 咪咕音乐 | 五页、248 首，零失败 |
| 汽水音乐短链 | 服务端游标读取前 605 首，修正末页省略 has_more 后，单独重试末页返回剩余 22 首 |

首次实际探测的汽水抖音收藏同步歌单仅返回部分曲目，系统拒绝将其作为完整导入。浏览器回归用例还覆盖公开主页多选导入、失败后单独重试，以及先成功的歌单仍可查看。

## 2026-12-16 · 产品构建验证（本地 Linux / Node 24.24.0 / Chromium 158）

所有功能和初版用例写完后才开始验证。修正了元数据标识冲突、混合歌单类型、Node JSON 加载和失败队列同步递归；系统 Chromium 启动器无对应二进制，使用独立 Chromium 158.0.8127.0。原站播放验证单独放宽网络等待，并从音轨末尾前 850 ms 播到自然结束，而不是跳到文件外。

- pnpm typecheck、pnpm build、pnpm exec wrangler deploy --dry-run --env="" --outdir artifacts/wrangler 通过。
- pnpm test：9 个文件，98 项通过。含隔离脚本、字节工具、媒体错误/临时 URL 过期、身份隔离、SQLite 实际执行迁移与并发修改、错误发布回退。Wrangler 本地 D1 迁移 0001_library.sql 和查表成功，非生产数据库。
- pnpm exec playwright test --workers=2：28 项通过（桌面和 Pixel 7 视口各 14）。常规流程替换上游 MP3，实测导入、签名、跳过、队列终止、异常、搜索、播放、备份与切换主体时锁屏。Pixel 7 视口不是手机实机。
- node --import tsx scripts/check-sources.ts：9 个抽样均读取到真实音频签名，覆盖两条 Incompetech 路径各三首、SoundHelix 两首和自有测试音频。不是对 1449 条目录逐首在线验证。隔离运行发布脚本验证四份按哈希版本化的文件，部分样本失败保留旧指针，错误哈希拒绝发布。
- pnpm poc：QuickJS 1,000 次调用，沙箱活跃堆 109638 → 109638 字节，墙钟 P95 约 5.36 ms（模拟网络，不是生产 CPU）。
- E2E_LIVE_PILOT=1 E2E_LIVE_MIXED=1 pnpm exec playwright test '--grep=mixed list skips|imports the recording'：4/4，通过本地应用访问真实 Incompetech MP3。桌面和移动视口均能导入、开始解码、单曲精确读取 206 / 64 B、混合歌单逐首跳到 60 秒并恢复，跳到尾声后触发自然换曲，最后一首停止，未匹配行未请求凭证。此项加速验证不是从头到尾完整时长播放。
- 生产 Access 下 2026-12-08 的单曲 v16 试点已实测导入、跳到 2:03、恢复和暂停；不是本版的生产验收。线上实际权限策略、生产 D1 同步、定时工作流执行和本版 Workers CPU P95、长时间内存与 iOS 实机须另行测量。

## 生产验收（2026-12-16）

- 实现提交 `a3f7fe3` 的 [GitHub CI](https://github.com/MillioApaski/serverless-music/actions/runs/49771795194) 通过；Cloudflare Worker v17 承接全部流量，未登录首页和身份接口跳转到 Access。
- 登录后导入四首的混合歌单，三首有授权的录音依次真实解码并播放，未匹配录音跳过，末曲结束后停止。已验证 Carefree 拖到约一分钟后继续播放，以及 SoundHelix 第二来源直连播放。
- 生产 D1 已迁移。在页面创建临时空歌单，等同步完成后刷新并查到该歌单，再删除并等同步完成；数据库复核无该测试歌单残留。
- 定时音源巡检工作流已启用；本次验收时尚未看到第一轮定时运行。未测出足够的生产样本来评估 v17 CPU P95，亦未逐首验证目录、真实 iOS 安装或商业曲库播放。
