# COVID-19 联动散点图

在同一页面查看国家或地区的累计病例与死亡、新增病例与死亡。两个 D3 散点图使用 symlog 坐标，按名称联动高亮。完全重合的二维坐标显示为带数量的标记，点击可固定选择并展开完整名单。

## 个人贡献

负责从数据获取、清洗与快照生成，到 D3 页面实现和交互验证的全流程。实现累计与新增散点图的跨图高亮、重合坐标分组及点击固定详情，并核对原点组 124 个国家或地区的联动高亮与完整名单展示。

## 交互预览

![历史截图：悬停单个国家时双图联动](media/linked-hover.png)

![历史截图：悬停原点组时的跨图高亮](media/coincident-group-hover.png)

![历史截图：点击原点组后的详情面板](media/pinned-selection.png)

## 数据与历史验证

Node.js 脚本审计 OWID/JHU 的历史数据，用地区白名单剔除全球、收入组等汇总实体，保留缺失状态。冻结输入的最大日期为 2023-03-09，筛得 219 个国家或地区，累计图绘制 215 个，新图绘制 183 个。历史浏览器记录中，新图的 183 条记录落在 53 个唯一坐标；原点一组有 124 条，悬停时左图高亮 124 个点，点击后显示去重的 A–Z 名单，关闭按钮和 Esc 可清除选择。

界面显示累计死亡除以累计病例的计算值。部分源记录会给出超过 100% 的结果，按原始统计异常解读，避免用于公共卫生推断。日期与计数均指归档快照。

## 本地查看

使用 Node.js 18+。包内附 D3 7.9.0 与[ISC 许可](vendor/D3-LICENSE.txt)。原始 CSV 和生成的 JSON 由本机准备，冻结输入地址和哈希见[来源清单](data/source.json)。

```bash
node scripts/download-data.mjs
node scripts/audit-data.mjs
node scripts/prepare-data.mjs
node scripts/serve.mjs
```

启动后访问 `http://127.0.0.1:8000`。已有原始 CSV 可放入 `data/raw/`，从审计命令继续。生成数据后可运行 `node --test`。历史归档记载 16 项 Node 测试通过。入口为[页面](index.html)、[图表与交互](js/main.js)及[数据准备](scripts/prepare-data.mjs)。
