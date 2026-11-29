# Herdr Rich Input

[English](README.md)

给 Herdr T3 的代理窗格加一个多行输入框。可以在发送前编辑草稿、预览截图，也可以把文件和消息一起发给本机或远端的代理。

![Herdr T3 中的多行草稿，以及压缩追踪文件、Word 文档和两张截图的附件标签](docs/preview.zh-CN.png)

## 为什么做这个 MOD

我喜欢 [Warp 的 Rich Input](https://docs.warp.dev/agents/cli-agents/overview/)，也想在每天用的 Herdr T3 里有类似的编辑体验。这个 MOD 主要解决了我自己的两个问题。

- **给远程 Claude Code 传文件。** 做远程开发时，Claude Code 跑在服务器上。本机截图以前要先单独传一遍，远端才能读取。现在可以在窗格里直接粘贴截图或选择文件，确认后和消息一起发。Rich Input 通过已有的 Herdr 连接上传附件，再把远端可读的路径随消息发过去。
- **在发送前检查语音输入。** 我常用 [Typeless](https://www.typeless.com/help/quickstart/dictate) 这类语音输入工具。Claude Code 有时会把一大段粘贴内容折叠成占位提示，识别错的词就不容易发现。Rich Input 把整段草稿留在可编辑的多行输入框里，专有名词、措辞和换行都能检查完再发。

## 发送前预览图片

粘贴截图后，点击附件标签可以看大图。草稿有多张截图时，可以点左右箭头，也可以按键盘的 `←` 和 `→` 切换。下面的截图使用虚构会话和示例文件。

![Herdr Rich Input 的图片预览窗口，正在显示两张附件中的第一张](docs/image-preview.zh-CN.png)

## 在 macOS 上安装到 Herdr T3

需要 [Herdr App](https://herdr.dev/)、Herdr Core（`hc`）、[Herdr T3](https://github.com/JinJieBeWater/herdr-t3)、Python 3.9 或更新版本，以及可运行 `xcrun swiftc` 的 Apple 命令行开发工具。最初验证使用 Herdr App 0.1.18 和 Herdr Core 0.1.22。

克隆仓库后，在仓库根目录运行安装器。从 Herdr Gallery 找到这个 MOD 的用户也走同一流程。安装器会编译图片粘贴所需的 Swift 辅助程序，并在复制 MOD 前运行检查。只复制 MOD 目录时，图片粘贴缺少这个程序。

```sh
python3 install.py          # 首次安装
python3 install.py --update # 后续更新
```

这两条命令只安装或更新 MOD，保留布局、快捷键和当前选择。可以先装 MOD，再装 T3。

界面支持英文和简体中文。默认跟随 macOS 首选语言，其他语言使用英文。可以用 `python3 install.py --update --language zh` 切到中文，或用 `python3 install.py --update --language en` 切到英文。用 `--language auto` 恢复跟随系统。后续更新会保留语言选择。

首次接到现有 T3 时，运行：

```sh
python3 install.py --attach-t3
```

这一步会先备份 `herdr-t3` 布局，再把原来的顶部窗格标题槽位改成底部输入框。原窗格标题栏和它那排按钮会让出这个槽位，其余布局和快捷键会保留。如果之后的 T3 更新覆盖了接入，重新运行 `--attach-t3` 即可。想恢复原来的顶部窗格标题栏，可以用命令输出的备份文件恢复。

如果当前使用的是其他布局，请在 Herdr 布局选择器中切到 **herdr-t3**。输入框会出现在能报告代理状态的窗格中。也可以用 `--app-home /path/to/test-config` 指定隔离配置目录。自定义布局可以参考[窗格接入示例](examples/t3-pane-header.json)。

目前支持 Herdr T3。Herdr 自带布局用同一个窗格槽位显示顶部状态和控件，兼容它还需要一种可以同时保留这些控件的接入方式。

## 使用

- **回车**发送，**Shift+回车**换行，**Command+回车**也可以发送。
- 点 **+** 选文件。粘贴 PNG 或 TIFF 截图会生成图片标签，点标签预览，点 **×** 移除。
- 长文件名截断时会保留后缀。点击预览窗口里的箭头或用方向键，可以浏览草稿里的多张截图。
- 发给本机代理的普通文件直接引用原路径。粘贴截图和远程附件由 Herdr Core 暂存，上传单文件上限为 **100 MiB**，可传压缩包和视频。大文件分段上传并校验，传完才发送消息。远端接收大文件需要 Python 3.9 或更新版本。
- 输入框默认一行，内容多了往上展开。草稿存在 MOD 运行期间的内存里。移除截图或发送成功后，MOD 会清理本机的草稿图片副本。

MOD 只在你粘贴图片时读取剪贴板，只读取你选择的附件。提交时使用你已有的 Herdr 连接传输，附件路径随消息一起交给接收端代理。

项目采用 Apache-2.0。详见[第三方声明](THIRD_PARTY_NOTICES.md)。
