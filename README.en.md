# dsh-model-pool

[English](README.en.md) · [简体中文](README.md) · MIT

Quota-aware model failover for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH). When a route reports an exhausted quota, a bad credential, or no adapter, it gets benched and the same step is retried on the next usable route. The sidebar lists **every model in your host that is configured and has a working key** — check the ones you want in the pool.

> Targets DSH `0.2.1-rc.2`. Uses the public host extension points `agent/request`, `agent/request-error`, and `llm.listProviders / listModels`.

```
MODEL POOL
2/4 routes in auto-switch scope
[Select all] [Select none]
OPEN-DESIGN                        1/2
☑ deepseek-v4.1-flash  [pinned]     [ready]
☐ deepseek-v4.1-pro                 [out of scope]
COMMAND-CODE                       1/1
☑ deepseek/deepseek-v4.1-flash      [cooling 2m3s]
scanned · cooldown from 10 min    [Rescan] [Refresh]
```

---

## The problem it solves

When you run several relays and a couple of official quotas, the annoying failure is not a model being not-smart-enough — it is **running out of quota halfway through**:

```
You have reached your monthly usage limit
```

The turn dies, you switch models by hand, you start over.

This plugin automates that step: put several routes in the pool, and when one fails it moves to the next one within the same turn and the same step. You will usually not notice.

## Install

Link the plugin directory into the profile's `node_modules`, then register it in `cordis.patch.yml`.

**Windows** (no administrator needed; a normal PowerShell works):

```powershell
New-Item -ItemType Junction `
  -Path "$env:USERPROFILE\.dsh\profiles\desktop\node_modules\dsh-model-pool" `
  -Target "<path to this repo>"
```

**macOS / Linux**:

```sh
ln -s "<path to this repo>" ~/.dsh/profiles/desktop/node_modules/dsh-model-pool
```

> Profile names are `desktop` for the desktop app and `web` for `dsh web`. Installing into the wrong profile does not error — the plugin simply never shows up.

Then edit `~/.dsh/profiles/desktop/cordis.patch.yml`:

```yaml
- insert:
    - id: dsh-model-pool
      name: dsh-model-pool
      config:
        enabled: true
        pool:
          - { provider: open-design, model: deepseek-v4.1-flash }
```

Restart DSH and run `model_pool_status` to confirm.

**`config.pool` may be empty** (you can omit `pool:` entirely): on startup the plugin scans every model in the host that is configured and has a usable key, and you pick from the sidebar. What you write there sets **priority** — those routes are tried first and are marked `pinned` in the UI.

## Use

### Pick from the sidebar

Right sidebar **+** menu → **Model Pool**. It opens once automatically after install, then stays out of the way; reopen any time.

The page lists every discovered model grouped by provider, one checkbox each. Changes take effect immediately, no restart.

With many models the header, next-request block and select-all buttons stay pinned at the top, the footer stays pinned at the bottom, and the list scrolls between them — so the buttons never get pushed out of view. Past six entries a filter box appears, matching on provider or model name.

The badge on the right of each row has five distinct meanings:

| Badge | Meaning |
| --- | --- |
| ready | Has an adapter, not cooling, and did not fail last time |
| cooling 2m3s | Cooling down; it unblocks automatically when the timer ends |
| last failed · QUOTA | The cooldown has expired but it did fail last time. **Not the same as ready** — it is merely allowed to try again |
| no adapter | The host has no adapter for this route, so it cannot be sent. Check that the provider is configured |
| out of scope | You removed it from the auto-switch scope |

| Task | How |
| --- | --- |
| Add a model | Provider already configured → hit **Rescan** → check it |
| Stop using one for now | Uncheck it, immediate |
| Remove it entirely | Remove the provider from your DSH config, then rescan |

The semantics are a **strict allow-list**: only what you checked counts. Uncheck everything and nothing switches — "uncheck" means uncheck, and the plugin will not quietly fall back to some default pool.

One exception: if you have **never** checked anything (fresh install, page never opened), it falls back to `config.pool` so it works out of the box.

