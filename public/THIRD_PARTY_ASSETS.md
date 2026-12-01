# 潮汐 · 素材署名

## 明确选择的候选与精修样板

`?art=next` 使用项目原创的八种鱼与六类收藏道具，当前精修鱼的文件与哈希见 `models/art-v3/manifest.json`、`models/art-v3/refined-fish.json`，候选目录见 `art-candidates/manifest.json`。小丑鱼源为 `scripts/build-clownfish-refined.mjs`，其余精修鱼源为 `scripts/build-fish-refined.mjs`；左岸精修源为 `src/refined-shore.ts`。这些原创资源未使用外部模型或贴图。以下第三方署名保留给包内原始资源及默认对照配置。

第四轮候选材质与光照源为 `src/art-materials.ts` 和 `src/art-lighting.ts`；矿物颗粒为代码生成的共享 64×64 数据纹理，水色和焦散由 `src/scenery.ts` 生成，没有新增外部贴图或模型。

第五轮候选鲨鱼与鳐鱼由 `scripts/build-fish-refined.mjs` 原创制作，文件、哈希和骨骼通道见 `models/art-v3/refined-fish.json`。身体曲面、蒙皮、鳍面、金色纹样和动画均为项目代码生成，没有新增第三方资源；默认对照继续保留旧资产组合。

第六轮候选河豚、蓝吊、黄吊和天竺鲷由同一 `scripts/build-fish-refined.mjs` 原创生成，文件与哈希收录在 `models/art-v3/refined-fish.json`，包含连续鱼体、短刺、薄曲面鳍、贴合面部与五通道动画，无新增第三方几何或贴图。

剑鱼精修由 `scripts/build-fish-refined.mjs` 生成连续长吻／头身、弯曲背帆、金色帆缘及月牙尾鳍；命中水花和捕获聚拢效果由 `src/catch-feedback.ts` 生成。均为项目原创几何和动画，无外部资源。

## 鱼类

当前运行的小丑鱼、河豚和鳐鱼采用项目原创美术样板，源文件为 `scripts/build-art-sample.mjs`，输出及哈希见 `models/art-v2/manifest.json`。池体、固定岸线、炮台由项目代码制作；这些资源没有使用第三方模型或贴图，不沿用 Quaternius 的署名。

原有 8 种鱼类动画模型：Quaternius，CC0 1.0。原文件仍保留，其中其余 5 种仍在当前运行版本中使用。
来源：https://poly.pizza/bundle/Animated-Fish-Bundle-44zhHN1UbT
鳐鱼来源：https://poly.pizza/bundle/Animated-Fish-Bundle-ZkGbjS8m8g
授权：https://creativecommons.org/publicdomain/zero/1.0/

## 场景装饰

- Coral Reef Set：MiniPoly，CC0 1.0。
- Coral Reef Set2：MiniPoly，Creative Commons Attribution 3.0。
  来源：https://poly.pizza/bundle/Coral-Reef-Kit-ghN8EmbYa6
  授权：https://creativecommons.org/licenses/by/3.0/
- Mussel Open：Kenney，CC0 1.0。
  来源：https://poly.pizza/m/eWHAc3Pq8z
- Rock、Chest Gold、Barrel：Quaternius，CC0 1.0。
  来源：https://poly.pizza/bundle/Pirate-kit-0q5ulmIYqQ

以上第三方模型在游戏中进行了比例归一化、摆放和朝向调整；Coral Reef Set 和 Set2 分别选取其中 A_CoralReef、B_CoralReef 单个色彩变体，未显示源文件内并排排列的其他变体；鱼类按游戏规则播放游泳动画。第三方原始 GLB 保留，未宣称由本项目原创。各文件 SHA-256、下载地址及作者记录在 models/manifest.json 和 decorations/manifest.json。
# Precomputed environment lighting

`environment/room.pmrem` contains gzip-compressed, unquantized RGBA16F PMREM output of Three.js 0.184.0 `RoomEnvironment`, generated with sigma 0.04 and size 256. Three.js is MIT licensed; its license is included in `THIRD_PARTY_LICENSES.txt`. Generation source hashes and exact reconstruction checks are in `environment/manifest.json`; regenerate with `node scripts/bake-environment.mjs`. The custom suffix avoids static servers treating asset bytes as HTTP Content-Encoding.
