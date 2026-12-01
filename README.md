# 潮汐 · 立体捕鱼沙盘

这是妙趣象 WebXR 开源计划中的捕鱼沙盘。作品使用 TypeScript、Three.js 和 Vite，网页与 XR 共用玩法。需要 Node.js 24。

[HTTPS 网页试玩](https://miaoquxiang.github.io/webxr-fishing/)

```sh
npm ci
npm run dev
npm test
npm run build -- --base=/webxr-fishing/
```

本地开发入口为 `http://127.0.0.1:5173/`。在 `src/game.ts` 中把 `CHALLENGES` 的第一个一星目标从 15 改为 16，再更新 `src/progression.test.ts` 中对应的边界用例。修改 `src/art-assets.ts` 对应的模型入口，可以替换鱼或装饰。改完运行测试，再把 `dist/` 部署到你自己的 HTTPS 站点。路径与 `--base` 一致。目录投稿的 `entryUrl` 填试玩页，`sourceUrl` 填你的源码仓库。

站点在浏览器本地保存进度。实际 XR 支持范围以浏览器与设备测试记录为准。使用 GitHub Pages 托管自己的副本时，将发布源设为 GitHub Actions，`main` 的发布工作流会按仓库子路径构建和部署试玩页。

项目源码采用 [MIT](LICENSE)，原创素材采用 [CC BY 4.0](public/ASSET_LICENSES.md)。第三方内容见 [素材署名](public/THIRD_PARTY_ASSETS.md) 和 [依赖许可证](public/THIRD_PARTY_LICENSES.txt)。

[English](README.en.md)
