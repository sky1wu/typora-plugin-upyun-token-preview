# UPYUN Token Preview for Typora

Typora Community Plugin：在 Typora 预览图片时动态生成又拍云 `_upt` Token，但不把 Token 写入 Markdown 文件。

适合这样的工作流：

1. Typora + PicGo 上传图片，Markdown 中保存干净 URL。
2. Typora 插件在本地预览 DOM 里临时把图片 URL 改成带 `_upt` 的地址。
3. 复制内容时插件会尽量从剪贴板 HTML / 文本中移除 `_upt`。
4. 发布到 Typecho 后，由 `TypechoUpyunToken` 插件在线上重新生成 Token。

## 支持的插件系统

本项目面向 [typora-community-plugin](https://github.com/typora-community-plugin/typora-community-plugin)。

## 配置

- 又拍云 CDN 域名：一行一个或逗号分隔，例如 `images.example.com`。留空时会尝试处理所有图片 URL。
- Token 密钥：与又拍云 CDN 控制台 Token 防盗链密钥一致。
- Token 有效期：单位秒，默认 `600`。
- 输出协议：默认 `https`。

## 行为

Markdown 文件中保持：

```md
![](https://images.example.com/a.jpg)
```

Typora 预览时 DOM 中临时变为：

```text
https://images.example.com/a.jpg?_upt=xxxxxxxx1760000000
```

再次打开文件或图片节点重新渲染时会重新生成 Token。

## 开发

```bash
npm install
npm test
npm run build
```

## 打包

```bash
npm run pack
```

## 排查

如果插件已启用但仍显示 `image load failed`：

1. 确认已安装最新 zip，并重启 Typora。
2. 确认域名只填写主机名，例如 `images.example.com`，不要带路径。
3. 打开 Typora 开发者工具，选中失败的 `img` 节点，检查 `src` 是否包含 `_upt=`。
   - 如果没有 `_upt=`，说明插件没有命中该图片节点。
   - 如果有 `_upt=` 但仍失败，通常是密钥、又拍云 Token 防盗链配置、Referer 防盗链或服务器时间不一致。
4. 如果网络响应包含 `invalid Referer header`，请在又拍云 CDN 配置中关闭 Referer 防盗链，或允许空 Referer。插件会为预览图片设置 `referrerpolicy="no-referrer"`，让 Typora 本地预览交给 Token 防盗链判断。
