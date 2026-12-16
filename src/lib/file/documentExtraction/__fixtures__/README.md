# 文档解析真实文件夹具

这组小型静态夹具用于统一文档解析 M1 的真实解码路径。全部内容为人工构造的测试资料，不含实际用户数据；生成过程不联网。请直接读取这些二进制文件，不要用伪造的 PDF 操作码或空白图片代替。

## 文件与预期

| 文件 | 结构 | 预期内容或用途 |
| --- | --- | --- |
| `resume-zh.docx` | 1 页；标题、多个正文段落、1 个 3 行 × 2 列的表格 | 包含 `中文简历`、`个人简介`、`项目经验`、`测试候选人`、`离线文档助手`；表格包含 `技能`、`应用场景`、`TypeScript`、`类型安全与模块设计`、`Electron`、`桌面文件导入`。 |
| `text-two-page.pdf` | 2 页；均为可提取文本，无图像 | 第 1 页含 `中文简历`、`测试候选人`、`PAGE_ONE_END`；第 2 页含 `项目经验`、`离线文档助手`、两栏英文及 `PAGE_TWO_END`。中文字体子集已嵌入，含 Unicode 映射。 |
| `mixed-three-page.pdf` | 3 页；文本页 → 扫描图像页 → 纯空白页 | 第 1 页可提取 `中文简历`、`项目经验：这是混合文档的文本页。`、`TEXT_PAGE_ONLY`；第 2 页含 1 张非空栅格图像且没有文本层；第 3 页既无文本也无图像。可区分需要 OCR 的扫描页与无需 OCR 的空白页。 |
| `text-image-same-page.pdf` | 1 页；文字层与扫描图像共存 | 可提取 `TEXT_LAYER_ORIGINAL`，同页图片复用 `scan.png`，用于验证混合页仍需 OCR 且保留原文。 |
| `scan.png` | RGB，800 × 1000，无 EXIF 方向 | 非空扫描风格图像，目视文字为 `扫描简历`、`项目经验`、`离线文档助手`、`SCAN_ONLY_CONTENT`，另含矩形、5 条灰线与圆形。无隐藏文本层。 |
| `scan.jpg` | RGB，800 × 1000，无 EXIF 方向 | 与 PNG 相同的内容，JPEG 有损编码。 |
| `scan-exif-6.jpg` | RGB，存储像素 1000 × 800；EXIF Orientation = 6 | 与 PNG 相同的内容，像素预先逆时针旋转；按 EXIF 顺时针校正后为正向 800 × 1000。用于图片方向规范化。 |
| `encrypted.pdf` | 2 页；标准 PDF RC4-128 加密 | 明文内容对应 `text-two-page.pdf`。用户密码固定为 `fixture-pass`，所有者密码为 `fixture-owner`；均为公开测试值。无密码读取应进入受保护文档分支。 |
| `gb18030.txt` | 无 BOM，GB18030，CRLF，4 行 | 完整文本见下方；包含 4 字节编码的 `𠀀`（U+20000），可区分仅支持 GBK 的解码路径。 |

### 英文分栏读序

`text-two-page.pdf` 第 2 页的英文内容在视觉上有独立的左右两栏。按完整栏目阅读时，顺序为：

```text
LEFT_COLUMN_1 First project scope.
LEFT_COLUMN_2 Delivered document tools.
LEFT_COLUMN_3 Maintained clear records.
RIGHT_COLUMN_1 Second project scope.
RIGHT_COLUMN_2 Reviewed release quality.
RIGHT_COLUMN_3 Improved import reliability.
```

PDF 内容流特意按 `LEFT_COLUMN_1 → RIGHT_COLUMN_1 → LEFT_COLUMN_2 → RIGHT_COLUMN_2 → LEFT_COLUMN_3 → RIGHT_COLUMN_3` 写入；因此原始文本项迭代顺序不等同于栏目读序。可用这些唯一标记检查顺序；只验证中文和跨页时，不要把原始项顺序误当成文档的语义顺序。

