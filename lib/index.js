/**
 * dsh-plugin-groups — per-workspace plugin gating.
 *
 * DSH loads every profile plugin once and shares it with all sessions, so a
 * plugin cannot be physically unloaded for one workspace. This plugin keeps
 * that model intact and instead gates what a session can *use*:
 *
 *   global  → the plugin behaves exactly as before, in every workspace.
 *   scoped  → the plugin's tools are removed from sessions whose working
 *             directory does not belong to one of the selected DSH
 *             workspaces; a tools/pre-execute guard denies any late call.
 *
 * Workspaces come from the existing DSH workspace registry, so grouping is
 * keyed by project directory — no second grouping model to maintain.
 */

import { mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'dsh-plugin-group-classification'
export const inject = ['tools', 'sessions', 'webServer']

const LABEL = '[dsh-plugin-group-classification]'
const ROUTE_PREFIX = '/plugin-group-classification'
const STATE_FILE = 'plugin-group-classification.state.json'
const DEFAULT_STATE = { defaultMode: 'deny', plugins: {} }

/* ------------------------------------------------------------------ */
/* profile + state                                                     */
/* ------------------------------------------------------------------ */


/** Directory of this installed package (…/dsh-plugin-group-classification). */
const PACKAGE_DIR = dirname(dirname(fileURLToPath(import.meta.url)))

function statePath() {
  // The Desktop app does not export DSH_PROFILE_DIR to the plugin host, and
  // guessing "profiles/default" would split one user's settings across
  // profiles. Keeping the file next to the installed package makes it
  // profile-independent and survives upgrades (reinstalling keeps it).
  const override = process.env.DSH_PLUGIN_GROUPS_STATE
  if (typeof override === 'string' && override.length > 0) return override
  return join(PACKAGE_DIR, STATE_FILE)
}

function normalizeStringList(value) {
  if (!Array.isArray(value)) return []
  const out = []
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string') continue
    const text = item.trim()
    if (!text || text.length > 200) continue
    if (seen.has(text)) continue
    seen.add(text)
    out.push(text)
    if (out.length >= 500) break
  }
  return out
}

function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const plugins = source.plugins && typeof source.plugins === 'object' ? source.plugins : {}
  const state = { defaultMode: source.defaultMode === 'allow' ? 'allow' : 'deny', plugins: {} }
  for (const key of Object.keys(plugins)) {
    const entry = plugins[key]
    if (!entry || typeof entry !== 'object') continue
    state.plugins[key] = {
      mode: entry.mode === 'scoped' ? 'scoped' : 'global',
      workspaces: normalizeStringList(entry.workspaces),
      tools: normalizeStringList(entry.tools),
      prefixes: normalizeStringList(entry.prefixes),
    }
  }
  return state
}

let stateCache = { mtimeMs: -1, size: -1, state: DEFAULT_STATE }

function currentState() {
  const file = statePath()
  let info
  try {
    info = statSync(file)
  } catch {
    return stateCache.state
  }
  if (info.mtimeMs === stateCache.mtimeMs && info.size === stateCache.size && stateCache.state !== DEFAULT_STATE) {
    return stateCache.state
  }
  let state = DEFAULT_STATE
  try {
    state = normalizeState(JSON.parse(readFileSync(file, 'utf8')))
  } catch (err) {
    warn(ctxRef, `cannot read ${file}: ${err && err.message ? err.message : err}`)
  }
  stateCache = { mtimeMs: info.mtimeMs, size: info.size, state }
  return state
}

function writeState(state) {
  const file = statePath()
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(state, null, 2) + '\n', 'utf8')
  stateCache = { mtimeMs: -1, size: -1, state }
}

/* ------------------------------------------------------------------ */
/* small helpers                                                       */
/* ------------------------------------------------------------------ */

let ctxRef
const recentErrors = []

function warn(ctx, message) {
  const text = String(message)
  recentErrors.push(text)
  if (recentErrors.length > 40) recentErrors.shift()
  const logger = ctx && ctx.logger
  if (logger && typeof logger.warn === 'function') logger.warn(`${LABEL} ${text}`)
  else console.warn(`${LABEL} ${text}`)
}

function canonicalPath(value) {
  if (typeof value !== 'string' || !value) return ''
  let out = value
  try {
    out = realpathSync.native(value)
  } catch {
    /* keep the raw value; it may be a path that does not exist yet */
  }
  out = out.replace(/[\\/]+$/, '')
  return process.platform === 'win32' ? out.toLowerCase() : out
}

function directoryContains(base, target) {
  if (!base || !target) return false
  if (base === target) return true
  return target.startsWith(base.endsWith(sep) ? base : base + sep)
}

