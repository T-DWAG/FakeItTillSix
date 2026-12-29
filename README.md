# Fake It Till Six（《演到六点！》）

2.5D 俯视角多人轻喜剧生存派对（Vite + TypeScript + Three.js + Code-to-UI + Blender Low-Poly 管线）。

## 目录与分层
- `public/assets/palette.png`：全游戏共享 `256x256` 扁平色板贴图（8×8 色块）
- `public/assets/models/<id>.glb` & `icons/<id>.png`：由 `tools/blender_export.py` 审计并批导出
- `src/data/`：24 道具、4 职业、5 每日词条与 3 AI 幻觉单一数据源 + 结构校验器
- `src/core/`：零引擎依赖纯 TypeScript 规则层（未来可直迁 Cocos Creator 3.8 或联机同步）
- `src/scene/`：Three.js 2.5D 俯视角场景 + 灰盒自动兜底 + 4 挂点挂载
- `src/ui/`：Code-to-UI（`Gauge` / `ItemSlot` / `WorldToast` / `ModalCard`）

## 常用命令
```bash
pnpm install
pnpm test        # 校验数据契约与纯规则层单测
pnpm typecheck   # 严格 TypeScript 类型检查
pnpm dev         # 启动本地预览
pnpm build       # 生产构建

# Blender 批审计 + 导出 .glb 与 256x256 透明图标
blender -b assets_source.blend --python tools/blender_export.py -- --out-root public/assets --render-icons --strict
```
