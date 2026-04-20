#!/usr/bin/env node

const path = require('path')
const fs = require('fs')
const os = require('os')
const net = require('net')

// ─── Constants ───
const HOME = os.homedir()
const CONFIG_DIR = path.join(HOME, '.wxminiapp')
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.properties')
const SCREENSHOT_DIR = path.join(os.tmpdir(), 'wxminiapp-screenshots')
const SKILL_NAME = 'wxminiapp-cli'
const INSTALL_DIR = __dirname

const SKILL_TARGETS = [
  path.join('.claude', 'skills'),
  path.join('.agents', 'skills'),
  path.join('.continue', 'skills'),
  path.join('.cursor', 'skills'),
  path.join('.gemini', 'skills'),
  path.join('.copilot', 'skills'),
  path.join('.junie', 'skills'),
  path.join('.config', 'opencode', 'skills'),
  path.join('.trae', 'skills'),
]

// ─── Utility ───
function readProps(file) {
  if (!fs.existsSync(file)) return null
  const props = {}
  fs.readFileSync(file, 'utf-8').split(/\r?\n/).forEach(line => {
    const t = line.trim()
    if (!t || t.startsWith('#')) return
    const idx = t.indexOf('=')
    if (idx > 0) {
      props[t.substring(0, idx).trim()] = t.substring(idx + 1).trim()
    }
  })
  return Object.keys(props).length ? props : null
}

function writeProps(file, props) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const lines = Object.entries(props).map(([k, v]) => `${k}=${v}`)
  fs.writeFileSync(file, lines.join(os.EOL) + os.EOL)
}

function getConfig() {
  return readProps(CONFIG_FILE)
}

function parseArgs(argv) {
  const opts = {}
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const key = argv[i].slice(2)
      const next = argv[i + 1]
      if (next && !next.startsWith('--')) {
        opts[key] = next
        i++
      } else {
        opts[key] = true
      }
    } else {
      positional.push(argv[i])
    }
  }
  return { opts, positional }
}

// ─── Commands ───

function cmdInit() {
  console.log('Initializing wxminiapp-cli skill...')

  const skillSrc = path.join(INSTALL_DIR, 'SKILL.md')
  if (!fs.existsSync(skillSrc)) {
    console.error('Error: SKILL.md not found in ' + INSTALL_DIR)
    process.exit(1)
  }

  const content = fs.readFileSync(skillSrc)

  for (const rel of SKILL_TARGETS) {
    const dest = path.join(HOME, rel, SKILL_NAME)
    try {
      fs.mkdirSync(dest, { recursive: true })
      fs.writeFileSync(path.join(dest, 'SKILL.md'), content)
      console.log(`Skill '${SKILL_NAME}' installed to ${dest}`)
    } catch (e) {
      console.error(`Failed to install to ${dest}: ${e.message}`)
    }
  }

  console.log('\nDone! Run `wxminiapp config` to set up your environment.')
}

function cmdConfig(argv) {
  const { opts } = parseArgs(argv)

  // No flags → show current config
  if (!opts.cli && !opts.project && !opts.port) {
    const config = getConfig()
    if (!config) {
      console.log('未找到配置。请先运行:')
      console.log('  wxminiapp config --cli <微信开发者工具CLI路径>')
      console.log('  wxminiapp config --project <项目路径>')
      return
    }
    console.log(`配置文件: ${CONFIG_FILE}`)
    Object.entries(config).forEach(([k, v]) => console.log(`  ${k} = ${v}`))
    return
  }

  // Merge with existing config
  const config = getConfig() || {}
  if (opts.cli) config.CLI = opts.cli
  if (opts.project) config.PROJECT = opts.project
  if (opts.port) config.AUTO_PORT = opts.port

  writeProps(CONFIG_FILE, config)
  console.log(`配置已保存到 ${CONFIG_FILE}`)
  Object.entries(config).forEach(([k, v]) => console.log(`  ${k} = ${v}`))
}