/* ------------------------------------------------------------------ */
/* workspaces (group source)                                           */
/* ------------------------------------------------------------------ */

let workspaceCache = { at: 0, list: [], byPath: new Map() }

function readWorkspaces(ctx) {
  const registry = ctx.get('workspaceRegistry')
  if (!registry || typeof registry.list !== 'function') return []
  let listed
  try {
    listed = registry.list()
  } catch {
    return []
  }
  if (!Array.isArray(listed)) return []
  const list = []
  for (const workspace of listed) {
    if (!workspace) continue
    const id = String(workspace.id)
    const path = typeof workspace.path === 'string' ? workspace.path : ''
    list.push({ id, path, title: typeof workspace.title === 'string' && workspace.title ? workspace.title : path })
  }
  return list
}

function workspaceSnapshot(ctx) {
  const now = Date.now()
  if (now - workspaceCache.at < 1500) return workspaceCache
  const list = readWorkspaces(ctx)
  const byPath = new Map()
  for (const workspace of list) {
    const key = canonicalPath(workspace.path)
    if (key) byPath.set(key, workspace)
  }
  workspaceCache = { at: now, list, byPath }
  return workspaceCache
}

function workspaceTitle(ctx, id) {
  const found = workspaceSnapshot(ctx).list.find((workspace) => workspace.id === id)
  return found ? found.title : ''
}

function denyReason(ctx, entry, workspaceId, toolName, packageName) {
  const allowed = entry.workspaces
    .map((id) => workspaceTitle(ctx, id))
    .filter(Boolean)
    .map((title) => `「${title}」`)
    .join('、')
  const current = workspaceId ? workspaceTitle(ctx, workspaceId) : ''
  const where = current ? `当前工作区「${current}」` : '当前会话'
  return `插件分组：工具 ${toolName} 属于插件 ${packageName}，该插件仅在${allowed || '（未选择工作区）'}启用；${where}不在允许范围内，调用被拒绝。`
}

function cwdOf(ctx, agent) {
  let session
  try {
    session = ctx.get('sessions')?.get?.(agent.id)
  } catch {
    session = undefined
  }
  if (session) {
    const workingDirectory = ctx.get('workingDirectory')
    if (workingDirectory && typeof workingDirectory.get === 'function') {
      try {
        const cwd = workingDirectory.get(session)
        if (typeof cwd === 'string' && cwd) return cwd
      } catch {
        /* fall through to the session header */
      }
    }
    if (session.header && typeof session.header.cwd === 'string' && session.header.cwd) return session.header.cwd
  }
  return ''
}

function workspaceIdOf(ctx, agent) {
  const cwd = canonicalPath(cwdOf(ctx, agent))
  if (!cwd) return undefined
  const snapshot = workspaceSnapshot(ctx)
  const exact = snapshot.byPath.get(cwd)
  if (exact) return exact.id
  let best
  for (const workspace of snapshot.list) {
    const base = canonicalPath(workspace.path)
    if (!directoryContains(base, cwd)) continue
    if (!best || base.length > canonicalPath(best.path).length) best = workspace
  }
  return best ? best.id : undefined
}

/* ------------------------------------------------------------------ */
/* tool names + evaluation                                             */
/* ------------------------------------------------------------------ */

let toolCache = { at: 0, names: [] }

function readToolNames(ctx) {
  const names = new Set()
  try {
    const definitions = ctx.tools.definitions()
    if (Array.isArray(definitions)) {
      for (const definition of definitions) {
        if (definition && typeof definition.name === 'string' && definition.name) names.add(definition.name)
      }
    }
  } catch {
    /* the layer view below is the fallback */
  }
  if (names.size === 0) {
    try {
      const layers = ctx.tools.layers
      const globalLayer = layers && layers.global
      const bag = globalLayer && (globalLayer.tools || globalLayer)
      if (bag) {
        if (typeof bag.keys === 'function') {
          for (const key of bag.keys()) if (typeof key === 'string') names.add(key)
        } else if (typeof bag === 'object') {
          for (const key of Object.keys(bag)) names.add(key)
        }
      }
    } catch {
      /* no layer view available */
    }
  }
  return [...names]
}

function liveToolNames(ctx) {
  const now = Date.now()
  if (now - toolCache.at < 2000) return toolCache.names
  const names = readToolNames(ctx)
  toolCache = { at: now, names }
  return names
}

function suggestPrefix(packageName) {
  const base = packageName.slice(packageName.lastIndexOf('/') + 1)
  const trimmed = base.replace(/^dsh[-_]/, '')
  const slug = trimmed.replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase()
  return slug ? `${slug}_` : ''
}

