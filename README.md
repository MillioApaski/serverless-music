# Serverless Music

部署在 Cloudflare Workers 上的多音源音乐播放器。

开放曲库、跨平台歌单、收藏和历史、同步歌词、自动换线路、云端备份及 PWA。部署前请先配置 [D1 和 Access](docs/DEPLOYMENT.md)。

工程包含真正的 QuickJS Release WASM 沙箱、Web Worker 宿主、LX 事件及 HTTP 回调桥接、Access JWT 验证、受限网络请求、短期用户绑定播放凭证、Range 流式代理、独立音频实例，以及基于 PlaylistOut 的元数据适配。测试页面使用本项目生成的两首 PCM 旋律《微光》和《暮色》，时长分别为 18 秒和 12 秒。

## 运行

需要 Node.js 24 和 pnpm 11.25.0。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 显示的本地地址。开发适配器只存在于 Vite 配置中，不进入生产 Worker；页面显示“本地验证身份”。本地测试用的播放凭证密钥不是生产密钥。

```sh
pnpm typecheck
pnpm test
pnpm poc
pnpm build
pnpm exec wrangler deploy --dry-run --env="" --outdir artifacts/wrangler
```

安装 Chromium（`pnpm exec playwright install chromium`）后，运行 `pnpm test:e2e` 验证桌面与移动端。用例使用本地 API 适配器，生产部署记录见测试报告。

## 开始播放

从「开放曲库」检索原始录音，或在「歌单导入」选择「导入授权试听歌单」→「播放全部」。混合歌单会保留未匹配项并自动略过，不会给其他版本套用相似歌曲。点播放器麦克风查看或录入歌词，设置里可以备份和恢复资料库。

Kevin MacLeod / [Incompetech](https://incompetech.com/) 原始录音按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用；SoundHelix Song 1–7：T. Schürger / [SoundHelix](https://www.soundhelix.com/audio-examples)。详见[来源和许可](docs/UPSTREAMS.md)。

常规浏览器 CI 以自有 PCM 替代音频网络响应，其余导入、QuickJS、签名和浏览器播放均走应用路径。原站实测可用 E2E_LIVE_PILOT=1 pnpm test:e2e pilot.spec.ts。

[进度与限制](docs/PROGRESS.md) · [测试证据](docs/TEST_REPORT.md) · [原始任务书](docs/REQUIREMENTS.md)
