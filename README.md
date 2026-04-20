# wxminiapp-cli

微信小程序自动化截图 CLI 工具。

## 安装

需要 [Node.js](https://nodejs.org/) >= 14。

**Windows / macOS / Linux：**

```bash
npm install -g github:crowforkotlin/crowforkotlin.skill.miniapp-cli
```

安装后即可在任意位置使用 `wxminiapp` 命令。

## 快速开始

```bash
# 1. 配置微信开发者工具路径（只需一次）
wxminiapp config --cli "D:/software/微信web开发者工具/cli.bat"        # Windows
wxminiapp config --cli "/Applications/wechatwebdevtools.app/Contents/MacOS/cli"  # macOS

# 2. 截图（动态指定项目）
wxminiapp screenshot --project "C:/my-app/dist/mp-weixin"

# 3. 清理临时文件
wxminiapp clean
```

## 命令

| 命令 | 说明 |
|------|------|
| `wxminiapp init` | 安装 AI Agent Skill 到所有代理目录 |
| `wxminiapp config` | 查看缓存配置 |
| `wxminiapp config --cli <path>` | 缓存微信开发者工具路径 |
| `wxminiapp config --project <path>` | 缓存默认项目路径 |
| `wxminiapp config --port <port>` | 缓存自动化端口（默认 9420） |
| `wxminiapp screenshot` | 截图（用缓存的默认项目） |
| `wxminiapp screenshot --project <path>` | 截图（动态指定项目，不修改缓存） |
| `wxminiapp clean` | 清理临时截图文件 |

## 配置说明

配置缓存在 `~/.wxminiapp/config.properties`，一次配置全局可用。

- **CLI 路径** — 微信开发者工具的 CLI 可执行文件，每台机器配置一次
- **默认项目** — 可选，也可以每次用 `--project` 动态指定
- **端口** — 自动化端口，默认 9420

`screenshot` 命令的 `--project`、`--cli`、`--port` 参数会临时覆盖缓存，不会修改已保存的配置。

## AI Agent Skill

运行 `wxminiapp init` 会自动安装 Skill 到以下 AI Agent 目录：

```
~/.claude/skills/    ~/.cursor/skills/    ~/.copilot/skills/
~/.agents/skills/    ~/.gemini/skills/    ~/.junie/skills/
~/.continue/skills/  ~/.trae/skills/      ~/.config/opencode/skills/
```

## License

MIT
