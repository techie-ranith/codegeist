/*
 * Injected into the app page by record.mjs. Everything the video adds on top of
 * the real product lives here: a smooth cursor with click ripples, eased
 * scrolling, cinematic zoom, captions, chapter chips and full-screen title cards.
 *
 * The stage is a child of <html>, outside <body>, so zooming <body> (the whole
 * app, its modals and popovers included) leaves the overlays at their own size.
 */
;(() => {
  const LOGO = `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <circle cx="16" cy="16" r="4" fill="#22C55E"/>
    <circle cx="6" cy="10" r="2.5" fill="#16A34A" opacity=".9"/><circle cx="26" cy="10" r="2.5" fill="#16A34A" opacity=".9"/>
    <circle cx="8" cy="24" r="2.5" fill="#16A34A" opacity=".85"/><circle cx="24" cy="24" r="2.5" fill="#16A34A" opacity=".85"/>
    <path d="M8.5 11.5 L13.5 14.5 M23.5 11.5 L18.5 14.5 M9.5 22.5 L13.5 18 M22.5 22.5 L18.5 18" stroke="#22C55E" stroke-width="1.4" stroke-linecap="round" opacity=".75"/>
    <circle cx="16" cy="16" r="7" stroke="#22C55E" stroke-width="1" opacity=".3"/></svg>`

  const css = `
  #demo-stage{position:fixed;inset:0;pointer-events:none;z-index:2147483646;font-family:Outfit,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
  #demo-stage *{box-sizing:border-box}
  .dm-cursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:5;transform:translate(var(--x),var(--y));
    transition:transform var(--t,900ms) cubic-bezier(.45,.05,.2,1);filter:drop-shadow(0 3px 6px rgba(15,23,42,.35))}
  .dm-cursor svg{width:26px;height:26px}
  .dm-cursor.press svg{transform:scale(.86);transition:transform 120ms}
  .dm-ripple{position:fixed;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:999px;border:2.5px solid rgba(16,185,129,.9);
    background:rgba(16,185,129,.18);animation:dm-ripple 650ms ease-out forwards;z-index:4}
  @keyframes dm-ripple{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}
  .dm-caption{position:fixed;left:50%;bottom:30px;transform:translate(-50%,8px);max-width:min(1000px,80vw);padding:11px 22px;border-radius:16px;
    background:rgba(10,15,26,.86);color:#fff;font-size:19px;line-height:1.45;font-weight:500;text-align:center;letter-spacing:.005em;
    box-shadow:0 18px 40px -12px rgba(0,0,0,.45);opacity:0;transition:opacity 280ms ease,transform 280ms ease;z-index:3}
  .dm-caption.on{opacity:1;transform:translate(-50%,0)}
  .dm-chapter{position:fixed;left:272px;top:14px;display:flex;align-items:center;gap:10px;padding:8px 14px 8px 10px;border-radius:999px;
    background:rgba(10,15,26,.9);color:#fff;font-size:13.5px;font-weight:600;letter-spacing:.02em;opacity:0;transform:translateY(-8px);
    transition:opacity 400ms ease,transform 400ms ease;z-index:3;box-shadow:0 12px 30px -10px rgba(0,0,0,.4)}
  .dm-chapter.on{opacity:1;transform:none}
  .dm-chapter i{width:8px;height:8px;border-radius:99px;background:#22c55e;box-shadow:0 0 0 4px rgba(34,197,94,.25)}
  .dm-card{position:fixed;inset:0;z-index:6;opacity:0;transition:opacity 700ms ease;color:#fff;overflow:hidden;
    background:radial-gradient(900px 520px at 50% 38%,rgba(16,185,129,.30),transparent 70%),radial-gradient(700px 500px at 85% 90%,rgba(56,189,248,.12),transparent 70%),#05080f}
  .dm-card.on{opacity:1}
  .dm-card::before{content:"";position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.07) 1px,transparent 1px);background-size:26px 26px;
    mask-image:radial-gradient(ellipse at center,#000 30%,transparent 75%)}
  .dm-scene{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:60px;
    transition:opacity 500ms ease,transform 600ms ease}
  .dm-scene.out{opacity:0;transform:scale(.98)}
  .rise{opacity:0;transform:translateY(18px);animation:dm-rise 800ms cubic-bezier(.2,.7,.2,1) forwards;animation-delay:var(--d,0s)}
  @keyframes dm-rise{to{opacity:1;transform:none}}
  .pop{opacity:0;transform:scale(.92);animation:dm-pop 700ms cubic-bezier(.2,.8,.2,1.15) forwards;animation-delay:var(--d,0s)}
  @keyframes dm-pop{to{opacity:1;transform:none}}
  .dm-eyebrow{font-size:15px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:#6ee7b7}
  .dm-h1{margin:18px 0 0;font-size:68px;line-height:1.04;font-weight:700;letter-spacing:-.025em}
  .dm-h2{margin:0;font-size:46px;line-height:1.1;font-weight:650;letter-spacing:-.02em}
  .dm-sub{margin-top:18px;font-size:22px;line-height:1.5;color:rgba(255,255,255,.72);max-width:860px}
  .dm-qs{display:flex;gap:18px;margin-top:38px}
  .dm-q{padding:12px 22px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);font-size:24px;font-weight:550}
  .dm-q.hot{border-color:rgba(52,211,153,.6);background:rgba(16,185,129,.18);color:#a7f3d0}
  .dm-cols{display:grid;grid-template-columns:repeat(3,300px);gap:22px;margin-top:40px}
  .dm-tile{padding:26px 24px;border-radius:22px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);text-align:left}
  .dm-tile .k{font-size:15px;color:rgba(255,255,255,.6);font-weight:500}
  .dm-tile .v{margin-top:8px;font-size:30px;font-weight:650;letter-spacing:-.01em}
  .dm-tile.bad{border-color:rgba(251,113,133,.5);background:rgba(244,63,94,.12)}
  .dm-tile.bad .v{color:#fda4af}
  .dm-brand{display:flex;align-items:center;gap:22px}
  .dm-brand svg{width:96px;height:96px;filter:drop-shadow(0 0 30px rgba(34,197,94,.45))}
  .dm-word{font-size:84px;font-weight:700;letter-spacing:-.03em}
  .dm-word b{color:#34d399;font-weight:700}
  .dm-pills{display:flex;gap:12px;margin-top:34px}
  .dm-pill{padding:9px 18px;border-radius:999px;font-size:17px;font-weight:550;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);color:rgba(255,255,255,.88)}
  .dm-grid{display:grid;grid-template-columns:repeat(3,340px);gap:20px;margin-top:40px;text-align:left}
  .dm-feat{padding:24px;border-radius:22px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);opacity:.0;transform:translateY(16px);
    transition:opacity 700ms ease,transform 700ms cubic-bezier(.2,.7,.2,1)}
  .dm-feat.on{opacity:1;transform:none}
  .dm-feat .ic{width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:rgba(16,185,129,.2);color:#6ee7b7;font-size:20px;font-weight:700}
  .dm-feat .t{margin-top:16px;font-size:21px;font-weight:650}
  .dm-feat .d{margin-top:6px;font-size:15.5px;line-height:1.5;color:rgba(255,255,255,.66)}
  .dm-foot{position:absolute;bottom:42px;left:0;right:0;text-align:center;font-size:15px;color:rgba(255,255,255,.5);letter-spacing:.04em}
  `

  const stage = document.createElement('div')
  stage.id = 'demo-stage'
  stage.innerHTML = `<style>${css}</style>
    <div class="dm-card"></div>
    <div class="dm-chapter"><i></i><span></span></div>
    <div class="dm-caption"></div>
    <div class="dm-cursor" style="--x:1100px;--y:520px"><svg viewBox="0 0 24 24"><path d="M4 2.5 L4 19.5 L8.6 15.4 L11.6 22 L14.6 20.7 L11.7 14.2 L18 14.2 Z" fill="#0f172a" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg></div>`
  document.documentElement.appendChild(stage)

  const $ = (s) => stage.querySelector(s)
  const cursor = $('.dm-cursor')
  const caption = $('.dm-caption')
  const chapter = $('.dm-chapter')
  const card = $('.dm-card')
  let pos = { x: 1100, y: 520 }
  let captionTimers = []

  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

  window.__demo = {
    LOGO,
    /** Glides the cursor to (x, y). Duration scales with distance so short hops stay quick. */
    async move(x, y, ms) {
      const dist = Math.hypot(x - pos.x, y - pos.y)
      const t = ms ?? Math.round(Math.min(1100, Math.max(380, dist * 1.1)))
      cursor.style.setProperty('--t', `${t}ms`)
      cursor.style.setProperty('--x', `${x}px`)
      cursor.style.setProperty('--y', `${y}px`)
      pos = { x, y }
      await wait(t + 40)
    },
    async press() {
      cursor.classList.add('press')
      const r = document.createElement('div')
      r.className = 'dm-ripple'
      r.style.left = `${pos.x + 3}px`
      r.style.top = `${pos.y + 3}px`
      stage.appendChild(r)
      setTimeout(() => r.remove(), 700)
      await wait(130)
      cursor.classList.remove('press')
    },
    cursorVisible(on) {
      cursor.style.opacity = on ? '1' : '0'
      cursor.style.transition = `transform var(--t,900ms) cubic-bezier(.45,.05,.2,1), opacity 300ms`
    },
    /** Eased scroll of a scroll container to `top`. */
    async scroll(selector, top, ms = 1200) {
      const el = document.querySelector(selector)
      if (!el) return
      const from = el.scrollTop
      const to = Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight))
      const t0 = performance.now()
      await new Promise((done) => {
        const step = (now) => {
          const k = Math.min(1, (now - t0) / ms)
          el.scrollTop = from + (to - from) * ease(k)
          k < 1 ? requestAnimationFrame(step) : done()
        }
        requestAnimationFrame(step)
      })
    },
    /** Scrolls a container so the element's top sits `offset` px below the container's top. */
    async scrollToEl(containerSel, targetSel, offset = 24, ms = 1200) {
      const c = document.querySelector(containerSel)
      const el = document.querySelector(targetSel)
      if (!c || !el) return
      const top = c.scrollTop + el.getBoundingClientRect().top - c.getBoundingClientRect().top - offset
      await this.scroll(containerSel, top, ms)
    },
    /** Zooms the whole app towards a point (viewport px). scale 1 resets. */
    async zoom(scale, x, y, ms = 1100) {
      const b = document.body
      b.style.transition = `transform ${ms}ms cubic-bezier(.45,.05,.2,1), transform-origin ${ms}ms cubic-bezier(.45,.05,.2,1)`
      if (x !== undefined) b.style.transformOrigin = `${x}px ${y}px`
      b.style.transform = scale === 1 ? 'none' : `scale(${scale})`
      await wait(ms + 30)
    },
    /** Shows a narration line as captions, sentence by sentence, over `seconds`. */
    caption(text, seconds) {
      captionTimers.forEach(clearTimeout)
      captionTimers = []
      if (!text) {
        caption.classList.remove('on')
        return
      }
      const parts = text.match(/[^.!?]+[.!?]+["”’]?|[^.!?]+$/g).map((s) => s.trim()).filter(Boolean)
      // Merge very short fragments into the next one, so captions don't flicker.
      const chunks = []
      for (const p of parts) {
        if (chunks.length && chunks[chunks.length - 1].length < 28) chunks[chunks.length - 1] += ' ' + p
        else chunks.push(p)
      }
      const total = chunks.reduce((s, c) => s + c.length, 0)
      let at = 0
      chunks.forEach((c, i) => {
        captionTimers.push(
          setTimeout(() => {
            caption.textContent = c
            caption.classList.add('on')
          }, at),
        )
        at += (c.length / total) * seconds * 1000
        if (i === chunks.length - 1) captionTimers.push(setTimeout(() => caption.classList.remove('on'), at + 250))
      })
    },
    chapter(label) {
      if (!label) {
        chapter.classList.remove('on')
        return
      }
      chapter.querySelector('span').textContent = label
      chapter.classList.add('on')
    },
    /** Shows a title card scene (cross-fades from any current one). */
    async card(html) {
      const old = card.querySelector('.dm-scene')
      const scene = document.createElement('div')
      scene.className = 'dm-scene'
      scene.innerHTML = html
      if (old) {
        old.classList.add('out')
        setTimeout(() => old.remove(), 520)
      }
      card.appendChild(scene)
      card.classList.add('on')
    },
    cardInstant(html) {
      card.style.transition = 'none'
      this.card(html)
      card.offsetHeight
      card.style.transition = ''
    },
    async hideCard() {
      card.classList.remove('on')
      await wait(720)
      card.innerHTML = ''
    },
    reveal(selector) {
      card.querySelectorAll(selector).forEach((el) => el.classList.add('on'))
    },
  }
})()
