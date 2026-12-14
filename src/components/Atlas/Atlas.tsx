import { useEffect, useRef } from 'react'
import styles from './Atlas.module.css'

export const Atlas = ({ follow = false }: { follow?: boolean }) => {
  const face = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const node = face.current
    if (!follow || !node) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0

    const reset = () => {
      cancelAnimationFrame(frame)
      node.style.removeProperty('--look-x')
      node.style.removeProperty('--look-y')
    }
    const look = ({ clientX, clientY }: PointerEvent) => {
      if (reduced.matches) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const rect = node.getBoundingClientRect()
        if (!rect.width) return
        const dx = clientX - rect.left - rect.width / 2
        const dy = clientY - rect.top - rect.height / 2
        const distance = Math.max(100, Math.hypot(dx, dy))
        node.style.setProperty('--look-x', String(dx / distance))
        node.style.setProperty('--look-y', String(dy / distance))
      })
    }
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    document.documentElement.addEventListener('pointerleave', reset)
    window.addEventListener('blur', reset)
    reduced.addEventListener('change', reset)
    return () => {
      reset()
      window.removeEventListener('pointermove', look)
      window.removeEventListener('pointerdown', look)
      document.documentElement.removeEventListener('pointerleave', reset)
      window.removeEventListener('blur', reset)
      reduced.removeEventListener('change', reset)
    }
  }, [follow])

  return (
    <span ref={face} aria-hidden="true" className={follow ? styles.peek : styles.atlas}>
      <span className={styles.head}>
        <img src="/audit-dog.png" alt="" draggable={false} />
      </span>
      {follow && <span className={styles.paws} />}
    </span>
  )
}
