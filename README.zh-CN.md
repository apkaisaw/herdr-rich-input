# Herdr Rich Input

[English](README.md)

给 [Herdr App](https://herdr.dev/) 的 [Herdr T3](https://github.com/JinJieBeWater/herdr-t3) 布局加一个多行输入框，用在代理窗格里。发送前可以编辑草稿、预览截图，也可以把文件和消息一起发给本机或远端的代理。**目前只支持 macOS 和 Herdr T3 布局**，远端机器只需要运行 Herdr Core。

![Herdr T3 中的多行草稿，以及压缩追踪文件、Word 文档和两张截图的附件标签](docs/preview.zh-CN.png)

## 为什么做这个 MOD

我喜欢 [Warp 的 Rich Input](https://docs.warp.dev/agents/cli-agents/overview/)，也想在每天用的 Herdr T3 里有类似的编辑体验。这个 MOD 主要解决了我自己的两个问题。

- **给远程 Claude Code 传文件。** 做远程开发时，Claude Code 跑在服务器上。本机截图以前要先单独传一遍，远端才能读取。现在可以在窗格里直接粘贴截图或选择文件，确认后和消息一起发。Rich Input 通过已有的 Herdr 连接上传附件，再把远端可读的路径随消息发过去。
- **在发送前检查语音输入。** 我常用 [Typeless](https://www.typeless.com/help/quickstart/dictate) 这类语音输入工具。Claude Code 有时会把一大段粘贴内容折叠成占位提示，识别错的词就不容易发现。Rich Input 把整段草稿留在可编辑的多行输入框里，专有名词、措辞和换行都能检查完再发。

## 发送前预览图片

粘贴截图后，点击附件标签可以看大图。草稿有多张截图时，可以点左右箭头，也可以按键盘的 `←` 和 `→` 切换。下面的截图使用虚构会话和示例文件。

![Herdr Rich Input 的图片预览窗口，正在显示两张附件中的第一张](docs/image-preview.zh-CN.png)

## 在 macOS 上安装到 Herdr T3

### 前提条件

需要以下软件：

- [Herdr App](https://herdr.dev/)，并且它的 `herdr-app` 命令在 PATH 里
- Herdr Core（`hc`）
- [Herdr T3](https://github.com/JinJieBeWater/herdr-t3) 布局
- Python 3.9 或更新版本
- 可以运行 `xcrun swiftc` 的 Apple 命令行开发工具

最初验证使用 Herdr App 0.1.18 和 Herdr Core 0.1.22。

### 安装 MOD

```sh
git clone https://github.com/apkaisaw/herdr-rich-input.git
cd herdr-rich-input
python3 install.py
```

安装器会编译图片粘贴所需的 Swift 辅助程序，用 `herdr-app check` 检查 MOD，然后复制到 `~/.config/herdr-app/mods/herdr-rich-input`。这一步不改布局和快捷键，也不切换当前布局。只复制 MOD 目录的话，图片粘贴会缺少辅助程序。从 Herdr Gallery 找到这个 MOD 的用户也按这个流程安装。

### 接入 Herdr T3

```sh
python3 install.py --attach-t3
```

Herdr 给每个窗格只留了一个标题栏槽位，T3 用它显示窗格顶部的标题栏。**接入后这个槽位改给输入框，T3 原来的顶部标题栏会消失。** 这个标题栏里有程序图标、代理名称、所在目录、子代理按钮，以及分屏、放大、关闭按钮。其余布局和快捷键保持不变。输入框会出现在能报告代理状态的窗格中。如果当前用的是其他布局，请在 Herdr 布局选择器中切到 **herdr-t3**。

每次更新 Herdr T3，它都会重建布局，接入也会被冲掉。所以更新 T3 之后，要再运行一次 `python3 install.py --attach-t3`。

### 更新、撤销接入与卸载

```sh
git pull && python3 install.py --update # 更新 MOD，不动布局
python3 install.py --detach-t3          # 恢复 T3 原来的顶部标题栏
python3 install.py --uninstall          # 先撤销接入，再删除 MOD 和草稿图片
```

每次改动布局前，都会把原来的 `herdr-t3.json` 备份到 `~/.config/herdr-app/backups/herdr-rich-input-t3-*/`。卸载时这些备份会保留。

### 语言和其他选项

界面支持英文和简体中文。默认跟随 macOS 首选语言，其他语言使用英文。

- 切换已安装的语言：`python3 install.py --update --language zh` 或 `--language en`。
- 恢复跟随系统：`--language auto`。
- 后续更新会保留语言选择，除非你传入新的语言。

可以用 `--app-home /path/to/test-config` 指定隔离的配置目录。自定义布局可以参考[窗格接入示例](examples/t3-pane-header.json)。

Herdr 自带布局用同一个窗格槽位显示顶部状态和控件，兼容它需要一种能同时保留这些控件的接入方式，所以目前只支持 T3。

## 使用

- **回车**发送，**Shift+回车**换行，**Command+回车**也可以发送。
- 在 Claude Code 的输入框内按 **Option+Shift+回车**，会在右侧分屏打开子会话，沿用当前会话所在的机器和目录。输入框为空时直接打开，写好文字再按会把草稿作为第一条消息发给子会话。首条消息仅支持文字，子会话使用 Herdr 在对应机器上的 Claude Code 启动配置。
- Claude Code 窗格的空输入框会在右侧显示三个快捷命令。**/btw** 预填命令和空格，**/resume** 和 **/compact** 只发送该命令。
- 输入 `/` 或命令前缀，可以搜索 Claude Code 2.1.332 的 113 条内置命令和自带技能。用滚轮或 **↑/↓** 浏览。列表打开时，**Tab**、**回车**或点击只填入命令。再按一次回车才发送，**Esc** 关闭列表。
- 草稿有文字或附件时，单击输入框右侧的 **×** 清空文字，双击会同时移除附件。
- 点 **+** 选文件。粘贴 PNG 或 TIFF 截图会生成图片标签，点标签预览，点 **×** 移除。
- 长文件名截断时会保留后缀。点预览窗口里的箭头或按方向键，可以浏览草稿里的多张截图。
- **本机文件与上传：**
  - 发给本机代理的普通文件直接引用原路径。
  - 粘贴的截图和发给远端的附件由 Herdr Core 暂存。
  - 上传单文件上限为 **100 MiB**，可以传压缩包和视频。
  - 超过 8 MiB 的文件分段上传并校验，传完才发送消息。远端接收这类文件需要 Python 3.9 或更新版本。
- 输入框默认一行，内容多了往上展开。
- 草稿文字只保存在 MOD 运行期间的内存里，不会写入磁盘。移除截图或发送成功后，MOD 会清理本机的草稿图片副本。

MOD 只在你粘贴图片时读取剪贴板，也只读取你选择的附件。提交时通过你已有的 Herdr 连接传输，没有独立的在线服务。附件路径（包括本机文件路径）会随消息一起交给接收端代理。

## 许可证

项目采用 Apache-2.0。详见[第三方声明](THIRD_PARTY_NOTICES.md)。