async function cmdScreenshot(argv) {
  const { opts } = parseArgs(argv)
  const config = getConfig() || {}

  // --project / --cli / --port can override cached config per-run
  const CLI = opts.cli || config.CLI
  const PROJECT = opts.project || config.PROJECT
  const port = Number(opts.port) || Number(config.AUTO_PORT) || 9420

  if (!CLI) {
    console.error('未配置微信开发者工具路径。请先运行:')
    console.error('  wxminiapp config --cli <微信开发者工具CLI路径>')
    console.error('或在截图时指定: wxminiapp screenshot --cli <路径> --project <路径>')
    process.exit(1)
  }
  if (!PROJECT) {
    console.error('未指定小程序项目路径。请运行:')
    console.error('  wxminiapp config --project <项目路径>')
    console.error('或在截图时指定: wxminiapp screenshot --project <路径>')
    process.exit(1)
  }

  // Ensure miniprogram-automator dependency
  try {
    require.resolve('miniprogram-automator')
  } catch {
    console.log('缺少依赖 miniprogram-automator，正在安装...')
    const { execSync } = require('child_process')
    execSync('npm install miniprogram-automator', { stdio: 'inherit', cwd: INSTALL_DIR })
    console.log('安装完成')
  }

  const automator = require('miniprogram-automator')
  const { spawn } = require('child_process')

  // Prepare temp screenshot directory (clean first to avoid stale files)
  if (fs.existsSync(SCREENSHOT_DIR)) {
    fs.rmSync(SCREENSHOT_DIR, { recursive: true, force: true })
  }
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })

  function checkPort(p) {
    return new Promise(resolve => {
      const s = net.createConnection(p, '127.0.0.1')
      s.on('connect', () => { s.destroy(); resolve(true) })
      s.on('error', () => resolve(false))
    })
  }

  async function waitPort(p, timeout = 30) {
    for (let i = 0; i < timeout; i++) {
      if (await checkPort(p)) return true
      console.log(`等待自动化端口... ${i + 1}s`)
      await new Promise(r => setTimeout(r, 1000))
    }
    return false
  }

  console.log(`项目: ${PROJECT}`)
  const ready = await checkPort(port)
  if (!ready) {
    console.log('开启自动化...')
    spawn(CLI, ['auto', '--project', PROJECT, '--auto-port', String(port)], {
      detached: true, stdio: 'ignore', shell: true
    }).unref()
    const ok = await waitPort(port)
    if (!ok) {
      console.error('端口等待超时')
      process.exit(1)
    }
  } else {
    console.log('自动化端口已就绪')
  }

  console.log('连接自动化...')
  const mp = await automator.connect({ wsEndpoint: `ws://localhost:${port}` })
  const page = await mp.currentPage()
  console.log('当前页面:', page.path)

  const scrollHeight = await mp.evaluate(() => {
    return new Promise(resolve => {
      wx.createSelectorQuery()
        .selectViewport()
        .scrollOffset(res => resolve(res.scrollHeight))
        .exec()
    })
  })

  const sysInfo = await mp.callWxMethod('getSystemInfoSync')
  const viewHeight = sysInfo.windowHeight
  console.log('完整高度:', scrollHeight, '视口高度:', viewHeight)

  await mp.callWxMethod('pageScrollTo', { scrollTop: 0, duration: 0 })
  await new Promise(r => setTimeout(r, 300))

  const files = []
  let scrollY = 0
  let index = 0

  while (scrollY < scrollHeight) {
    await mp.callWxMethod('pageScrollTo', { scrollTop: scrollY, duration: 0 })
    await new Promise(r => setTimeout(r, 400))

    const file = path.join(SCREENSHOT_DIR, `screenshot_${String(index).padStart(3, '0')}.png`)
    await mp.screenshot({ path: file })
    files.push(file)
    console.log(`截图: ${file}`)

    scrollY += viewHeight
    index++
  }

  console.log(`\n共截 ${index} 张，保存在: ${SCREENSHOT_DIR}`)
  console.log('⚠️  使用完毕后请运行 `wxminiapp clean` 清理临时文件')

  await mp.disconnect()
}

function cmdClean() {
  if (fs.existsSync(SCREENSHOT_DIR)) {
    fs.rmSync(SCREENSHOT_DIR, { recursive: true, force: true })
    console.log(`已清理临时截图: ${SCREENSHOT_DIR}`)
  } else {
    console.log('无需清理，临时目录不存在')
  }
}

function cmdHelp() {
  console.log(`
wxminiapp - 微信小程序自动化截图工具
GitHub: https://github.com/crowforkotlin/miniapp-cli

Usage: wxminiapp <command> [options]

Commands:
  init                                  安装 Skill 到所有 AI 代理目录
  config                                查看当前配置
  config --cli <path>                   缓存微信开发者工具 CLI 路径
         --project <path>               缓存默认小程序项目路径
         --port <port>                  缓存自动化端口 (默认 9420)
  screenshot [--project <path>]         执行全页面滚动截图（输出到临时目录）
             [--port <port>]            指定自动化端口
             [--cli <path>]             指定微信开发者工具路径
  clean                                 清理临时截图文件
  help                                  显示此帮助信息

Config:
  配置缓存在 ~/.wxminiapp/config.properties，一次配置全局可用。
  screenshot 的 --project/--cli/--port 可临时覆盖缓存配置。

Examples:
  wxminiapp init
  wxminiapp config --cli "D:/software/微信web开发者工具/cli.bat"
  wxminiapp config --project "C:/my-miniapp/dist/mp-weixin"
  wxminiapp screenshot
  wxminiapp screenshot --project "C:/another-project/dist/mp-weixin"
  wxminiapp clean
`.trim())
}

// ─── Main ───
async function main() {
  const command = process.argv[2]
  const rest = process.argv.slice(3)

  switch (command) {
    case 'init':       return cmdInit()
    case 'config':     return cmdConfig(rest)
    case 'screenshot': return await cmdScreenshot(rest)
    case 'clean':      return cmdClean()
    case 'help':
    case '--help':
    case '-h':         return cmdHelp()
    default:
      if (command) console.error(`未知命令: ${command}\n`)
      cmdHelp()
      if (command) process.exit(1)
  }
}

main().catch(e => { console.error(e); process.exit(1) })
