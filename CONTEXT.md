当前正在做什么：已同步适配上游 FxEmbed（原 FxTwitter）v2 接口 `/2/status/{id}?captions=1`，并支持展示视频 WebVTT 字幕轨。
上次停在哪个位置：完成前端、服务端、单元测试、文档更新与本地验证，静态资源版本号已更新至 `v=20261228-1`。
近期关键决定和原因：迁移到 v2 接口并保持对 `payload.status || payload.tweet` 双兼容，同时增加 `?captions=1` 字幕提取，避免旧版 Legacy 接口后续变更风险。