/**
 * A tool belongs to a plugin entry when it is named explicitly or matches one
 * of the entry prefixes. Matching works on the *called* name, so it also
 * covers tools a preset registers into the agent scope (e.g. dsh-ops under
 * the PTC presets), which never appear in the global tool layer.
 */
function matchesEntry(entry, name) {
  if (!entry || typeof name !== 'string') return false
  if (entry.tools.includes(name)) return true
  for (const prefix of entry.prefixes) {
    if (prefix && name.startsWith(prefix)) return true
  }
  return false
}

/** Tool names visible in the global layer — the only names `restrict()` accepts. */
function restrictableToolNames(ctx) {
  return new Set(liveToolNames(ctx))
}

/** Tool names visible to any live agent (global + preset-scoped). */
function allToolNames(ctx) {
  const names = new Set(liveToolNames(ctx))
  let agents = []
  try {
    const listing = ctx.get('agents')
    if (listing && typeof listing.list === 'function') agents = listing.list()
  } catch {
    agents = []
  }
  for (const agent of agents) {
    if (!agent || !agent.ctx) continue
    try {
      const definitions = agent.ctx.tools.definitions()
      if (!Array.isArray(definitions)) continue
      for (const definition of definitions) {
        if (definition && typeof definition.name === 'string' && definition.name) names.add(definition.name)
      }
    } catch {
      /* the agent may already be disposed */
    }
  }
  return names
}

/**
 * Plugins that are scoped and not allowed in this agent's workspace.
 * Returns the plugin entries; ownership of a tool is decided per call by
 * `matchesEntry`, because the runtime exposes no tool→plugin metadata.
 */
function blockedPlugins(ctx, agent) {
  const state = currentState()
  const workspaceId = workspaceIdOf(ctx, agent)
  const blocked = []
  for (const packageName of Object.keys(state.plugins)) {
    const entry = state.plugins[packageName]
    if (!entry || entry.mode !== 'scoped') continue
    if (workspaceId !== undefined) {
      if (entry.workspaces.includes(workspaceId)) continue
    } else if (state.defaultMode === 'allow') {
      continue
    }
    blocked.push({ packageName, entry })
  }
  return { workspaceId, blocked }
}

function applyAgent(ctx, agent) {
  if (!agent || typeof agent.id !== 'string') return
  let result
  try {
    result = blockedPlugins(ctx, agent)
  } catch {
    return
  }
  if (result.blocked.length === 0) return
  const known = restrictableToolNames(ctx)
  const names = []
  for (const name of known) {
    if (names.includes(name)) continue
    for (const { entry } of result.blocked) {
      if (matchesEntry(entry, name)) {
        names.push(name)
        break
      }
    }
  }
  if (names.length === 0) return
  const scope = agent.ctx
  if (!scope || !scope.tools || typeof scope.tools.restrict !== 'function') return
  try {
    scope.effect(() => {
      const dispose = scope.tools.restrict({ deny: names })
      return () => {
        try {
          dispose && dispose()
        } catch {
          /* the agent is already gone */
        }
      }
    })
  } catch (err) {
    warn(ctx, `cannot restrict agent ${agent.id}: ${err && err.message ? err.message : err}`)
  }
}

let reapplyTimer

function scheduleReapply(ctx) {
  clearTimeout(reapplyTimer)
  reapplyTimer = setTimeout(() => {
    reapplyAll(ctx)
  }, 600)
  if (reapplyTimer.unref) reapplyTimer.unref()
}

function reapplyAll(ctx) {
  let agents = []
  try {
    const listing = ctx.get('agents')
    if (listing && typeof listing.list === 'function') agents = listing.list()
  } catch {
    agents = []
  }
  for (const agent of agents) applyAgent(ctx, agent)
}

/* ------------------------------------------------------------------ */
/* plugin inventory (what the panel shows)                             */
/* ------------------------------------------------------------------ */

/** Tool names seen in real calls, so the panel can list preset/dynamic tools. */
const observedTools = new Map()

function noteObserved(packageName, toolName) {
  let set = observedTools.get(packageName)
  if (!set) {
    set = new Set()
    observedTools.set(packageName, set)
  }
  if (set.size < 200) set.add(toolName)
}

function learnObserved(toolName) {
  let state
  try {
    state = currentState()
  } catch {
    return
  }
  for (const packageName of Object.keys(state.plugins)) {
    const entry = state.plugins[packageName]
    if (!entry || entry.mode !== 'scoped') continue
    if (matchesEntry(entry, toolName)) noteObserved(packageName, toolName)
  }
}

