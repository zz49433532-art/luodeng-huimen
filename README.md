# 落灯：回门 · 安卓版

**下载最新安装包：** [luodeng.apk](../../releases/latest/download/luodeng.apk)

装好以后，每次打开 App 它会自己检查有没有新版本的游戏，有就在后台下载，下好后问你要不要重新载入。存档不会丢。

## 怎么运作

- `game/` 是网页版游戏（index.html + art/）。
- `app/` 是安卓壳：一个全屏 WebView，从手机上最新的那份游戏文件里载入。
- 每次推送到 `main`，GitHub Actions 会打包新的 APK，并发布一个版本（Release），里面有 `luodeng.apk`、`game.zip`、`version.json`。
- 只改游戏的话，手机不用重装；只有 `app/` 里的安卓代码改了，才需要把 `app/build.gradle` 里的 `APK_VERSION` 加一，手机会提示去下载新安装包。

## 签名

安装包用仓库密钥（KEYSTORE_B64 / KEYSTORE_PASSWORD / KEY_ALIAS）里的固定签名打包，新安装包可以直接覆盖旧的，存档保留。