Selection lives in `%DSH_HOME%/model-pool-selection.json`, separate from the cooldown table, and survives restarts.

### "Selected" and "actual" are not the same thing

The plugin swaps routes at the **request layer**, so `/model` keeps showing your manual pick. When the two disagree, the sidebar says so explicitly:

```
This step was rerouted by the plugin
open-design/deepseek-v4.1-flash → command-code/deepseek/deepseek-v4.1-flash
Your manual pick is unchanged; /model still shows it. Trust this panel.
```

The manual pick is never rewritten — that is deliberate, otherwise the route you chose by hand would silently change after a restart. To see what actually ran, read the sidebar or `model_pool_status`.

### Tools

Prefer not to open the page:

| Tool | Purpose |
| --- | --- |
| `model_pool_status` | Every candidate, what is in scope, who is cooling, which route comes next |
| `model_pool_toggle` | Put a route into or out of auto-switch scope |
| `model_pool_reset` | Clear cooldowns manually — use this once a top-up lands |

## How it works

Two host extension points:

| Point | Order | What it does |
| --- | --- | --- |
| `agent/request` | `prepend` | If this step's route is cooling, swap in the first usable route from the pool |
| `agent/request-error` | normal | Classify the failure; on a hard failure bench the route and return `{kind:'retry'}` so the loop re-runs the same step |

Both orders are deliberate:

- **`agent/request` must be outermost (`prepend`).** In a waterfall the first-registered listener runs first, and the rewrite happens after `next()` returns — so outermost means "last word". Inside, something like `model-selection` would overwrite the swap with the manual pick.
- **`agent/request-error` is deliberately not prepended.** It asks the inner listeners first (the official `dsh-llm-retry`); if that one wants to retry, let it. We take over only when it declines.

When switching, inherited `reasoningEffort` / `maxTokens` are stripped: those two are provider dialect, and carrying them across vendors makes `prepareCall` reject the request. Conversely, the `system-prompt/assemble` provider/model is **never** rewritten — that would invalidate the entire prompt cache.

### Model discovery

```
llm.listProviders()      -> providers with a registered adapter
llm.listModels(id)       -> models that provider can actually serve
```

`llm-pi-ai` resolves the API key before listing and returns an empty array when it is missing, so whatever comes back is already usable — the plugin does not judge credentials itself.

## Failure classification

Only **hard failures** get a route benched:

| Kind | Codes | Action |
| --- | --- | --- |
| Hard | `AUTH` `INVALID_CREDENTIAL` `MISSING_CREDENTIAL` `QUOTA` `ACCOUNT_QUOTA` `NO_ADAPTER` | Bench, cool down, switch |
| Concurrency | body matches `concurrent` / `并发` and friends | Switch, but cool down only `concurrencyCooldownMs` (default 20 s) |
| Soft | `RATE_LIMIT` `SERVER` `TIMEOUT` `TRANSPORT` `EMPTY_RESPONSE`, etc. | Leave the pool alone, hand back to the host's retry policy |

**Text evidence outranks the error code.** A real case: when a plan's weekly quota runs out, the upstream answers

```
429 rate_limit_error: You've reached your weekly usage limit for your plan
```

The `code` is `RATE_LIMIT` (would be passed through), but the body says the quota is gone. Trusting the code alone kept retrying the same dead route forever. So when the message matches a quota pattern, it is treated as hard.

**Concurrency limits are their own class**, because they behave differently from ordinary rate limiting. A rate limit punishes the whole route; a concurrency slot is counted **per route**, so another route has its own independent allowance and switching to it works immediately. It has to trigger a failover.

It should not cost 10 minutes of cooldown either — slots usually free up within seconds. So it gets its own short fixed duration, and it is **not counted as a consecutive failure**, so one collision does not push that route's backoff ladder higher and make a genuine failure later start from a longer cooldown.

The host maps both 429s and concurrency errors to `RATE_LIMIT`, so the code alone cannot tell them apart — this is text matching again.

## Cooldowns

