# 游戏分类视觉规范

六个分类共用 [GameCategoryCard.vue](../../../components/GameCategoryCard.vue)，按 [gameCategories.ts](../../../gameCategories.ts) 中的顺序排列，社区游戏排在末尾。

- 每项显示单色 Lucide 线条图标、分类名和游戏数量。月蚀牌局采用藏蓝底、金色图标与细边框，像素掌机采用浅色按键和靛蓝图标。
- 房间数通过无障碍描述和分类详情提供。分类入口保持静态，动效由大厅推荐位独立控制。
- 大屏一行六列，宽度不超过 1040px 时三列，不超过 679px 时两列。最小高度分别为 82px、82px 和 73px。
- 在 [GameCategoryBrowser.vue](../../../components/GameCategoryBrowser.vue) 检查键盘与触控操作。新增分类时补充图标映射，并检查 320px 手机和横屏布局。
- 具体游戏使用独立的[游戏图标](../icons/README.md)，缩略图不用于分类入口。
