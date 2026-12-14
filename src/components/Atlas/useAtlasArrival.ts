import { useLayoutEffect, useRef, useState } from 'react'

const returnDuration = 650

function path(origin: DOMRect, end: DOMRect, chat: boolean): Keyframe[] {
  // The chat uses the cropped head, the audit page uses the full illustration.
  const x = origin.left + origin.width * 0.34 - (end.left + end.width * (chat ? 0.5 : 0.38))
  const y = origin.top + origin.height * 0.64 - (end.top + end.height * (chat ? 0.5 : 0.26))
  const scale = origin.width / (end.width * (chat ? 1 : 0.76))
  const lift = Math.min(105, end.top * 0.45)
  return [
    { transform: `translate(${x}px, ${y}px) rotate(42deg) scale(${scale})`, offset: 0 },
    { transform: `translate(${chat ? x * 0.78 + 32 : x * 0.85}px, ${y * 0.67}px) rotate(16deg) scale(${scale + 0.12})`, offset: 0.25 },
    { transform: `translate(${chat ? x * 0.2 + 22 : x * 0.32}px, ${-lift}px) rotate(-6deg) scale(${chat ? 1.3 : 0.9})`, offset: 0.6 },
    { transform: 'translate(0, 4px) rotate(0deg) scale(1.02, .97)', offset: 0.9 },
    { transform: 'none' }
  ]
}

// The route unmounts immediately. Only the decorative portrait travels back
// inside the persistent navbar, leaving the new page fully interactive.
function returnToCorner(
  corner: HTMLElement, dog: HTMLElement, start: DOMRect, chat: boolean,
  progress: number, reduced: MediaQueryList
) {
  const copy = chat ? dog.cloneNode(true) as HTMLElement : new Image()
  if (copy instanceof HTMLImageElement) copy.src = '/audit-dog.png'
  copy.dataset.atlasReturn = ''
  copy.setAttribute('aria-hidden', 'true')
  Object.assign(copy.style, {
    position: 'fixed', left: `${start.left}px`, top: `${start.top}px`,
    width: `${start.width}px`, height: `${start.height}px`, pointerEvents: 'none',
    transformOrigin: chat ? 'center' : '38% 26%'
  })
  corner.append(copy)
  const back = copy.animate(path(corner.getBoundingClientRect(), start, chat), {
    duration: returnDuration, easing: 'ease-in-out', direction: 'reverse'
  })
  back.currentTime = (1 - progress) * returnDuration
  const clear = () => {
    copy.remove()
    window.removeEventListener('resize', clear)
    reduced.removeEventListener('change', clear)
  }
  back.onfinish = back.oncancel = clear
  reduced.addEventListener('change', clear)
  window.addEventListener('resize', clear)
}

export function useAtlasArrival<T extends HTMLElement>(destination: 'chat' | 'audit') {
  const portrait = useRef<T>(null)
  const [arrived, setArrived] = useState(false)

  useLayoutEffect(() => {
    const dog = portrait.current
    const corner = document.querySelector<HTMLElement>('[data-atlas-origin]')
    const origin = corner?.getBoundingClientRect()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (!dog?.animate || !corner || !origin?.width || reduced.matches) {
      setArrived(true)
      return
    }

    const chat = destination === 'chat'
    const end = dog.getBoundingClientRect()
    // Escape the scrolling message list while the portrait crosses the sidebar.
    if (chat) {
      Object.assign(dog.style, {
        position: 'fixed', left: `${end.left}px`, top: `${end.top}px`,
        width: `${end.width}px`, zIndex: '31', pointerEvents: 'none'
      })
    }
    const returning = corner.querySelector('[data-atlas-return]')?.getAnimations()[0]
    const delay = returning ? Math.max(0, returnDuration - Number(returning.currentTime)) : 0
    const flight = dog.animate(path(origin, end, chat), {
      duration: 900, easing: 'ease-in-out', delay, fill: 'backwards'
    })
    const waiting = delay ? dog.animate([{ opacity: 0 }, { opacity: 0 }], { duration: delay }) : null
    const cleanup = () => {
      waiting?.cancel()
      flight.onfinish = null
      flight.cancel()
      if (chat) dog.removeAttribute('style')
      document.removeEventListener('scroll', finish, true)
      reduced.removeEventListener('change', finish)
      window.removeEventListener('resize', finish)
    }
    const finish = () => {
      cleanup()
      setArrived(true)
    }
    if (chat) document.addEventListener('scroll', finish, true)
    flight.onfinish = finish
    reduced.addEventListener('change', finish)
    window.addEventListener('resize', finish)
    return () => {
      const elapsed = flight.currentTime
      cleanup()
      if (!corner.isConnected || reduced.matches || (elapsed !== null && Number(elapsed) <= delay)) return
      const rect = dog.getBoundingClientRect()
      // A long conversation may have scrolled the greeting out of sight.
      const start = rect.width && rect.bottom > 0 && rect.top < window.innerHeight ? rect : end
      const progress = elapsed === null ? 1 : Math.min(1, (Number(elapsed) - delay) / 900)
      returnToCorner(corner, dog, start, chat, progress, reduced)
    }
  }, [destination])

  return { portrait, arrived }
}
