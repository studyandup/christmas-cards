# 站内自托管字体

以下字体均为开源项目、SIL Open Font License 1.1，自托管于本站，**不走 Google Fonts**。
浏览器只在某段文字真正用了某个字体时才下载对应的 woff2 文件。

| 文件 | 字体 | 来源项目 | 版本 | 协议 |
| --- | --- | --- | --- | --- |
| lxgw-wenkai-lite.woff2（5.0 MB） | 霞鹜文楷 Lite | https://github.com/lxgw/LxgwWenKai-Lite | v1.530（LXGWWenKaiLite-Regular，转 woff2，未裁剪字符） | OFL 1.1 |
| chill-chunfeng.woff2（3.3 MB） | 寒蝉春风（行楷） | https://github.com/Warren2060/ChillCalligraphy（春秋 v1.650，ChillCalligraphyChunQiu_ChenFeng） | v1.650（转 woff2，未裁剪字符） | OFL 1.1 |
| chill-qiuhong.woff2（3.7 MB） | 寒蝉秋鸿（楷书） | https://github.com/Warren2060/ChillCalligraphy（春秋 v1.650，ChillCalligraphyChunQiu_QiuHong） | v1.650（转 woff2，未裁剪字符） | OFL 1.1 |
| smiley-sans.woff2（1.1 MB） | 得意黑 Smiley Sans（标题用） | https://github.com/atelier-anchor/smiley-sans | v2.0.1（发行版自带的 SmileySans-Oblique.ttf.woff2） | OFL 1.1 |

接线：`src/app/globals.css`（@font-face，font-display: swap）→
`src/lib/letter/model.ts`（FontId）→ `src/lib/card/textCanvas.ts`（fontFamily / slotFontFamily）→
`src/components/editor/ContextPanel.tsx`（SLOT_FONTS 字体选择器）→
`src/lib/letter/schema.ts`（信件校验放行新字体）。
