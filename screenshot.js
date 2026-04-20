const path = require('path')
const fs = require('fs')

// 检查依赖，缺少则安装后重启
try {
  require.resolve('miniprogram-automator')
} catch (e) {
  console.log('缺少依赖，正在安装...')
  const { execSync } = require('child_process')
  execSync('npm install miniprogram-automator', { stdio: 'inherit', cwd: __dirname })
  console.log('安装完成，重新启动...')
  const { spawnSync } = require('child_process')
  const result = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit' })
  process.exit(result.status)
}

const automator = require('miniprogram-automator')
const { spawn } = require('child_process')
const net = require('net')

const propsFile = path.join(__dirname, 'miniapp.properties')
const props = {}
fs.readFileSync(propsFile, 'utf-8').split('\n').forEach(line => {
  const [k, ...v] = line.trim().split('=')
  if (k && v.length) props[k.trim()] = v.join('=').trim()
})

const CLI = props.CLI
const PROJECT = props.PROJECT
const AUTO_PORT = Number(props.AUTO_PORT) || 9420

const arg2 = process.argv[2]
const arg3 = process.argv[3]
const isPort = arg2 && !isNaN(Number(arg2))
const port = isPort ? Number(arg2) : AUTO_PORT
const prefix = (isPort ? arg3 : arg2) || 'output'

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

async function main() {
  const ready = await checkPort(port)
  if (!ready) {
    console.log('开启自动化...')
    spawn(CLI, ['auto', '--project', PROJECT, '--auto-port', String(port)], {
      detached: true, stdio: 'ignore'
    }).unref()
    const ok = await waitPort(port)
    if (!ok) { console.error('端口等待超时'); process.exit(1) }
  } else {
    console.log('自动化端口已就绪，跳过启动')
  }

  console.log('执行截图...')
  const mp = await automator.connect({ wsEndpoint: `ws://localhost:${port}` })
  const page = await mp.currentPage()
  console.log('当前页面：', page.path)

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

  let scrollY = 0
  let index = 0

  while (scrollY < scrollHeight) {
    await mp.callWxMethod('pageScrollTo', { scrollTop: scrollY, duration: 0 })
    await new Promise(r => setTimeout(r, 400))

    const file = path.resolve(`${prefix}_${String(index).padStart(3, '0')}.png`)
    await mp.screenshot({ path: file })
    console.log(`截图完成: ${file}`)

    scrollY += viewHeight
    index++
  }

  console.log(`共截 ${index} 张`)
  await mp.disconnect()
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
