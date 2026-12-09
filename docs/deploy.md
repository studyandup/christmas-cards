# 部署到 Cloudflare

信件存 D1,页面跑在 Workers 上(OpenNext 适配)。音乐不走 R2:写信时从站内免费音乐库(见 `public/music/ATTRIBUTION.md`,文件随站部署、收信人一定能听到)、网易云或自己导入的音乐里选一首,信里只存歌曲 id 或音频地址,收信人打开时现取可播放链接(见 `src/lib/server/localMusic.ts` 与 `src/lib/server/netease.ts`)。网易云有些歌因版权放不了,选歌器会标出来。自己传的歌存在 Cloudflare KV 免费套餐(不用绑卡,单值上限 25 MB,上传限 20 MB),经 `/api/music/file` 流式回放、支持 Range;粘贴的音乐直链先由 `/api/music/check-link` 校验是音频才放进信里。

## 一次性准备

1. 登录:`pnpm exec wrangler login`
2. 复制配置模板:`cp wrangler.jsonc.example wrangler.jsonc`(`wrangler.jsonc` 已在 `.gitignore` 中,个人配置不会入库)
3. 建数据库:`pnpm exec wrangler d1 create christmas-letters`,把输出的 `database_id` 填进 `wrangler.jsonc`
4. 建表:`pnpm db:migrate:remote`
5. 上传歌曲用的 KV namespace 已建好(`christmas-music-uploads`,id `602e6cfba08f4da58d4a79f4bdc93a80`,绑定名 `MUSIC_FILES`,见 `wrangler.jsonc` 的 `kv_namespaces`);丢了才重建:`pnpm exec wrangler kv namespace create christmas-music-uploads`,把新 id 填进去(旧 namespace 里已传的歌会丢)

## 发布

```bash
pnpm cf:deploy
```

## 绑定自己的域名(推荐)

`*.workers.dev` 在部分网络环境下无法稳定访问,朋友在微信里可能打不开。

域名写在 `wrangler.jsonc` 的 `routes` 里(`custom_domain: true`),`pnpm cf:deploy` 时 Cloudflare 自动建 DNS 记录和证书,不用去控制台手动绑(域名所在的 zone 必须在同一个 Cloudflare 账号下)。要换域名,改这一行再部署即可。

发出的信件链接取自打开页面时的地址,所以请通过你自己的域名访问站点再写信。

> 注意:`pnpm cf:deploy` 会跑 `next build`,覆盖 `.next`,正在运行的 `pnpm dev` 会因此报 500。部署后重启 dev(必要时先删 `.next`)。

## 后台（/admin）

后台看所有信件、打开数、点击统计、送达日历和热门歌曲，用一个口令上锁（站里没有用户登录）。口令只放在 Cloudflare Worker 变量 `ADMIN_KEY` 里，不进代码、不进仓库：

- 控制台 → Workers → christmas-letters → 设置 → 变量 → 新增变量 `ADMIN_KEY`，粘贴口令，保存后重新部署。
- 本地开发：在 `.env.local` 里写 `ADMIN_KEY=…`（见 `.env.example`）。
- 没配 `ADMIN_KEY` 时，打开 /admin 会直接显示上面这段设置方法，而不是登录框。
- 登录成功后发一个 httpOnly cookie，有效期 7 天；口令本身用 HMAC 校验，绝不写进日志。

## 统计(可选)

Umami 经 `/stats` 同源中转(见 `src/lib/analytics/umamiProxy.ts`)。在 `.env.local` 或构建环境里设置 `NEXT_PUBLIC_UMAMI_WEBSITE_ID` 和 `NEXT_PUBLIC_TRACKED_DOMAIN` 后重新部署生效;不设置则完全不加载统计脚本。

## 本地验证

- 日常开发:`pnpm dev`(信件存 `data/letters.db`)。
- 按 Workers 运行环境验证:`pnpm db:migrate:local && pnpm cf:preview`(本地模拟 D1)。
