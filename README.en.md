# Tides · WebXR Fishing Sandbox

This fishing sandbox is part of the Miaoquxiang WebXR examples. It uses TypeScript, Three.js and Vite. The browser and XR experiences share game rules. Use Node.js 24.

[Play over HTTPS](https://miaoquxiang.github.io/webxr-fishing/)

```sh
npm ci
npm run dev
npm test
npm run build -- --base=/webxr-fishing/
```

Open `http://127.0.0.1:5173/` for development. To make a remix, change the first one-star target in `CHALLENGES` from 15 to 16 in `src/game.ts`, then update its boundary assertion in `src/progression.test.ts`. To swap models, follow `src/art-assets.ts`. Run the tests, then serve `dist/` from your own HTTPS site at the same path used in `--base`. Submit the playable page as `entryUrl` and your repository as `sourceUrl`.

Progress is stored locally in the browser. Validate XR support on the browsers and devices you intend to list. To host a copy on GitHub Pages, select GitHub Actions as the publishing source. The workflow on `main` builds and deploys the game under your repository's site path.

Project code uses the [MIT License](LICENSE). Original assets use [CC BY 4.0](public/ASSET_LICENSES.md). See the separate [asset credits](public/THIRD_PARTY_ASSETS.md) and [dependency notices](public/THIRD_PARTY_LICENSES.txt) for third-party material.

[中文](README.md)