A failed route cools down and the same step immediately moves on:

- First failure: `cooldownMs` (default 10 min); repeats escalate as `2^(n-1)`, capped at `maxCooldownMs` (default 1 hour)
- Concurrency collisions are the exception: fixed `concurrencyCooldownMs` (default 20 s), no escalation, not counted as a strike
- One success resets the counter — no accumulated debt
- If every route is cooling it does not give up: it retries the one that unblocks soonest, which beats failing outright
- The table persists to `%DSH_HOME%/model-pool-state.json`, so restarts remember who is cooling

## Deliberate non-goals

- **No active health probing.** Periodically pinging every provider costs money, and a probe saying "reachable" is not the same as a real request succeeding. It learns from real failures only.
- **Never preempts a manual pick.** If you chose a route in `/model`, that is what runs; the pool only steps in when it fails.
- **No provider config rewriting.** Keys and providers belong to DSH. The plugin only swaps the route just before the request leaves.
- **No load balancing.** It is ordered degradation, not round-robin — stability first.

## Configuration

```yaml
- insert:
    - id: dsh-model-pool
      name: dsh-model-pool
      config:
        enabled: true
        cooldownMs: 600000         # first failure: 10 min
        maxCooldownMs: 3600000     # cap after escalation: 1 hour
        concurrencyCooldownMs: 20000  # concurrency collision: 20 s only
        maxFailoversPerStep: 0     # 0 = derive from pool size
        persist: true              # persist the cooldown table
        statePath: ''              # empty = %DSH_HOME%/model-pool-state.json
        debug: false               # true = verbose logging
        pool:
          - { provider: open-design, model: deepseek-v4.1-flash }
```

| Field | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Turn it off to stop touching routing entirely |
| `cooldownMs` | `600000` | First-failure cooldown |
| `maxCooldownMs` | `3600000` | Ceiling for the exponential escalation |
| `concurrencyCooldownMs` | `20000` | Fixed cooldown for concurrency collisions; never escalates |
| `maxFailoversPerStep` | `0` | Max switches per step; `0` = pool size |
| `persist` | `true` | Whether the cooldown table is written to disk |
| `statePath` | `''` | Custom cooldown-table path |
| `debug` | `false` | Verbose logs (switch announcements are always visible) |
| `pool` | `[]` | Priority routes; empty means use the scan results as-is |

## State files

| File | Contents |
| --- | --- |
| `%DSH_HOME%/model-pool-state.json` | Cooldown table |
| `%DSH_HOME%/model-pool-selection.json` | Sidebar selection |

Both are plain JSON. Deleting them resets the plugin and breaks nothing else.

## Known limits

- **Free tiers often cap `maxTokens`.** Small-context free models (GLM/zhipu especially) cannot fit large requests, so they get benched for `CONTEXT_WINDOW_EXCEEDED`. That is not a bug — that tier genuinely cannot hold the request. Leaving it out of the pool is the intended remedy.
- **`/model` may not show the route actually used.** That is the session-level manual choice; the plugin swaps at the request layer, so the UI can lag behind. Trust `model_pool_status`.
- **The sidebar page prefers DSH's own right sidebar** and also mounts into `dsh-better-sidebar` when that is installed. With neither, failover still works; you just do not get the page.
- **Failover counts are per `turn:step`**, so one pathological step cannot burn the whole pool's cooldowns.

## Development

No build step — the source is the artifact.

```bash
node --test test/pool.test.mjs test/host.test.mjs    # 32 cases
```

| File | Contents |
| --- | --- |
| `lib/pool.js` | Pure logic: classification, cooldowns, route picking. No I/O, easy to test |
| `lib/index.js` | Host half: hooks, tools, HTTP route |
| `lib/client.js` | Sidebar page (hand-written bundle, no bundler) |
| `test/` | `node:test` cases |

`cordis.patch.yml` ships with `pool: []` so anyone copying the config is not silently rerouted.

## Credits

Built by [Gray2006](https://github.com/Gray2006) in collaboration with an AI coding assistant.

## License

MIT
