<p align="center"><img src="media/busy.gif" width="770" alt="小狗们在小岛上各忙各的：上网找资料、改文件、跑命令、出错再修好，领队来门口请你批准、交付结果，干完活的帮手回狗窝睡觉"></p>
<p align="center"><sub>演示：领队把"做个面包店网站"分给四个帮手，各忙各的（演示用的会话是编出来的，2 倍速）<br>Demo: the lead splits "build a bakery website" among four helpers (made-up session, 2× speed)</sub></p>

<h1 align="center">小狗工作台 · Puppy Workbench</h1>

<p align="center">
一个 DeepSeek Harness（DSH）插件：把 AI 在你电脑上做的每一步，演成一座小岛花园里的小狗故事。<br>
A DSH plugin that turns every real step your AI agent takes into a little island garden where puppies act it out.
</p>

<p align="center"><a href="#中文">中文</a> · <a href="#english">English</a></p>

---

## 中文

### 这是什么

第一次用 AI Agent 的人常问：「它到底在我电脑上干什么？」日志看不懂，命令看不懂。

小狗工作台把**正在运行的真实会话**演成一座小岛花园：

| 画面里 | 实际上 |
|---|---|
| 小岛 | 你的电脑 |
| 穿珊瑚色毛衣的小灵缇 | AI 本身：你直接对话的那个 AI。它在你电脑的哪里干活，它就跑到哪里 |
| 柴犬、柯基、比格、博美 | AI 派出去的帮手（子 Agent）；干完活回狗窝睡觉 |
| 海里的鲸鱼 | 大模型，在 DeepSeek 的服务器上。每一步之前小狗都抬头问它，鲸鱼放出一颗光点飞向小狗 |
| 四块花圃（木牌写文件夹名） | 最常用的四个文件夹。闻花 = 读文件，刨土种花 = 写文件，写成功就长出一朵花 |
| 花盆 | 其他文件夹，一个一盆，一个都不藏 |
| 风车 | 在你电脑上跑命令，跑的时候转得飞快 |
| 工具棚 | 接到 AI 上的本机软件 |
| 码头 | 上网 |
| 远处的小浮岛 | 云端服务 |
| 小屋门口 | 你。AI 要你同意、或者把结果交给你时，小狗会跑到门口 |
| 鲸鱼喷出彩虹 | AI 给了你最终回答 |

AI 留下的东西会掉在地上：📄 改过的文件、❗ 出的错、🎁 交给你的结果、✋ 等你同意的事。点一下就能看是什么，看完点「我看过了」。

<p align="center"><img src="media/puppies.png" width="640" alt="干完活的帮手们在狗窝边各自蜷着睡觉"></p>

### 特点

- **全是真的**：每个动作都对应会话日志里一条真实记录，点开卡片能看原始内容。推测出来的东西（比如"这条命令可能改了文件"）会标明是推测。
- **小狗很活泼**：同一件事每次演法都不一样，闻花时会歪头、打喷嚏，种成了会蹦跳、转圈、撒花瓣，出错了会耷拉耳朵、甩甩毛。闲着时会伸懒腰、到处溜达、看蝴蝶和海鸥、和别的狗打招呼、一起玩。干完活的帮手回狗窝边随意找个地方，各自扭头蜷着睡，慢慢地一呼一吸。鼠标移到小狗身上，它会看着你；点它会冒爱心，连点三下它会开心得追尾巴。
- **不会突然冒出来**：花从芽长出来，帮手从小变大，东西都是淡入淡出。
- **像小游戏一样看**：拖动平移，滚轮缩放，双击拉近；点岛上任何东西都有一句大白话说明。
- **沉浸模式**：收起说明和记录，只留小狗和对话气泡。
- **照顾「减少动态效果」**：系统开启时只用约 0.15 秒的淡入淡出。没有 WebGL 时显示文字版的记录和每轮小结。

### 安装

需要 DeepSeek Harness 桌面版。

**方法一：本地文件夹（已验证）**
1. 下载本仓库（Code → Download ZIP，或 Releases 里的 ZIP）并解压。
2. DSH →「插件」→「添加插件」，填入解压后文件夹的完整路径。
3. 重启 Harness，刷新界面。

**方法二：插件市场索引源**
DSH →「插件」→「发现」→「索引源」，添加：
```
https://raw.githubusercontent.com/hgognav233-netizen/dsh-puppy-workflow/main/index.json
```
然后在「发现」里搜「小狗工作台」安装。

装好后：对话输入框旁有「小狗」按钮（看当前会话），左栏有「小狗工作台」（看最近的会话）。

### 隐私