let pluginCache = { at: 0, list: [] }

function fallbackPlugins(ctx) {
  const loader = ctx.get('loader')
  if (!loader || typeof loader.entries !== 'function') return []
  let entries
  try {
    entries = loader.entries()
  } catch {
    return []
  }
  if (!Array.isArray(entries)) return []
  const out = []
  for (const entry of entries) {
    const packageName = entry && (entry.name || entry.moduleName || entry.id)
    if (!packageName) continue
    out.push({
      name: String(packageName),
      version: '',
      enabled: entry.enabled !== false,
      official: false,
      rows: [],
    })
  }
  return out
}

async function readPlugins(ctx) {
  const now = Date.now()
  if (now - pluginCache.at < 15000 && pluginCache.list.length > 0) return pluginCache.list
  let list = []
  try {
    const manager = ctx.get('pluginManager')
    if (manager && typeof manager.listBundles === 'function') {
      const bundles = await manager.listBundles()
      if (Array.isArray(bundles)) {
        for (const bundle of bundles) {
          if (!bundle || typeof bundle.name !== 'string') continue
          if (bundle.installed === false || bundle.availability === 'missing') continue
          list.push({
            name: bundle.name,
            version: typeof bundle.version === 'string' ? bundle.version : '',
            enabled: bundle.enabled !== false,
            official: bundle.official === true,
            rows: (Array.isArray(bundle.rows) ? bundle.rows : [])
              .filter((row) => row && typeof row.rowId === 'string')
              .map((row) => ({
                rowId: row.rowId,
                moduleName: typeof row.moduleName === 'string' ? row.moduleName : '',
                title: row.meta && typeof row.meta.title === 'string' ? row.meta.title : '',
              })),
          })
        }
      }
    }
  } catch (err) {
    warn(ctx, `pluginManager.listBundles failed: ${err && err.message ? err.message : err}`)
  }
  if (list.length === 0) list = fallbackPlugins(ctx)
  pluginCache = { at: now, list }
  return list
}

function decoratePlugins(ctx, list) {
  const state = currentState()
  const live = allToolNames(ctx)
  const out = []
  for (const plugin of list) {
    const entry = state.plugins[plugin.name]
    const suggested = suggestPrefix(plugin.name)
    const prefixes = entry && entry.prefixes.length > 0 ? entry.prefixes : suggested ? [suggested] : []
    const explicit = entry ? entry.tools : []
    const detected = new Set()
    for (const tool of live) {
      if (explicit.includes(tool)) {
        detected.add(tool)
        continue
      }
      for (const prefix of prefixes) {
        if (prefix && tool.startsWith(prefix)) {
          detected.add(tool)
          break
        }
      }
    }
    const seen = observedTools.get(plugin.name)
    if (seen) {
      for (const tool of seen) detected.add(tool)
    }
    out.push({
      ...plugin,
      configured: Boolean(entry),
      mode: entry ? entry.mode : 'global',
      workspaces: entry ? entry.workspaces : [],
      tools: entry ? entry.tools : [],
      prefixes: entry ? entry.prefixes : [],
      suggestedPrefix: suggested,
      detectedTools: [...detected],
    })
  }
  out.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1
    return a.name.localeCompare(b.name)
  })
  return out
}

/* ------------------------------------------------------------------ */
/* HTTP route (client RPC)                                             */
/* ------------------------------------------------------------------ */

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(body)
}

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 1_000_000) {
        rejectPromise(new Error('request body is too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim()
      if (!text) {
        resolvePromise({})
        return
      }
      try {
        resolvePromise(JSON.parse(text))
      } catch (err) {
        rejectPromise(err)
      }
    })
    req.on('error', (err) => rejectPromise(err))
  })
}