### GB18030 文本

```text
中文简历
姓名：测试候选人
项目经验：离线文档助手
四字节字符：𠀀
```

末行也有 CRLF 换行。`𠀀` 是测试字符，不是候选人的姓名。

## 生成方式

- 使用 `python-docx` 创建 DOCX 的标题、段落与表格；设置固定的测试作者与创建时间，移除默认模板的标题边框。中文正文字体声明为 Heiti SC，不在 DOCX 内嵌字体。
- 使用 `reportlab` 的 Canvas 创建 PDF，纸张为 595 × 842 pt，开启压缩和固定生成元数据。以本机 STHeiti Light 的 TrueType 子集嵌入中文字体，不依赖联网字体或外部 CMap。
- 使用 Pillow 绘制白底、真实黑灰文字及图形；PNG 采用无损压缩，JPEG 采用 quality=80。方向夹具先旋转像素，再写入 EXIF 标签 274 = 6。混合 PDF 的扫描页直接嵌入这些图像像素，不加 OCR 文本层。
- 使用 `pypdf` 复制两页文本 PDF 并启用固定测试密码的 RC4-128 加密；该夹具只用于密码分支，不代表产品的加密安全建议。
- 使用 Python 字符串的 `encode('gb18030')` 写入 TXT，显式使用 CRLF，不写 BOM。
- 生成脚本与渲染图片只保留在临时目录，不提交到仓库。更新文件时请同时更新本说明中的结构、大小和摘要。

## 已完成的文件检查

仅完成文件结构与视觉检查，没有运行项目测试：

- `pypdf` 重新打开 PDF，确认页数、每页可提取文本、每页图像数；加密文件使用测试密码解密后内容可读。
- `python-docx` 重新打开 DOCX，确认段落与表格内容；通过随 Codex 提供的 LibreOffice 渲染为 1 页并检查中文和表格布局。
- 使用 Poppler 渲染普通 PDF 的全部 5 页，目视确认中文、两栏、扫描内容和纯空白页。所有渲染输出均在临时目录。
- Pillow 重新打开 PNG/JPEG，检查尺寸、颜色模式、EXIF 方向；方向校正后的尺寸为 800 × 1000。
- TXT 按 GB18030 解码后包含上述完整四行及 U+20000。

## 文件摘要

以下大小和 SHA-256 对应本次提交的静态文件，可用于排查夹具是否被替换。

| 文件 | 大小（字节） | SHA-256 |
| --- | ---: | --- |
| `encrypted.pdf` | 28820 | `d58c7a5d754c62a4155fd36947be7ae3816797f948034968acc6ce20824e3636` |
| `gb18030.txt` | 70 | `a451ea48e2083229da9d4fd1d0cfbecde02f59a76ad588d2e8197c08e7796ff5` |
| `mixed-three-page.pdf` | 43721 | `a4907127b6cf050b8654e7371f5bffdabf179d3c1022d76c546d421bbae43575` |
| `resume-zh.docx` | 37370 | `0a71dd592592815a25b4cbdbfd0da531a919ceaec76617a8c3e7ff225ef5cca4` |
| `scan-exif-6.jpg` | 31696 | `76e5104c7a06a8d3e13c14515d2a68d54dafbc90cf3207e2b0e1d23f65e73092` |
| `scan.jpg` | 31502 | `7dcbc84f9415158ba929f657baddbbdf1ed3a9bb094bf158983e30844b6328be` |
| `scan.png` | 23965 | `05cd84a9b62b0790903b72c79a1abfc9bb3bc3d6032767f20b5d7f00961a961f` |
| `text-two-page.pdf` | 28811 | `ce72aaef5c122a3267b3bafa8eeed604a207d70b4365f65981f14eb050ef43fc` |
| `text-image-same-page.pdf` | 26181 | `2ed040d3024cc04f76366941ec7403c984326c4b72bba69b12505ee6cbb602ea` |