- 只**读**本机的会话日志：不写会话、不上传、不访问外网。
- 会话列表和回放接口只回应已登录 DSH 的页面（DSH 自己的登录 cookie）；本机其他程序直接访问会被拒绝（401）。
- three.js 和小狗、鲸鱼的模型都从插件自己的本地地址加载。
- 面板里会显示文件夹名、命令和 AI 写给命令的说明、消息片段——截图分享前留意。
- 「我看过了」和看过哪些讲解，只记在本机浏览器里。

### 局限

- 本机软件和云端服务是按 MCP 服务器名字、命令内容猜的，界面上标了「推测」。
- 岛上的文字目前只有中文。
- 第一次打开要加载约 2 MB。
- 小岛视角固定，还不能旋转。

---

## English

### What it is

People new to AI agents keep asking: *what is it actually doing on my computer?* Logs and shell commands don't help.

Puppy Workbench acts out the **live session** on an island garden:

| On screen | What it means |
|---|---|
| The island | Your computer |
| The little greyhound in a coral sweater | The AI itself — the one you talk to. It runs to wherever on your computer it is working |
| Shiba, corgi, beagle, pom | Helpers (sub-agents) the AI sends out; they go back to the kennel to sleep when done |
| The whale | The model, on DeepSeek's servers. Before every step the puppy looks up and asks; the whale sends a glowing light to the puppy |
| Four flower beds (signposts name the folders) | The four most-used folders. Sniffing = reading a file, digging = writing one; each successful write grows a flower |
| Flower pots | Every other folder, one pot each — nothing hidden |
| The windmill | Running a command on your computer; it spins fast while it runs |
| Tool sheds | Local apps plugged into the AI |
| The pier | Going online |
| The far islet | Cloud services |
| The cottage door | You. The puppy runs to the door when it needs your approval or hands you a result |
| A rainbow from the whale | The AI gave you its final answer |

What the AI leaves behind lands on the ground: 📄 files it changed, ❗ errors, 🎁 results for you, ✋ things waiting for your approval. Click one to see what it is, then "I've seen it".

### Highlights

- **Everything is real.** Each animation is one record in the session log; the card shows the raw entry. Guesses (like "this command may have changed files") are labelled as guesses.
- **Lively puppies.** The same kind of step plays out differently each time: a puzzled head tilt or a sneeze while sniffing, hops, spins and petals when a flower is planted, droopy ears and a shake-off after an error. Idle puppies stretch, wander about, watch butterflies and gulls, greet and play with each other. Helpers that are done curl up for a nap by the kennel, each in its own spot, breathing slowly. Hover a puppy and it looks at you; click it for a heart, click three times and it chases its tail.
- **Nothing pops.** Flowers grow from sprouts, helpers grow in, everything fades in and out.
- **Explore it like a little game.** Drag to pan, scroll to zoom, double-click to fly closer; click anything for a plain-language explanation.
- **Immersive mode.** Hide the explanations and the log; keep only the puppies and their speech bubbles.
- **Respects reduced motion.** Only ~150 ms fades when the OS asks for less motion. Without WebGL you get a text log and per-round summary.

### Install

Requires the DeepSeek Harness desktop app.

**Option 1 — local folder (verified)**
1. Download this repository (Code → Download ZIP, or the ZIP under Releases) and unzip it.
2. DSH → Plugins → Add plugin, and enter the full path of the unzipped folder.
3. Restart the Harness and reload the window.

**Option 2 — market index source**
DSH → Plugins → Discover → Index sources, add:
```
https://raw.githubusercontent.com/hgognav233-netizen/dsh-puppy-workflow/main/index.json
```
then search for "Puppy workbench" in Discover.

Once installed: a "Puppy" button sits next to the chat input (current session), and "Puppy workbench" appears in the left sidebar (recent sessions).

### Privacy

- It only **reads** the local session logs: it writes nothing, uploads nothing, and makes no network requests.
- The session list and replay endpoints answer only pages signed in to DSH (its own browser-session cookie); other local programs get 401.
- three.js and the puppy and whale models load from the plugin's own local route.
- The panel shows folder names, commands and the AI's own description of them, and message snippets — mind that before sharing screenshots.
- "I've seen it" and which tips you've read are stored only in your local browser.

### Limits

- Local apps vs cloud services are guessed from MCP server names and command text, and labelled as guesses.
- Island text is Chinese only for now.
- First open loads about 2 MB.
- The camera angle is fixed; no rotation yet.

---

## Credits · 致谢

- [three.js](https://threejs.org) 0.184.0, MIT — `vendor/three/`, unmodified; source and checksums in `vendor/README.md`.
- Puppies and whale modelled with Blender scripts for this project.

## License

MIT — see [LICENSE](LICENSE).
