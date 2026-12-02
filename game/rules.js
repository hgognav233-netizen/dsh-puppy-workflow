function actorOf(item) {
  return item.actor ?? item.session ?? ''
}

export function leadOf(data) {
  return data.actors?.find((actor) => actor.role === 'lead')?.id ?? data.root
}

export function roundsOf(items, leadId) {
  const rounds = []
  let round
  let index = 0
  for (const item of items) {
    const isLead = actorOf(item) === leadId
    const open = isLead && item.type === 'task.open' ? item : null
    if (open || !round) {
      if (open) index++
      round = { index, open, end: null, items: [] }
      rounds.push(round)
    }
    round.items.push(item)
    if (isLead && item.type === 'task.end') round.end = item
  }
  return rounds
}

export function roundKeyOf(round) {
  return round.open?.id ?? 'r0'
}

function dropKind(item, leadId) {
  if (item.type === 'call.end') {
    if (item.status === 'failed') return 'error'
    if (item.action === 'write' && item.status === 'ok') return 'file'
  }
  if (item.type === 'task.end' && actorOf(item) === leadId) return 'result'
  if (item.type === 'approval.ask') return 'approval'
  return null
}

export function dropsOf(items, leadId) {
  const drops = []
  const pending = new Map()
  for (const round of roundsOf(items, leadId)) {
    for (const item of round.items) {
      if (item.type === 'approval.done') {
        for (const drop of pending.get(item.approval) ?? []) drop.resolved = true
        pending.delete(item.approval)
        continue
      }
      const kind = dropKind(item, leadId)
      if (!kind) continue
      const drop = {
        id: kind + ':' + item.id,
        kind,
        item,
        round: round.index,
        roundKey: roundKeyOf(round),
        actor: actorOf(item),
        station: item.station ?? 'desk',
        time: item.time ?? 0,
        resolved: false,
      }
      drops.push(drop)
      if (kind === 'approval' && item.approval != null) {
        const waiting = pending.get(item.approval) ?? []
        waiting.push(drop)
        pending.set(item.approval, waiting)
      }
    }
  }
  return drops
}

function stationName(station, prefix) {
  return station.startsWith(prefix) ? station.slice(prefix.length) : station
}

export function fileNameOf(item) {
  return item.file || String(item.target ?? '').split(/[\\/]/).pop()
}

export function summaryOf(round) {
  const files = []
  const maybeFiles = []
  const commands = []
  const errors = []
  const apps = new Set()
  const web = new Set()
  for (const item of round.items) {
    if (item.type !== 'call.end') continue
    const { action, status = '', target = '', about = '', station = '' } = item
    if (status === 'failed') errors.push({ text: item.detail || target, item })
    if (action === 'write' && status === 'ok') {
      files.push({ station, file: fileNameOf(item), item })
    }
    if (action === 'run') {
      commands.push({ command: target, about, status, item })
      if (mayChangeFiles(target)) maybeFiles.push({ command: target, about, item })
      const app = appOfCommand(target)
      if (app) apps.add(app)
    }
    if (action === 'plug' && station) apps.add(stationName(station, 'mcp:'))
    if ((action === 'web-search' || action === 'web-fetch') && station) web.add(stationName(station, 'web:'))
  }
  return { files, maybeFiles, commands, errors, apps: [...apps], web: [...web] }
}

const COMMAND_EXPLANATIONS = [
  [/^git\s+status\b/i, '查看哪些文件改过'],
  [/^git\s+diff\b/i, '看具体改了什么'],
  [/^git\s+commit\b/i, '保存一个版本'],
  [/^git\s+push\b/i, '把版本传到网上仓库'],
  [/^(?:npm\s+test|node\s+--test)\b/i, '运行项目自带的自动检查'],
  [/^npm\s+install\b/i, '安装项目需要的依赖'],
  [/^(?:ls|dir|Get-ChildItem)\b/i, '列出文件夹里有什么'],
  [/^(?:cat|Get-Content|type)\b/i, '读一个文件的内容'],
  [/^(?:mkdir|New-Item)\b/i, '新建文件夹或文件'],
  [/^(?:rm|del|Remove-Item)\b/i, '删除文件'],
  [/^(?:cd|Set-Location)\b/i, '换到另一个文件夹'],
  [/^(?:python|node)\s+[^-\s]/i, '运行一个脚本'],
]

export function explainCommand(command, about) {
  if (about) return { text: about, source: 'ai' }
  const trimmed = command.trimStart()
  const rule = COMMAND_EXPLANATIONS.find(([pattern]) => pattern.test(trimmed))
  if (rule) return { text: rule[1], source: 'rule' }
  return { text: '这是一条在你电脑上运行的命令', source: 'none' }
}

