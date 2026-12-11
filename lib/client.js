/**
 * dsh-plugin-groups — client half.
 *
 * Registers a panel icon in the left sidebar ("Global panel icons") and the
 * matching page in the `main` slot. The page edits per-workspace plugin
 * scoping and talks to the host half over a same-origin route.
 */

window.__ModuleLoader__.load({
  id: 'dsh-plugin-group classification',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-plugin-group classification'
    const PANEL_ID = 'plugin-group classification'
    const API = '/plugin-group classification/api'

    /* ------------------------------------------------------------ */
    /* i18n                                                          */
    /* ------------------------------------------------------------ */

    const dictionaries = {
      zh: {
        'panel.title': '插件分组',
        'panel.subtitle': '插件仍然全局加载；分组只决定各工作区会话能使用哪些工具。标记为「全局」的插件与未使用分组时完全一致。',
        'panel.save': '保存',
        'panel.saving': '保存中…',
        'panel.saved': '已保存，之后新建的会话立即生效。',
        'panel.reload': '刷新',
        'panel.loading': '读取中…',
        'panel.loadError': '读取插件列表失败',
        'panel.saveError': '保存失败',
        'panel.retry': '重试',
        'panel.ungrouped.title': '未归入任何工作区的会话',
        'panel.ungrouped.hint': '会话所在目录不属于任何 DSH 工作区时，采用下面的策略。',
        'panel.ungrouped.deny': '隐藏「按工作区」插件的工具',
        'panel.ungrouped.allow': '允许所有插件的工具',
        'panel.workspaces.title': '工作区（分组）',
        'panel.workspaces.empty': '还没有 DSH 工作区。先在左侧工作区列表里添加项目目录，再回来配置分组。',
        'panel.workspaces.hint': '分组直接复用 DSH 工作区：会话按工作目录自动归组，无需重复维护。',
        'panel.plugins.title': '插件',
        'panel.plugins.search': '搜索插件…',
        'panel.plugins.empty': '没有匹配的插件。',
        'panel.plugins.none': '没有读取到已安装插件。',
        'panel.mode.global': '全局',
        'panel.mode.scoped': '按工作区',
        'panel.mode.globalHint': '所有工作区都可用，与未使用分组时完全一致。',
        'panel.mode.scopedHint': '只在勾选的工作区里可用；其他工作区中调用该插件的工具会被拒绝（少数由预设动态注册的工具可能仍出现在模型上下文里，但无法调用）。',
        'panel.scoped.none': '未勾选工作区：该插件的工具将在所有工作区被隐藏（相当于停用）。',
        'panel.scoped.some': '已选 {n} 个工作区',
        'panel.selectAll': '全选',
        'panel.clear': '清空',
        'panel.tools.title': '工具',
        'panel.tools.detected': '自动识别',
        'panel.tools.prefixes': '工具前缀（逗号分隔）',
        'panel.tools.prefixesPlaceholder': '例如 ops_',
        'panel.tools.extra': '额外工具名（逗号分隔）',
        'panel.tools.extraPlaceholder': '例如 ops_bash, ops_glob',
        'panel.tools.count': '当前将隐藏 {n} 个工具',
        'panel.tools.none': '没有识别到工具。可填写前缀或完整工具名。',
        'panel.status.enabled': '已启用',
        'panel.status.disabled': '已停用',
        'panel.footnote': '插件文件不会因为分组而卸载：被隔离的只是工具调用。插件自身的面板、悬浮组件和后台服务仍保持全局运行。',
        'panel.filtered': '已按「{q}」过滤',
      },
      en: {
        'panel.title': 'Plugin groups',
        'panel.subtitle': 'Plugins stay loaded globally; groups only decide which tools a workspace session may use. Plugins marked "Global" behave exactly as before.',
        'panel.save': 'Save',
        'panel.saving': 'Saving…',
        'panel.saved': 'Saved. Applies to sessions created afterwards.',
        'panel.reload': 'Reload',
        'panel.loading': 'Loading…',
        'panel.loadError': 'Cannot load the plugin list',
        'panel.saveError': 'Save failed',
        'panel.retry': 'Retry',
        'panel.ungrouped.title': 'Sessions outside every workspace',
        'panel.ungrouped.hint': 'Policy when a session runs in a directory that belongs to no DSH workspace.',
        'panel.ungrouped.deny': 'Hide tools of workspace-scoped plugins',
        'panel.ungrouped.allow': 'Allow every plugin tool',
        'panel.workspaces.title': 'Workspaces (groups)',
        'panel.workspaces.empty': 'No DSH workspace yet. Add a project directory in the workspace list first.',
        'panel.workspaces.hint': 'Groups reuse DSH workspaces: sessions join by working directory.',
        'panel.plugins.title': 'Plugins',
        'panel.plugins.search': 'Search plugins…',
        'panel.plugins.empty': 'No matching plugin.',
        'panel.plugins.none': 'No installed plugin found.',
        'panel.mode.global': 'Global',
        'panel.mode.scoped': 'Per workspace',
        'panel.mode.globalHint': 'Available everywhere, exactly like before grouping.',
        'panel.mode.scopedHint': 'Only in the checked workspaces. Elsewhere calls to this plugin’s tools are rejected (a few preset-registered tools may still appear in the model context, but cannot run).',
        'panel.scoped.none': 'No workspace checked: the plugin’s tools are hidden everywhere (effectively disabled).',
        'panel.scoped.some': '{n} workspace(s) selected',
        'panel.selectAll': 'All',
        'panel.clear': 'None',
        'panel.tools.title': 'Tools',
        'panel.tools.detected': 'auto',
        'panel.tools.prefixes': 'Tool prefixes (comma separated)',
        'panel.tools.prefixesPlaceholder': 'e.g. ops_',
        'panel.tools.extra': 'Extra tool names (comma separated)',
        'panel.tools.extraPlaceholder': 'e.g. ops_bash, ops_glob',
        'panel.tools.count': '{n} tool(s) currently hidden',
        'panel.tools.none': 'No tool detected. Provide a prefix or full tool name.',
        'panel.status.enabled': 'Enabled',
        'panel.status.disabled': 'Disabled',
        'panel.footnote': 'Plugins are never unloaded by a group: only tool calls are isolated. Plugin panels, floating widgets and background services keep running globally.',
        'panel.filtered': 'Filtered by “{q}”',
      },
    }

    /* ------------------------------------------------------------ */
    /* styles                                                        */
    /* ------------------------------------------------------------ */

    const C = {
      bg: 'var(--dsw-alias-bg-layer-1)',
      card: 'var(--dsw-alias-bg-layer-2)',
      border: 'var(--dsw-alias-border-l1)',
      borderStrong: 'var(--dsw-alias-border-l2)',
      text: 'var(--dsw-alias-label-primary)',
      muted: 'var(--dsw-alias-label-secondary)',
      accent: 'var(--dsw-alias-brand-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      warn: 'var(--dsw-alias-state-warn-primary)',
      success: 'var(--dsw-alias-state-success-primary)',
    }

    const inputStyle = {
      boxSizing: 'border-box',
      width: '100%',
      minWidth: 0,
      padding: '6px 10px',
      borderRadius: 8,
      border: `1px solid ${C.border}`,
      background: C.bg,
      color: C.text,
      font: 'inherit',
      fontSize: 13,
      outline: 'none',
    }

    const buttonStyle = {
      appearance: 'none',
      border: `1px solid ${C.border}`,
      background: 'transparent',
      color: C.text,
      font: 'inherit',
      fontSize: 13,
      padding: '6px 12px',
      borderRadius: 8,
      cursor: 'pointer',
    }

    function primaryButton(disabled) {
      return {
        ...buttonStyle,
        border: `1px solid ${C.accent}`,
        background: C.accent,
        color: '#fff',
        opacity: disabled ? 0.45 : 1,
        cursor: disabled ? 'default' : 'pointer',
      }
    }

    function cardStyle() {
      return {
        boxSizing: 'border-box',
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: 12,
        padding: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        minWidth: 0,
      }
    }

    function sectionTitle(text, extra) {
      return h(
        'div',
        { style: { display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 } },
        h('h3', { style: { margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: 0.2 } }, text),
        extra ? h('span', { style: { fontSize: 12, color: C.muted } }, extra) : null,
      )
    }

    function chip(text, tone) {
      const color = tone || C.muted
      return h(
        'span',
        {
          key: text,
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            padding: '2px 8px',
            borderRadius: 999,
            border: `1px solid ${C.border}`,
            background: C.bg,
            color,
            fontSize: 12,
            lineHeight: '18px',
            whiteSpace: 'nowrap',
          },
        },
        text,
      )
    }

    /* ------------------------------------------------------------ */
    /* csv input (commits on blur / Enter)                           */
    /* ------------------------------------------------------------ */

    function CsvInput({ value, placeholder, onChange }) {
      const [text, setText] = useState(value.join(', '))
      const focused = useRef(false)
      useEffect(() => {
        if (!focused.current) setText(value.join(', '))
      }, [value])
      const commit = useCallback(
        (raw) => {
          const parts = []
          const seen = new Set()
          for (const piece of raw.split(',')) {
            const item = piece.trim()
            if (!item || seen.has(item)) continue
            seen.add(item)
            parts.push(item)
          }
          onChange(parts)
        },
        [onChange],
      )
      return h('input', {
        type: 'text',
        value: text,
        placeholder,
        style: inputStyle,
        onFocus: () => {
          focused.current = true
        },
        onChange: (event) => setText(event.target.value),
        onBlur: (event) => {
          focused.current = false
          commit(event.target.value)
          setText(value.join(', '))
        },
        onKeyDown: (event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        },
      })
    }

    /* ------------------------------------------------------------ */
    /* serialize / load                                              */
    /* ------------------------------------------------------------ */

    function serialize(draft) {
      const plugins = {}
      for (const [packageName, entry] of Object.entries(draft.plugins)) {
        if (
          entry.mode === 'global' &&
          !entry.configured &&
          entry.tools.length === 0 &&
          entry.workspaces.length === 0 &&
          entry.prefixes.length === 0
        ) {
          continue
        }
        plugins[packageName] = {
          mode: entry.mode,
          workspaces: entry.workspaces,
          tools: entry.tools,
          prefixes: entry.prefixes,
        }
      }
      return { defaultMode: draft.defaultMode, plugins }
    }

    async function readState() {
      const response = await fetch(`${API}/state`, { headers: { accept: 'application/json' } })
      const text = await response.text()
      let payload
      try {
        payload = text ? JSON.parse(text) : null
      } catch {
        payload = null
      }
      if (!response.ok) {
        throw new Error((payload && payload.error) || `HTTP ${response.status}`)
      }
      return payload || {}
    }

    /* ------------------------------------------------------------ */
    /* components                                                    */
    /* ------------------------------------------------------------ */

    function Glyph({ size }) {
      const box = typeof size === 'number' && size > 0 ? size : 20
      return h(
        'span',
        {
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: box,
            height: box,
          },
        },
        h(
          'svg',
          {
            width: box,
            height: box,
            viewBox: '0 0 20 20',
            fill: 'none',
            'aria-hidden': 'true',
            focusable: 'false',
          },
          h('rect', { x: 2.2, y: 2.6, width: 7.4, height: 6.2, rx: 2, stroke: 'currentColor', strokeWidth: 1.4 }),
          h('rect', { x: 10.4, y: 2.6, width: 7.4, height: 6.2, rx: 2, stroke: 'currentColor', strokeWidth: 1.4 }),
          h('rect', { x: 2.2, y: 11.2, width: 7.4, height: 6.2, rx: 2, stroke: 'currentColor', strokeWidth: 1.4 }),
          h('rect', { x: 10.4, y: 11.2, width: 7.4, height: 6.2, rx: 2, stroke: 'currentColor', strokeWidth: 1.4, fill: 'currentColor', fillOpacity: 0.25 }),
        ),
      )
    }

    function ModeSwitcher({ t, value, onChange }) {
      const options = [
        { id: 'global', label: t('panel.mode.global') },
        { id: 'scoped', label: t('panel.mode.scoped') },
      ]
      return h(
        'div',
        {
          role: 'group',
          style: {
            display: 'inline-flex',
            border: `1px solid ${C.border}`,
            borderRadius: 8,
            overflow: 'hidden',
            alignSelf: 'flex-start',
          },
        },
        options.map((option, index) =>
          h(
            'button',
            {
              key: option.id,
              type: 'button',
              'aria-pressed': option.id === value,
              onClick: () => onChange(option.id),
              style: {
                appearance: 'none',
                border: 'none',
                borderLeft: index === 0 ? 'none' : `1px solid ${C.border}`,
                background: option.id === value ? C.bg : 'transparent',
                color: option.id === value ? C.text : C.muted,
                fontWeight: option.id === value ? 600 : 400,
                font: 'inherit',
                fontSize: 13,
                padding: '5px 12px',
                cursor: 'pointer',
              },
            },
            option.label,
          ),
        ),
      )
    }

    function WorkspaceChecks({ t, plugin, workspaces, onChange }) {
      if (workspaces.length === 0) {
        return h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.workspaces.empty'))
      }
      const selected = new Set(plugin.workspaces)
      return h(
        'div',
        { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 } },
        workspaces.map((workspace) =>
          h(
            'label',
            {
              key: workspace.id,
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 8px',
                borderRadius: 8,
                background: C.bg,
                border: `1px solid ${selected.has(workspace.id) ? C.accent : C.border}`,
                cursor: 'pointer',
                minWidth: 0,
                fontSize: 13,
              },
            },
            h('input', {
              type: 'checkbox',
              checked: selected.has(workspace.id),
              onChange: (event) => {
                const next = new Set(plugin.workspaces)
                if (event.target.checked) next.add(workspace.id)
                else next.delete(workspace.id)
                onChange([...next])
              },
              style: { accentColor: C.accent, flex: 'none' },
            }),
            h(
              'span',
              { style: { display: 'flex', flexDirection: 'column', minWidth: 0 } },
              h('span', { style: { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, workspace.title || workspace.path),
              workspace.title && workspace.title !== workspace.path
                ? h(
                    'span',
                    {
                      style: {
                        fontSize: 11,
                        color: C.muted,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        direction: 'rtl',
                        textAlign: 'left',
                      },
                    },
                    workspace.path,
                  )
                : null,
            ),
          ),
        ),
      )
    }

    function ToolSummary({ t, plugin }) {
      const tools = useMemo(() => {
        const set = new Set(plugin.tools || [])
        for (const tool of plugin.detectedTools || []) set.add(tool)
        return [...set].sort()
      }, [plugin.tools, plugin.detectedTools])
      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { fontSize: 12, color: C.muted } }, t('panel.tools.title')),
          tools.length > 0 ? chip(t('panel.tools.count').replace('{n}', String(tools.length)), C.warn) : null,
        ),
        tools.length > 0
          ? h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
              tools.map((tool) =>
                chip(
                  (plugin.detectedTools || []).includes(tool) ? `${tool}` : tool,
                  (plugin.detectedTools || []).includes(tool) ? C.text : C.muted,
                ),
              ),
            )
          : h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.tools.none')),
      )
    }

    function PluginCard({ t, plugin, entry: rawEntry, workspaces, onPatch }) {
      const entry = rawEntry || { mode: 'global', workspaces: [], tools: [], prefixes: [], configured: false }
      const scoped = entry.mode === 'scoped'
      const hiddenCount = useMemo(() => {
        const set = new Set(entry.tools || [])
        for (const tool of plugin.detectedTools || []) set.add(tool)
        return set.size
      }, [entry.tools, plugin.detectedTools])

      return h(
        'div',
        { style: cardStyle() },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' } },
          h('span', { style: { fontWeight: 600, fontSize: 13.5, wordBreak: 'break-all' } }, plugin.name),
          plugin.version ? chip(`v${plugin.version}`) : null,
          chip(t(plugin.enabled ? 'panel.status.enabled' : 'panel.status.disabled'), plugin.enabled ? C.success : C.muted),
        ),
        h(ModeSwitcher, {
          t,
          value: entry.mode,
          onChange: (mode) => {
            const patch = { mode }
            if (mode === 'scoped' && (!entry.prefixes || entry.prefixes.length === 0) && plugin.suggestedPrefix) {
              patch.prefixes = [plugin.suggestedPrefix]
            }
            onPatch(patch)
          },
        }),
        scoped
          ? h(
              'div',
              { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
              h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.mode.scopedHint')),
              h(
                'div',
                { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                h(
                  'span',
                  { style: { fontSize: 12, color: C.muted } },
                  entry.workspaces.length > 0
                    ? t('panel.scoped.some').replace('{n}', String(entry.workspaces.length))
                    : '',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => onPatch({ workspaces: workspaces.map((workspace) => workspace.id) }),
                    style: { ...buttonStyle, fontSize: 12, padding: '3px 8px' },
                  },
                  t('panel.selectAll'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    onClick: () => onPatch({ workspaces: [] }),
                    style: { ...buttonStyle, fontSize: 12, padding: '3px 8px' },
                  },
                  t('panel.clear'),
                ),
              ),
              h(WorkspaceChecks, {
                t,
                plugin: entry,
                workspaces,
                onChange: (next) => onPatch({ workspaces: next }),
              }),
              entry.workspaces.length === 0
                ? h('div', { style: { fontSize: 12, color: C.warn } }, t('panel.scoped.none'))
                : null,
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                h('span', { style: { fontSize: 12, color: C.muted } }, t('panel.tools.prefixes')),
                h(CsvInput, {
                  value: entry.prefixes,
                  placeholder: t('panel.tools.prefixesPlaceholder'),
                  onChange: (next) => onPatch({ prefixes: next }),
                }),
              ),
              h(
                'div',
                { style: { display: 'flex', flexDirection: 'column', gap: 4 } },
                h('span', { style: { fontSize: 12, color: C.muted } }, t('panel.tools.extra')),
                h(CsvInput, {
                  value: entry.tools,
                  placeholder: t('panel.tools.extraPlaceholder'),
                  onChange: (next) => onPatch({ tools: next }),
                }),
              ),
              h(ToolSummary, { t, plugin: { ...plugin, tools: entry.tools } }),
              hiddenCount === 0
                ? h('div', { style: { fontSize: 12, color: C.warn } }, t('panel.tools.none'))
                : null,
            )
          : h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.mode.globalHint')),
      )
    }

    /* ------------------------------------------------------------ */
    /* panel                                                         */
    /* ------------------------------------------------------------ */

    function Panel({ t }) {
      const [data, setData] = useState(null)
      const [draft, setDraft] = useState(null)
      const [initialJson, setInitialJson] = useState('')
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [saveError, setSaveError] = useState('')
      const [saving, setSaving] = useState(false)
      const [toast, setToast] = useState('')
      const [query, setQuery] = useState('')

      const load = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const payload = await readState()
          const plugins = {}
          for (const plugin of payload.plugins || []) {
            plugins[plugin.name] = {
              mode: plugin.mode || 'global',
              workspaces: Array.isArray(plugin.workspaces) ? plugin.workspaces.slice() : [],
              tools: Array.isArray(plugin.tools) ? plugin.tools.slice() : [],
              prefixes: Array.isArray(plugin.prefixes) ? plugin.prefixes.slice() : [],
              configured: plugin.configured === true,
            }
          }
          const next = { defaultMode: payload.defaultMode === 'allow' ? 'allow' : 'deny', plugins }
          setData({
            workspaces: payload.workspaces || [],
            plugins: payload.plugins || [],
          })
          setDraft(next)
          setInitialJson(JSON.stringify(serialize(next)))
        } catch (err) {
          setError(String((err && err.message) || err))
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => {
        load()
      }, [load])

      useEffect(() => {
        if (!toast) return undefined
        const timer = setTimeout(() => setToast(''), 2600)
        return () => clearTimeout(timer)
      }, [toast])

      const dirty = Boolean(draft) && JSON.stringify(serialize(draft)) !== initialJson

      const patch = useCallback((packageName, changes) => {
        setDraft((current) => {
          if (!current) return current
          const previous = current.plugins[packageName]
          if (!previous) return current
          return {
            ...current,
            plugins: { ...current.plugins, [packageName]: { ...previous, ...changes } },
          }
        })
      }, [])

      const setDefaultMode = useCallback((mode) => {
        setDraft((current) => (current ? { ...current, defaultMode: mode } : current))
      }, [])

      const save = useCallback(async () => {
        if (!draft || saving) return
        setSaving(true)
        setSaveError('')
        try {
          const state = serialize(draft)
          const response = await fetch(`${API}/state`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ state }),
          })
          const text = await response.text()
          let payload = null
          try {
            payload = text ? JSON.parse(text) : null
          } catch {
            payload = null
          }
          if (!response.ok) throw new Error((payload && payload.error) || `HTTP ${response.status}`)
          setInitialJson(JSON.stringify(state))
          setToast(t('panel.saved'))
          await load()
        } catch (err) {
          setSaveError(String((err && err.message) || err))
        } finally {
          setSaving(false)
        }
      }, [draft, saving, load, t])

      const workspaces = data ? data.workspaces : []

      const filtered = useMemo(() => {
        if (!data) return []
        const needle = query.trim().toLowerCase()
        return data.plugins.filter((plugin) => {
          if (!needle) return true
          return plugin.name.toLowerCase().includes(needle) || String(plugin.version || '').toLowerCase().includes(needle)
        })
      }, [data, query])

      const header = h(
        'header',
        {
          style: {
            flex: 'none',
            padding: '14px 20px 12px',
            borderBottom: `1px solid ${C.border}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            background: C.bg,
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
          h(Glyph, { size: 18 }),
          h('h2', { style: { margin: 0, fontSize: 16, fontWeight: 650 } }, t('panel.title')),
          h('span', { style: { flex: '1 1 auto' } }),
          h(
            'button',
            {
              type: 'button',
              onClick: load,
              disabled: loading || saving,
              style: { ...buttonStyle, opacity: loading ? 0.5 : 1 },
            },
            t('panel.reload'),
          ),
          h(
            'button',
            { type: 'button', onClick: save, disabled: !dirty || saving, style: primaryButton(!dirty || saving) },
            saving ? t('panel.saving') : t('panel.save'),
          ),
        ),
        h('div', { style: { fontSize: 12.5, color: C.muted, lineHeight: '19px' } }, t('panel.subtitle')),
        toast ? h('div', { style: { fontSize: 12, color: C.success, minHeight: 16 } }, toast) : null,
        saveError ? h('div', { style: { fontSize: 12, color: C.error, minHeight: 16 } }, `${t('panel.saveError')}: ${saveError}`) : null,
      )

      let body
      if (loading && !data) {
        body = h('div', { style: { color: C.muted, fontSize: 13 } }, t('panel.loading'))
      } else if (error) {
        body = h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-start' } },
          h('div', { style: { color: C.error, fontSize: 13 } }, `${t('panel.loadError')}: ${error}`),
          h('button', { type: 'button', onClick: load, style: buttonStyle }, t('panel.retry')),
        )
      } else if (!data || !draft) {
        body = h('div', { style: { color: C.muted, fontSize: 13 } }, t('panel.plugins.none'))
      } else {
        body = h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
          // ungrouped policy
          h(
            'section',
            { style: cardStyle() },
            sectionTitle(t('panel.ungrouped.title')),
            h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.ungrouped.hint')),
            h(
              'div',
              { style: { display: 'flex', gap: 18, flexWrap: 'wrap' } },
              ['deny', 'allow'].map((mode) =>
                h(
                  'label',
                  {
                    key: mode,
                    style: { display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13 },
                  },
                  h('input', {
                    type: 'radio',
                    name: 'defaultMode',
                    checked: draft.defaultMode === mode,
                    onChange: () => setDefaultMode(mode),
                    style: { accentColor: C.accent },
                  }),
                  t(mode === 'deny' ? 'panel.ungrouped.deny' : 'panel.ungrouped.allow'),
                ),
              ),
            ),
          ),
          // workspaces
          h(
            'section',
            { style: { display: 'flex', flexDirection: 'column', gap: 8 } },
            sectionTitle(t('panel.workspaces.title'), String(workspaces.length)),
            h('div', { style: { fontSize: 12, color: C.muted } }, t('panel.workspaces.hint')),
            workspaces.length === 0
              ? h('div', { style: { fontSize: 12, color: C.warn } }, t('panel.workspaces.empty'))
              : h(
                  'div',
                  { style: { display: 'flex', flexWrap: 'wrap', gap: 6 } },
                  workspaces.map((workspace) => chip(workspace.title || workspace.path)),
                ),
          ),
          // plugins
          h(
            'section',
            { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
              sectionTitle(t('panel.plugins.title'), String(data.plugins.length)),
              h('span', { style: { flex: '1 1 auto' } }),
              h('input', {
                type: 'search',
                value: query,
                placeholder: t('panel.plugins.search'),
                onChange: (event) => setQuery(event.target.value),
                style: { ...inputStyle, width: 220, flex: 'none' },
              }),
            ),
            filtered.length === 0
              ? h('div', { style: { fontSize: 13, color: C.muted } }, query ? t('panel.plugins.empty') : t('panel.plugins.none'))
              : h(
                  'div',
                  {
                    style: {
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
                      gap: 12,
                      alignItems: 'start',
                    },
                  },
                  filtered.map((plugin) =>
                    h(PluginCard, {
                      key: plugin.name,
                      t,
                      plugin,
                      entry: draft.plugins[plugin.name],
                      workspaces,
                      onPatch: (changes) => patch(plugin.name, changes),
                    }),
                  ),
                ),
          ),
          h('div', { style: { fontSize: 12, color: C.muted, lineHeight: '18px', paddingTop: 4 } }, t('panel.footnote')),
        )
      }

      return h(
        'div',
        {
          style: {
            boxSizing: 'border-box',
            flex: '1 1 auto',
            minWidth: 0,
            minHeight: 0,
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            background: C.bg,
            color: C.text,
            fontFamily: 'inherit',
            fontSize: 14,
          },
        },
        header,
        h(
          'div',
          { style: { flex: '1 1 auto', minHeight: 0, overflowY: 'auto', padding: '16px 20px 28px', display: 'flex', flexDirection: 'column', gap: 14 } },
          body,
        ),
      )
    }

    /* ------------------------------------------------------------ */
    /* apply                                                         */
    /* ------------------------------------------------------------ */

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, dictionaries), 'dsh-plugin-groups: dictionaries')

        ctx.slots.inject('sidebar.panellist', () => {
          const disposeGlyph = ctx.slots.register(
            { name: 'sidebar.panellist', id: PANEL_ID, order: 70, label: () => t('panel.title') },
            (props) => h(Glyph, { size: props && props.size }),
          )
          const disposeMain = ctx.slots.register({ name: 'main', key: PANEL_ID }, () => h(Panel, { t }))
          return () => {
            try {
              disposeGlyph && disposeGlyph()
            } catch {
              /* already disposed */
            }
            try {
              disposeMain && disposeMain()
            } catch {
              /* already disposed */
            }
          }
        })
      },
    }
  },
})