async function handleRoute(ctx, req, res) {
  let path
  try {
    path = new URL(req.url || '/', 'http://127.0.0.1').pathname
  } catch {
    sendJson(res, 400, { error: 'invalid url' })
    return true
  }
  if (!path.startsWith(ROUTE_PREFIX)) return true
  const action = path.slice(ROUTE_PREFIX.length) || '/'

  if (action === '/api/state' && req.method === 'GET') {
    let plugins = []
    try {
      plugins = decoratePlugins(ctx, await readPlugins(ctx))
    } catch (err) {
      warn(ctx, `plugin snapshot failed: ${err && err.message ? err.message : err}`)
    }
    sendJson(res, 200, {
      defaultMode: currentState().defaultMode,
      state: currentState(),
      workspaces: workspaceSnapshot(ctx).list,
      plugins,
    })
    return true
  }

  if (action === '/api/state' && req.method === 'POST') {
    let body
    try {
      body = await readJsonBody(req)
    } catch (err) {
      sendJson(res, 400, { error: err && err.message ? err.message : 'invalid body' })
      return true
    }
    const state = normalizeState(body && body.state ? body.state : body)
    try {
      writeState(state)
    } catch (err) {
      sendJson(res, 500, { error: `cannot write state: ${err && err.message ? err.message : err}` })
      return true
    }
    workspaceCache = { at: 0, list: [], byPath: new Map() }
    toolCache = { at: 0, names: [] }
    reapplyAll(ctx)
    sendJson(res, 200, { ok: true, state })
    return true
  }

  if (action === '/api/reload' && req.method === 'POST') {
    stateCache = { mtimeMs: -1, size: -1, state: DEFAULT_STATE }
    workspaceCache = { at: 0, list: [], byPath: new Map() }
    toolCache = { at: 0, names: [] }
    reapplyAll(ctx)
    sendJson(res, 200, { ok: true })
    return true
  }

  if (action === '/api/debug' && req.method === 'GET') {
    const globalNames = liveToolNames(ctx)
    let agents = []
    try {
      const listing = ctx.get('agents')
      if (listing && typeof listing.list === 'function') agents = listing.list()
    } catch (err) {
      agents = []
      warn(ctx, `agents.list failed: ${err && err.message ? err.message : err}`)
    }
    const reports = agents.slice(0, 8).map((agent) => {
      const report = { id: agent && agent.id, hasCtx: Boolean(agent && agent.ctx), names: [], error: '', trace: null }
      try {
        const definitions = agent.ctx.tools.definitions()
        report.names = (Array.isArray(definitions) ? definitions : []).map((definition) => definition.name).slice(0, 40)
      } catch (err) {
        report.error = err && err.message ? err.message : String(err)
      }
      try {
        const result = blockedPlugins(ctx, agent)
        report.trace = {
          workspaceId: result.workspaceId,
          blocked: result.blocked.map((item) => item.packageName),
        }
      } catch (err) {
        report.trace = { error: err && err.message ? err.message : String(err) }
      }
      return report
    })
    sendJson(res, 200, { globalNames, agentCount: agents.length, agents: reports, errors: recentErrors.slice(-5) })
    return true
  }

  sendJson(res, 404, { error: 'not found' })
  return true
}

/* ------------------------------------------------------------------ */
/* plugin entry                                                        */
/* ------------------------------------------------------------------ */

export const apply = (ctx) => {
  ctxRef = ctx
  stateCache = { mtimeMs: -1, size: -1, state: DEFAULT_STATE }
  workspaceCache = { at: 0, list: [], byPath: new Map() }
  toolCache = { at: 0, names: [] }
  pluginCache = { at: 0, list: [] }

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: ROUTE_PREFIX,
        handler: (req, res) => handleRoute(ctx, req, res),
      }),
    'dsh-plugin-groups: http route',
  )

  ctx.on('agent/created', (agent) => {
    try {
      applyAgent(ctx, agent)
    } catch (err) {
      warn(ctx, `agent/created failed: ${err && err.message ? err.message : err}`)
    }
  })

  ctx.on('tools/change', () => {
    toolCache = { at: 0, names: [] }
    scheduleReapply(ctx)
  })

  ctx.on('tools/pre-execute', async (exec, next) => {
    const agent = exec && exec.agent
    if (!agent || typeof agent.id !== 'string') return next()
    let result
    try {
      result = blockedPlugins(ctx, agent)
    } catch {
      return next()
    }
    learnObserved(exec.name)
    const hit = result.blocked.find(({ entry }) => matchesEntry(entry, exec.name))
    if (!hit) return next()
    return {
      kind: 'deny',
      reason: denyReason(ctx, hit.entry, result.workspaceId, exec.name, hit.packageName),
    }
  })

  ctx.effect(
    () =>
      ctx.tools.guard((exec) => {
        const agent = exec && exec.agent
        if (!agent || typeof agent.id !== 'string') return undefined
        let result
        try {
          result = blockedPlugins(ctx, agent)
        } catch {
          return undefined
        }
        const hit = result.blocked.find(({ entry }) => matchesEntry(entry, exec.name))
        if (!hit) return undefined
        noteObserved(hit.packageName, exec.name)
        return { reason: denyReason(ctx, hit.entry, result.workspaceId, exec.name, hit.packageName) }
      }),
    'dsh-plugin-groups: tool guard',
  )

  ctx.effect(() => () => clearTimeout(reapplyTimer), 'dsh-plugin-groups: reapply timer')

  reapplyAll(ctx)
}
