// dsh-model-pool —— 侧边栏「额度池」页面（客户端 bundle）
//
// 这个文件是给浏览器跑的，不是给 Node 跑：它由 DSH 的客户端模块系统加载，
// 注册成一个侧边栏 tab。不要在这里 import 任何 node: 内置模块。
//
// 它不自己保存状态：勾选通过 HTTP 交给 host 半侧（/model-pool/state），
// 落在 %DSH_HOME%/model-pool-selection.json，于是重启后还在，agent 那边
// 用的也是同一份集合。

window.__ModuleLoader__.load({
  id: 'dsh-model-pool',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

    const React = require('react');
    const { useState, useEffect, useCallback } = React;

    const name = 'dsh-model-pool';
    // 这里不能声明 betterSidebar。
    //
    // inject 是硬依赖：列进去的服务在启动时不存在，cordis 就把整个插件挂成
    // `pending (waiting for service: betterSidebar)`，apply 永远不跑。
    // better-sidebar 一旦被判与当前 DSH 不兼容而整行禁用，我们就跟着一起死。
    //
    // 改成运行时用 ctx.get 探测：有什么用什么，都没有再降级。
    const inject = [];

    const STATE_ROUTE = '/model-pool/state';
    const CSS_ID = 'dsh-model-pool-style';

    const CSS = `
      .dshmp-root { display: flex; flex-direction: column; height: 100%; min-height: 0; box-sizing: border-box; font-size: 13px; }
      /* 头尾固定、中间滚动：模型多的时候列表自己滚，按钮不会被顶出视野 */
      .dshmp-top { display: flex; flex-direction: column; gap: 10px; padding: 14px 14px 8px; flex: 0 0 auto; }
      .dshmp-list { display: flex; flex-direction: column; gap: 10px; padding: 0 14px 8px; flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
      .dshmp-list::-webkit-scrollbar { width: 8px; }
      .dshmp-list::-webkit-scrollbar-thumb { background: color-mix(in srgb, currentColor 22%, transparent); border-radius: 4px; }
      .dshmp-list::-webkit-scrollbar-track { background: transparent; }
      .dshmp-bottom { display: flex; flex-direction: column; gap: 8px; padding: 8px 14px 14px; flex: 0 0 auto; }
      .dshmp-filter { width: 100%; box-sizing: border-box; padding: 6px 9px; border-radius: 8px; border: 1px solid color-mix(in srgb, currentColor 18%, transparent); background: transparent; color: inherit; font-size: 12px; }
      .dshmp-filter::placeholder { color: color-mix(in srgb, currentColor 45%, transparent); }
      .dshmp-empty { padding: 14px 2px; color: color-mix(in srgb, currentColor 55%, transparent); }
      .dshmp-head { display: flex; flex-direction: column; gap: 5px; }
      .dshmp-title { font-size: 15px; font-weight: 650; margin: 0; }
      .dshmp-muted { color: color-mix(in srgb, currentColor 62%, transparent); line-height: 1.55; }
      .dshmp-error { color: color-mix(in srgb, #ff4d4f 78%, currentColor); line-height: 1.55; }
      .dshmp-row { display: flex; align-items: flex-start; gap: 10px; padding: 10px 11px; border: 1px solid color-mix(in srgb, currentColor 13%, transparent); border-radius: 11px; }
      .dshmp-row.off { opacity: .62; }
      .dshmp-check { margin-top: 2px; flex: 0 0 auto; width: 15px; height: 15px; accent-color: #4c9aff; cursor: pointer; }
      .dshmp-main { display: flex; flex-direction: row; align-items: center; gap: 6px; min-width: 0; flex: 1 1 auto; }
      .dshmp-route { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; overflow-wrap: anywhere; }
      .dshmp-badge { font-size: 11px; padding: 2px 7px; border-radius: 999px; border: 1px solid color-mix(in srgb, currentColor 18%, transparent); flex: 0 0 auto; white-space: nowrap; }
      .dshmp-badge.ok { background: rgba(52,168,83,.13); color: color-mix(in srgb, #34a853 72%, currentColor); }
      .dshmp-badge.cool { background: rgba(251,188,4,.14); color: color-mix(in srgb, #b8860b 78%, currentColor); }
      .dshmp-badge.off { background: color-mix(in srgb, currentColor 7%, transparent); }
      .dshmp-badge.bad { background: rgba(255,77,79,.14); color: color-mix(in srgb, #ff4d4f 78%, currentColor); }
      .dshmp-badge.warn { background: rgba(255,152,0,.14); color: color-mix(in srgb, #c77700 80%, currentColor); }
      .dshmp-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
      .dshmp-btn { min-height: 32px; border: 1px solid color-mix(in srgb, currentColor 18%, transparent); background: transparent; color: inherit; padding: 6px 12px; border-radius: 8px; cursor: pointer; font-size: 12px; }
      .dshmp-btn:hover:not(:disabled) { background: color-mix(in srgb, currentColor 7%, transparent); }
      .dshmp-btn:disabled { opacity: .45; cursor: not-allowed; }
      .dshmp-next { padding: 9px 11px; border-radius: 10px; background: color-mix(in srgb, currentColor 4%, transparent); }
      .dshmp-group { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-top: 6px; padding: 0 2px; font-size: 11px; letter-spacing: .04em; text-transform: uppercase; color: color-mix(in srgb, currentColor 55%, transparent); }
      .dshmp-group-n { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
      .dshmp-tools { display: flex; gap: 8px; }
      .dshmp-btnrow { display: flex; gap: 8px; }
      .dshmp-pin { font-size: 10px; padding: 1px 5px; border-radius: 4px; background: color-mix(in srgb, currentColor 9%, transparent); color: color-mix(in srgb, currentColor 60%, transparent); }
      .dshmp-swapped { background: rgba(251,188,4,.10); border: 1px solid rgba(251,188,4,.30); }
      .dshmp-from { opacity: .62; text-decoration: line-through; }
      .dshmp-arrow { opacity: .7; }
      .dshmp-to { font-weight: 650; }
    `;

    function injectCss() {
      if (typeof document === 'undefined') return;
      if (document.getElementById(CSS_ID)) return;
      const style = document.createElement('style');
      style.id = CSS_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    async function readState() {
      const response = await fetch(STATE_ROUTE, { cache: 'no-store' });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`额度池返回了非 JSON（HTTP ${response.status}）`);
      }
      if (!response.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${response.status}`);
      return data;
    }

    /** 往宿主发一条 POST，统一解析响应。 */
    async function postJson(payload) {
      const response = await fetch(STATE_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(`额度池返回了非 JSON（HTTP ${response.status}）`);
      }
      if (!response.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${response.status}`);
      return data;
    }

    async function writeToggle(route, enabled) {
      return postJson({ route, enabled });
    }

    /** 剩余冷却时分化的短写法。 */
    function fmt(ms) {
      const total = Math.max(0, Math.round(ms / 1000));
      if (total < 60) return `${total}s`;
      const minutes = Math.floor(total / 60);
      const seconds = total % 60;
      return seconds === 0 ? `${minutes}m` : `${minutes}m${seconds}s`;
    }

    const el = React.createElement;

    function PoolPanel() {
      const [state, setState] = useState({ loading: true, data: null, error: null });
      const [busy, setBusy] = useState('');
      const [tick, setTick] = useState(0);
      const [filter, setFilter] = useState('');

      const load = useCallback(() => {
        let active = true;
        setState((old) => ({ ...old, loading: true }));
        readState()
          // receivedAt 记在本地：服务端给的是「还剩多少毫秒」，倒计时要靠这个基准往下走
          .then((data) => { if (active) setState({ loading: false, data: { ...data, receivedAt: Date.now() }, error: null }); })
          .catch((error) => { if (active) setState({ loading: false, data: null, error: String(error?.message ?? error) }); });
        return () => { active = false; };
      }, []);

      useEffect(() => load(), [load]);

      // 冷却倒计时每秒重画一次，不用重新请求
      useEffect(() => {
        const timer = setInterval(() => setTick((n) => n + 1), 1000);
        return () => clearInterval(timer);
      }, []);

      const data = state.data;

      const toggle = useCallback(async (route, enabled) => {
        setBusy(route);
        try {
          const next = await writeToggle(route, enabled);
          setState({ loading: false, data: { ...next, receivedAt: Date.now() }, error: null });
        } catch (error) {
          setState((old) => ({ ...old, loading: false, error: String(error?.message ?? error) }));
        } finally {
          setBusy('');
        }
      }, []);

      /** 全选 / 全不选。 */
      const toggleAll = useCallback(async (all) => {
        setBusy('__all__');
        try {
          const next = await postJson({ all });
          setState({ loading: false, data: { ...next, receivedAt: Date.now() }, error: null });
        } catch (error) {
          setState((old) => ({ ...old, loading: false, error: String(error?.message ?? error) }));
        } finally {
          setBusy('');
        }
      }, []);

      /** 重新扫描全部模型：新配了 provider 不用重启。 */
      const rescan = useCallback(async () => {
        setState((old) => ({ ...old, loading: true }));
        try {
          const next = await postJson({ rescan: true });
          setState({ loading: false, data: { ...next, receivedAt: Date.now() }, error: null });
        } catch (error) {
          setState((old) => ({ ...old, loading: false, error: String(error?.message ?? error) }));
        }
      }, []);

      if (state.error && !data) {
        return el('div', { className: 'dshmp-root' },
          el('div', { className: 'dshmp-head' },
            el('h3', { className: 'dshmp-title' }, '额度池'),
            el('div', { className: 'dshmp-error' }, state.error),
            el('div', { className: 'dshmp-muted' }, '插件可能没装到当前 profile，或者刚要重启才生效。'),
          ),
          el('button', { className: 'dshmp-btn', onClick: load }, '重试'),
        );
      }

      if (!data) {
        return el('div', { className: 'dshmp-root' }, el('div', { className: 'dshmp-muted' }, '读取中…'));
      }

      // 按 provider 分组：扫出来的模型可能几十个，平铺没法看
      const needle = filter.trim().toLowerCase();
      const visible = needle === ''
        ? data.pool
        : data.pool.filter((i) => i.route.toLowerCase().includes(needle));
      const groups = new Map();
      for (const item of visible) {
        if (!groups.has(item.provider)) groups.set(item.provider, []);
        groups.get(item.provider).push(item);
      }

      const rows = [];
      for (const [provider, items] of groups) {
        const on = items.filter((i) => i.inScope).length;
        rows.push(el('div', { className: 'dshmp-group', key: `g:${provider}` },
          el('span', {}, provider),
          el('span', { className: 'dshmp-group-n' }, `${on}/${items.length}`),
        ));
        for (const item of items) {
          // tick 只是一个“现在”的版本号：它变了就重绘一次，剩余时间按收到快照的时刻往下减
          void tick;
          const elapsed = item.cooling ? Math.max(0, Date.now() - (data.receivedAt ?? Date.now())) : 0;
          const remaining = item.cooling ? Math.max(0, item.remainingMs - elapsed) : 0;
          const cooling = item.cooling && remaining > 0;
          // 只有真的能发出去才算可用：没适配器、冷却中、上次失败过，都要分开显示。
          // 以前只判 inScope + cooling，结果一条反复失败的通道冷却一过就变「可用」。
          const badge = !item.inScope
            ? el('span', { className: 'dshmp-badge off' }, '不在范围')
            : item.usable === false
              ? el('span', { className: 'dshmp-badge bad', title: '宿主里没有这条通道的适配器，发不出去' }, '无适配器')
              : cooling
                ? el('span', { className: 'dshmp-badge cool' }, `冷却 ${fmt(remaining)}`)
                : item.lastCode
                  ? el('span', {
                      className: 'dshmp-badge warn',
                      title: `上次失败原因：${item.lastReason || item.lastCode}`,
                    }, `上次失败 · ${item.lastCode}`)
                  : el('span', { className: 'dshmp-badge ok' }, '可用');
          rows.push(el('div', { className: `dshmp-row${item.inScope ? '' : ' off'}`, key: item.route },
            el('input', {
              type: 'checkbox',
              className: 'dshmp-check',
              checked: item.inScope,
              disabled: busy === item.route,
              onChange: (event) => toggle(item.route, event.target.checked),
              'aria-label': `把 ${item.route} 纳入自动切换范围`,
            }),
            el('div', { className: 'dshmp-main' },
              el('div', { className: 'dshmp-route' }, item.model),
              item.pinned ? el('span', { className: 'dshmp-pin', title: '写在 config.pool 里，排在最前' }, '置顶') : null,
            ),
            badge,
          ));
        }
      }

      const inScopeCount = data.pool.filter((p) => p.inScope).length;
      const total = data.pool.length;

      return el('div', { className: 'dshmp-root' },
        el('div', { className: 'dshmp-top' },
          el('div', { className: 'dshmp-head' },
            el('h3', { className: 'dshmp-title' }, '额度池'),
            el('div', { className: 'dshmp-muted' },
              total === 0
                ? '没扫到可用模型。检查 provider 是否配好 key，然后点「重新扫描」。'
                : `${inScopeCount}/${total} 条在切换范围。勾上的才会被自动切过去；取消勾选的通道保持原样，不参与兜底。`),
          ),
          data.next
            ? el('div', { className: 'dshmp-next' },
                el('div', { className: 'dshmp-muted' }, data.degraded ? '下次请求（全池冷却，退化试最早解冻的一条）' : '下次请求'),
                el('div', { className: 'dshmp-route' }, data.next))
            : el('div', { className: 'dshmp-next' },
                el('div', { className: 'dshmp-muted' }, '下次请求：没有可用通道')),
          // 手选 vs 实际：插件在请求层换路，/model 里显示的仍是手选值，
          // 两者不一致时必须明说，否则用户会以为手选那条在跑。
          data.swapped
            ? el('div', { className: 'dshmp-next dshmp-swapped' },
                el('div', { className: 'dshmp-muted' }, '本步被插件换过路'),
                el('div', { className: 'dshmp-route' },
                  el('span', { className: 'dshmp-from' }, data.manual),
                  el('span', { className: 'dshmp-arrow' }, ' → '),
                  el('span', { className: 'dshmp-to' }, data.actual)),
                el('div', { className: 'dshmp-muted' }, '手选值没变，/model 里仍显示原来那条，以这里为准'))
            : data.actual
              ? el('div', { className: 'dshmp-next' },
                  el('div', { className: 'dshmp-muted' }, '本步实际路由'),
                  el('div', { className: 'dshmp-route' }, data.actual))
              : null,
          el('div', { className: 'dshmp-tools' },
            el('button', {
              className: 'dshmp-btn',
              onClick: () => toggleAll(true),
              disabled: state.loading || total === 0,
            }, '全选'),
            el('button', {
              className: 'dshmp-btn',
              onClick: () => toggleAll(false),
              disabled: state.loading || total === 0,
            }, '全不选'),
          ),
          // 模型一多就得能筛，否则只能靠滚
          total > 6
            ? el('input', {
                className: 'dshmp-filter',
                type: 'search',
                placeholder: `筛选 ${total} 条（provider 或模型名）`,
                value: filter,
                onChange: (event) => setFilter(event.target.value),
              })
            : null,
        ),
        el('div', { className: 'dshmp-list' },
          rows.length > 0
            ? rows
            : el('div', { className: 'dshmp-empty' },
                needle === '' ? '没有候选模型' : `没有匹配「${filter}」的模型`),
        ),
        el('div', { className: 'dshmp-bottom' },
          state.error ? el('div', { className: 'dshmp-error' }, state.error) : null,
          data.scanError ? el('div', { className: 'dshmp-error' }, `扫描出错：${data.scanError}`) : null,
          el('div', { className: 'dshmp-foot' },
            el('div', { className: 'dshmp-muted' },
              `${data.scannedAt ? '已扫描' : '未扫描'}${data.scanFailed > 0 ? ` · ${data.scanFailed} 个 provider 列不出来` : ''} · 冷却 ${Math.round(data.cooldownMs / 60000)} 分钟起`),
            el('div', { className: 'dshmp-btnrow' },
              el('button', { className: 'dshmp-btn', onClick: rescan, disabled: state.loading }, state.loading ? '扫描中…' : '重新扫描'),
              el('button', { className: 'dshmp-btn', onClick: load, disabled: state.loading }, '刷新'),
            ),
          ),
        ),
      );
    }

    /** 面板本体。外壳标签由调用方的侧边栏决定，这里只负责内容。 */
    function Panel() {
      return el(PoolPanel);
    }

    /**
     * 首选：宿主自带的右侧栏。
     *
     * 这条路不依赖任何第三方插件：`sidebarRightTabs` 是 DSH 自己注册的服务，
     * 只要右侧栏插件在，它就在。之前只挂 betterSidebar，那个包一旦被判定与
     * 当前 DSH 版本不兼容而整行禁用，我们这边的 tab 就永远 pending。
     *
     * 两步注册：先登记「类型」，再把「面板体」注册到该类型的槽位。
     */
    function applyNativeSidebar(ctx, report) {
      let tabs;
      try {
        tabs = typeof ctx.get === 'function' ? ctx.get('sidebarRightTabs') : undefined;
      } catch {
        // 没装右侧栏。同样静默——这是首选路径而非唯一路径。
        report('native-no-tabs');
        return false;
      }
      if (!tabs || typeof tabs.register !== 'function') { report('native-no-tabs'); return false; }

      try {
        ctx.effect(() => tabs.register({
          id: name,
          // kind 是「页面种类」的名字，openTab 时按它开。用包名，
          // 保证在整个 tab 系统里唯一（同 id 二次注册会抛）。
          kind: name,
          // priority 才是档位：extension = 来自产品之外的类型，最高优先
          priority: 'extension',
          canOpen: () => true,
          title: () => '额度池',
          keepMounted: true,
        }), 'dsh-model-pool: sidebar tab type');
      } catch (error) {
        report('native-register-threw', { error: String(error && error.message || error) });
        return false;
      }

      let slots;
      try {
        slots = typeof ctx.get === 'function' ? ctx.get('slots') : undefined;
      } catch { /* 没有 slots 服务就挂不上体，但类型已经登记了 */ }

      if (!slots || typeof slots.register !== 'function') {
        report('native-no-slots');
        return true;
      }
      try {
        ctx.effect(() => slots.register({
          name: 'sidebar.right.pane.tab',
          key: name,
        }, Panel), 'dsh-model-pool: sidebar tab body');
      } catch (error) {
        report('native-body-threw', { error: String(error && error.message || error) });
        return true;
      }

      report('native-tab-registered');

      // 首次装上自动开一次，之后用户关掉就不再打扰。
      // 用一个独立的 key，别和 better-sidebar 那条路共用——
      // 换侧边栏实现时应该能再开一次，而不是被旧的 '已开过' 拦住。
      const OPENED_KEY = 'dsh-model-pool:native-opened';
      let opened = false;
      try { opened = window.localStorage.getItem(OPENED_KEY) === '1'; } catch { /* 隐私模式 */ }
      if (opened) return true;

      let right;
      try {
        right = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined;
      } catch { /* 没有导航服务就只登记类型，用户自己去 + 菜单里找 */ }
      if (!right || typeof right.openTab !== 'function') return true;

      // 会话没绑上时 openTab 会抛或无效，所以要等一会儿再试。
      let attempts = 0;
      const tryOpen = () => {
        attempts += 1;
        try {
          right.openTab(name);
          try { window.localStorage.setItem(OPENED_KEY, '1'); } catch { /* 忽略 */ }
          report('native-tab-opened', { attempts });
        } catch {
          // 会话还没就绪：再等等。超过 60 次就放弃，用户自己开。
          if (attempts >= 60) { report('native-open-gave-up'); return; }
          const timer = setTimeout(tryOpen, 1000);
          try { ctx.effect(() => () => clearTimeout(timer), 'dsh-model-pool: native open timer'); } catch { /* 忽略 */ }
        }
      };
      const first = setTimeout(tryOpen, 1500);
      try { ctx.effect(() => () => clearTimeout(first), 'dsh-model-pool: native first open'); } catch { /* 忽略 */ }

      return true;
    }

    /** 兜底：第三方 better-sidebar 存在时也能挂上，装哪种都行。 */
    function applyBetterSidebar(ctx, report) {
      let sidebar;
      try {
        sidebar = typeof ctx.get === 'function' ? ctx.get('betterSidebar') : undefined;
      } catch {
        // 没装 / 被禁用。这是兜底路径，静默返回即可——
        // 宿主自带侧边栏已经挂上的话，这里不是失败。
        return false;
      }

      if (!sidebar) { report('no-service'); return false; }
      if (typeof sidebar.registerTab !== 'function') { report('no-registerTab'); return false; }

      try {
        ctx.effect(() => sidebar.registerTab({
          id: 'model-pool',
          title: () => '额度池',
          description: () => '选择哪些模型通道参与自动切换',
          order: 60,
          single: true,
          component: Panel,
        }), 'dsh-model-pool: sidebar tab');
        report('tab-registered');

        // registerTab 只是登记类型，页签条上不会自己冒出来——要 openTab 才真正落到布局里。
        // 但 openTab 在拿不到 sessionId 时会静默返回（apply 阶段会话还没绑定），
        // 所以要等会话就绪再开。只在第一次装上时开，之后用户关掉就不再打扰。
        const OPENED_KEY = 'dsh-model-pool:auto-opened';
        let alreadyOpened = false;
        try { alreadyOpened = window.localStorage.getItem(OPENED_KEY) === '1'; } catch { /* 隐私模式 */ }

        if (!alreadyOpened && typeof sidebar.openTab === 'function') {
          let attempts = 0;
          const tryOpen = () => {
            attempts += 1;
            // openTab 没有返回值，而且在 targetSessionId 为 undefined 时会静默返回。
            // 所以先自己确认会话绑上了没有：没绑上就继续等，别当成已开过。
            let sessionId;
            try {
              sessionId = sidebar.getSnapshot?.()?.sessionId;
            } catch { /* 拿不到就当没绑上 */ }
            if (sessionId === undefined) {
              if (attempts >= 60) { report('open-gave-up'); return; }
              const timer = setTimeout(tryOpen, 1000);
              try { ctx.effect(() => () => clearTimeout(timer), 'dsh-model-pool: open timer'); } catch { /* 忽略 */ }
              return;
            }
            try {
              sidebar.openTab({ type: 'model-pool' });
              try { window.localStorage.setItem(OPENED_KEY, '1'); } catch { /* 忽略 */ }
              report('tab-opened', { attempts });
            } catch (error) {
              report('open-threw', { error: String(error && error.message || error) });
            }
          };
          setTimeout(tryOpen, 1500);
        }
        return true;
      } catch (error) {
        report('register-threw', { error: String(error && error.message || error) });
        return false;
      }
    }

    /**
     * 两条路都试：宿主自带的优先，第三方兜底。
     *
     * 之所以不是二选一：装了 better-sidebar 的人希望在它那儿看到页签，
     * 只有自带侧边栏的人也不该被卡住。谁在就挂谁，都在就都挂。
     */
    function apply(ctx) {
      injectCss();

      // 诊断：每一步都回报，出问题能一次定位到断在哪
      const report = (stage, extra) => {
        try {
          fetch(STATE_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ ping: stage, id: name, ...extra }),
          }).catch(() => {});
        } catch { /* 上报失败不影响功能 */ }
      };

      report('client-loaded');

      const native = applyNativeSidebar(ctx, report);
      const better = applyBetterSidebar(ctx, report);

      if (!native && !better) report('no-sidebar-at-all');
    }

    exports.name = name;
    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  },
});