const FILE_CHANGES = [
  /\b(?:rm|del|Remove-Item|mv|move|Move-Item|cp|copy|Copy-Item)\b/i,
  /\bgit\s+(?:checkout|reset|restore|apply|merge|rebase|pull|stash)\b/i,
  />|\b(?:Set-Content|Out-File|Add-Content|New-Item|mkdir)\b/i,
  /\b(?:python|node)\s|\bnpm\s+(?:run\b|install\b|i\s)|\bpip\s+install\b/i,
]

export function mayChangeFiles(command) {
  return FILE_CHANGES.some((pattern) => pattern.test(command))
}

const COMMAND_APPS = [
  [/\brhino(?:\.exe)?\b/i, 'Rhino'],
  [/\bblender(?:\.exe)?\b/i, 'Blender'],
  [/\b(?:excel(?:\.exe)?)\b/i, 'Excel'],
  [/\bwinword(?:\.exe)?\b/i, 'Word'],
  [/\bpowerpnt(?:\.exe)?\b/i, 'PowerPoint'],
  [/\bindesign(?:\.exe)?\b/i, 'InDesign'],
  [/\bphotoshop(?:\.exe)?\b/i, 'Photoshop'],
  [/\bcode(?:\.exe|\.cmd)?\s/i, 'VS Code'],
  [/\b(?:chrome|msedge)(?:\.exe)?\b/i, '浏览器'],
  [/\bexplorer(?:\.exe)?\b/i, '文件资源管理器'],
]

export function appOfCommand(command) {
  return COMMAND_APPS.find(([pattern]) => pattern.test(command))?.[1] ?? null
}

export function folderLayout(stations, items, { beds = 4, pots = 40 } = {}) {
  const folders = new Map(stations
    .filter((station) => station.kind === 'file')
    .map(({ id }) => [id, { id, count: 0, first: items.length }]))
  for (const [index, item] of items.entries()) {
    if (item.type !== 'call.start') continue
    const folder = folders.get(item.station)
    if (!folder) continue
    if (!folder.count) folder.first = index
    folder.count++
  }
  const ids = [...folders.values()]
    .sort((left, right) => right.count - left.count || left.first - right.first)
    .map(({ id }) => id)
  return {
    beds: ids.slice(0, beds),
    pots: ids.slice(beds, beds + pots),
    more: Math.max(0, ids.length - beds - pots),
  }
}

const READ_STEP_MS = 1200

export function planSteps(items) {
  const steps = []
  for (const item of items) {
    const actor = actorOf(item)
    const call = item.type === 'call.start' || item.type === 'call.end'
    const important = item.status === 'failed' || item.type === 'approval.ask' || item.type === 'task.end'
      || (call && ['write', 'run', 'plug'].includes(item.action))
    const reading = call && !important && (item.action === 'read' || item.action === 'search')
    const previous = steps.at(-1)
    if (reading && previous?.actor === actor && previous.minMs === READ_STEP_MS) {
      previous.items.push(item)
      continue
    }
    const minMs = important ? 2000 : reading ? READ_STEP_MS : 900
    steps.push({ actor, items: [item], important, minMs })
  }
  return steps
}

function readStorage(storage, key) {
  try {
    return JSON.parse(storage?.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

function writeStorage(storage, key, value) {
  try {
    storage?.setItem(key, JSON.stringify(value))
  } catch {
    // The current store still has the new value in memory.
  }
}

export function seenStore(storage, root) {
  const key = 'puppy-workflow.seen:' + root
  const saved = readStorage(storage, key)
  const seen = new Set(Array.isArray(saved) ? saved : [])
  return {
    has(id) {
      return seen.has(id)
    },
    add(ids) {
      for (const id of ids) seen.add(id)
      writeStorage(storage, key, [...seen])
    },
  }
}

export function tipStore(storage) {
  const key = 'puppy-workflow.tips'
  const saved = readStorage(storage, key)
  const counts = new Map(saved && typeof saved === 'object' && !Array.isArray(saved) ? Object.entries(saved) : [])
  const countOf = (name) => {
    const count = counts.get(name)
    return Number.isSafeInteger(count) && count > 0 ? count : 0
  }
  return {
    shouldShow(name) {
      return countOf(name) < 3
    },
    shown(name) {
      const count = countOf(name)
      if (count >= 3) return
      counts.set(name, count + 1)
      writeStorage(storage, key, Object.fromEntries(counts))
    },
  }
}
