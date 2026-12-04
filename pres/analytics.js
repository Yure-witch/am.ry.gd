// am.ry.gd/pres: the deck's visits, into ricky.now's own analytics, as the board's /present/ sends
// them (src/present/analytics.ts in the anthropicmoma repo; Ricky, 2026-12-04: "add tracking to it
// like we did for the firebase thing"). The same beacon to ricky.now's /api/a, marked site
// 'anthropicmoma', so the same tables, people and dashboard section (/admin/analytics, "The
// presentation"): the server adds the IP, its place and network, and the rn_id cookie, which Chrome
// sends along from here. Each slide is a view, /pres/<n>, its time split the same way:
//   active  visible, with input (pointer, key, wheel, touch) in the last 15 s
//   idle    visible, untouched since
//   hidden  another tab
// Nothing counts 30 minutes past the last input; input after that starts a new visit. Views are
// re-sent with running totals (the server keeps the larger), on every slide change, once a minute
// while visible, and when the tab hides or closes. Who: a random id kept in this site's storage, the
// FingerprintJS hash (5.3.0, cached a day), and a label from the link: ?r=, ?user=, utm_ or ?ref=.
// Not inside a frame, and not for automated browsers.
;(() => {
  const ENDPOINT = 'https://www.ricky.now/api/a'
  const SITE = 'anthropicmoma'
  const BASE = '/pres/'
  const IDLE_MS = 15000
  const GAP_MS = 30 * 60 * 1000
  const HEARTBEAT_MS = 60000
  const KEY = 'rn-a'
  const DEVICE_KEY = 'rn-d'
  const FP_KEY = 'rn-fp'
  const FP_MAX_AGE = 24 * 3600 * 1000
  const FP_URL = 'https://cdn.jsdelivr.net/npm/@fingerprintjs/fingerprintjs@5.3.0/+esm'

  if (navigator.webdriver || window.top !== window) return

  let session = null
  let view = null
  let dirty = new Map()
  let last = 0
  let lastInput = 0
  let fingerprint = null
  let metaDirty = false
  let net = null
  const perf = { ttfb: null, load: null }

  const now = () => Date.now()
  const uid = () => (crypto.randomUUID?.() ?? `${now()}-${Math.random()}`).replace(/-/g, '').slice(0, 20)
  const load = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key) || 'null')
    } catch {
      return null
    }
  }
  const save = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {}
  }

  const deviceId = () => {
    const saved = load(DEVICE_KEY)
    if (typeof saved === 'string' && /^[a-z0-9]{8,32}$/.test(saved)) return saved
    const id = uid()
    save(DEVICE_KEY, id)
    return id
  }
  const device = deviceId()

  const keep = (t) => save(KEY, { ...session, at: t })
  const openSession = (fresh) => {
    const t = now()
    const saved = fresh ? null : load(KEY)
    session =
      saved?.id && t - saved.at < GAP_MS
        ? { id: saved.id, landing: saved.landing, ref: saved.ref, tag: saved.tag || '', tk: saved.tk || '' }
        : { id: uid(), landing: BASE, ref: fresh ? '' : document.referrer, tag: '', tk: '' }
    const q = new URLSearchParams(location.search)
    const from = [
      ['r', q.get('r')],
      ['user', q.get('user')],
      ['utm', q.get('utm_campaign') || q.get('utm_source')],
      ['ref', q.get('ref')],
    ].find(([, v]) => v)
    const tag = (from?.[1] || '')
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .slice(0, 60)
    if (tag && from) {
      session.tag = tag
      session.tk = from[0]
    }
    keep(t)
  }

  // the time since the last call, to whatever the slide was doing in it
  const account = (t = now()) => {
    const from = last
    last = t
    if (!view || t <= from) return
    const end = Math.min(t, lastInput + GAP_MS)
    if (end <= from) return
    const dt = end - from
    if (document.visibilityState !== 'visible') view.h += dt
    else {
      const active = Math.max(0, Math.min(end, lastInput + IDLE_MS) - from)
      view.a += active
      view.i += dt - active
    }
    dirty.set(view.id, view)
  }

  const send = () => {
    account()
    if (!session || (!dirty.size && !metaDirty)) return
    metaDirty = false
    let tz = ''
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
    } catch {}
    const body = JSON.stringify({
      t: now(),
      s: {
        id: session.id,
        landing: session.landing,
        ref: session.ref,
        w: innerWidth,
        h: innerHeight,
        d: device,
        fp: fingerprint?.id ?? '',
        tag: session.tag || '',
        tk: session.tk || '',
        tz,
        lang: navigator.language || '',
        net,
        pf: perf,
        site: SITE,
      },
      v: [...dirty.values()].map((v) => ({ ...v, a: Math.round(v.a), i: Math.round(v.i), h: Math.round(v.h) })),
      e: [],
    })
    dirty = new Map()
    try {
      if (navigator.sendBeacon?.(ENDPOINT, body)) return
    } catch {}
    fetch(ENDPOINT, { method: 'POST', body, keepalive: true, credentials: 'include', mode: 'no-cors' }).catch(() => {})
  }

  const begin = (path) => {
    const t = now()
    account(t)
    if (view?.p === path) return
    view = { id: uid(), p: path, c: '', t0: t, a: 0, i: 0, h: 0, g: 0, ga: 0, sc: 0 }
    dirty.set(view.id, view)
  }

  const onInput = () => {
    const t = now()
    if (t - lastInput > GAP_MS) {
      // back after half an hour: what came before is a finished visit, and this slide starts the next
      account(t)
      send()
      openSession(true)
      const p = view?.p
      view = null
      lastInput = t
      if (p) begin(p)
    } else {
      account(t)
      lastInput = t
    }
    if (session && t - (session.touched ?? 0) > 10000) {
      session.touched = t
      keep(t)
    }
  }

  const readTiming = () => {
    const n = performance.getEntriesByType('navigation')[0]
    if (!n) return
    if (n.responseStart > 0) perf.ttfb = Math.round(n.responseStart)
    if (n.loadEventEnd > 0) perf.load = Math.round(n.loadEventEnd)
    metaDirty = true
  }

  // the browser's FingerprintJS hash, as ricky.now computes it: once the page is idle, at most once a day
  const identify = () => {
    if (fingerprint && now() - fingerprint.at < FP_MAX_AGE) return
    const run = () =>
      import(FP_URL)
        .then((m) => (m.default || m).load({ monitoring: false }))
        .then((agent) => agent.get())
        .then((result) => {
          if (!/^[a-z0-9]{8,64}$/i.test(result.visitorId)) return
          fingerprint = { id: result.visitorId, at: now() }
          save(FP_KEY, fingerprint)
          metaDirty = true
          send()
        })
        .catch(() => {})
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 8000 })
    else setTimeout(run, 2000)
  }

  const savedFp = load(FP_KEY)
  if (savedFp?.id && Number.isFinite(savedFp.at)) fingerprint = savedFp
  openSession(false)
  last = lastInput = now()
  const opts = { capture: true, passive: true }
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(type, onInput, opts)
  document.addEventListener('visibilitychange', () => {
    account()
    if (document.visibilityState === 'hidden') send()
    else onInput()
  })
  addEventListener('pagehide', send)
  setInterval(() => {
    if (document.visibilityState === 'visible' && now() - lastInput < GAP_MS) send()
  }, HEARTBEAT_MS)
  const c = navigator.connection
  net = c ? { t: c.effectiveType || '', d: c.downlink ?? 0, r: c.rtt ?? 0, sd: c.saveData ? 1 : 0 } : null
  metaDirty = true
  if (document.readyState === 'complete') readTiming()
  else addEventListener('load', () => setTimeout(readTiming), { once: true })
  identify()

  // slide n is on screen now; sent at once, so the dashboard keeps up with a live talk
  window.slideView = (n) => {
    begin(`${BASE}${n}`)
    send()
  }
  window.slideView(window.__slide || 1)
})()
