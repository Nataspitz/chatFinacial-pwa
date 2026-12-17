import type { JSX } from 'react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import styles from './HelpPanel.module.css'

interface HelpPanelProps {
  open: boolean
  onClose: () => void
}

interface DragState {
  startClientX: number
  startClientY: number
  startX: number
  startY: number
}

const HELP_ITEMS = [
  ['Receita do período', 'Total de entradas no caixa no período selecionado.'],
  ['Despesa do período', 'Total de saídas no mesmo período.'],
  ['Resultado do período e saldo acumulado', 'No mês, entradas menos saídas. No ano, saldo em conta do resumo financeiro.'],
  ['Margem', 'Entradas menos saídas, divididas pelas entradas.'],
  ['Variação vs período anterior', 'Diferença em reais do lucro atual em comparação ao período anterior.'],
  ['Evolução do saldo em conta', 'Confira o saldo por mês no ano atual ou por ano no período total. Este gráfico tem filtro próprio.'],
  ['Evolução geral', 'Compare as receitas e despesas ao longo dos meses ou anos.'],
  ['Receita vs despesa', 'Compare entradas e saídas ou selecione as receitas ou despesas para ver a participação de cada categoria.'],
  ['Saldo em conta', 'Saldo da evolução no fim do período selecionado ou até hoje, se estiver em andamento. A variação compara com o fechamento anterior.'],
  ['Queima ou geração de caixa', 'Saídas menos entradas no último mês encerrado. Quando as entradas superam as saídas, mostramos o valor gerado.'],
  ['Autonomia estimada', 'Saldo em conta dividido pela queima mensal. Se não houver queima, não há prazo estimado.'],
  ['Crescimento das entradas', 'Variação das entradas confirmadas em relação ao mês ou ano anterior. Para períodos em andamento, comparamos até a data equivalente.'],
  ['Simulação de investimento', 'A simulação divide o resultado médio mensal do ano pelo investimento e multiplica por 12 para projetar o ROI anual. O prazo supõe que todo o resultado esteja disponível. A partir de 1.000%, o formato compacto mostra múltiplos do investimento.'],
  ['Médias', 'Escolha os 12 meses do ano ou apenas meses com entradas ou saídas. O padrão considera os meses decorridos desde janeiro.'],
] as const

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max)

export const HelpPanel = ({ open, onClose }: HelpPanelProps): JSX.Element | null => {
  const panelRef = useRef<HTMLElement | null>(null)
  const dragRef = useRef<DragState | null>(null)

  const [isDesktop, setIsDesktop] = useState<boolean>(() => window.matchMedia('(min-width: 901px)').matches)
  const [isDragging, setIsDragging] = useState(false)
  const [position, setPosition] = useState({ x: 0, y: 0 })

  const centerPanel = useCallback((): void => {
    if (!isDesktop || !panelRef.current) {
      return
    }

    const panelRect = panelRef.current.getBoundingClientRect()
    const maxX = Math.max(0, window.innerWidth - panelRect.width)
    const maxY = Math.max(0, window.innerHeight - panelRect.height)

    setPosition({
      x: Math.round(maxX / 2),
      y: Math.round(maxY / 2)
    })
  }, [isDesktop])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(min-width: 901px)')
    const onChange = (event: MediaQueryListEvent): void => setIsDesktop(event.matches)

    setIsDesktop(mediaQuery.matches)
    mediaQuery.addEventListener('change', onChange)
    return () => mediaQuery.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!open || !isDesktop) {
      return
    }

    const raf = window.requestAnimationFrame(centerPanel)
    const onResize = (): void => {
      centerPanel()
    }

    window.addEventListener('resize', onResize)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
    }
  }, [open, isDesktop, centerPanel])

  useEffect(() => {
    if (!isDragging) {
      document.body.style.userSelect = ''
      return
    }

    document.body.style.userSelect = 'none'

    const onPointerMove = (event: PointerEvent): void => {
      const dragState = dragRef.current

      if (!dragState || !panelRef.current) {
        return
      }

      const panelRect = panelRef.current.getBoundingClientRect()
      const maxX = Math.max(0, window.innerWidth - panelRect.width)
      const maxY = Math.max(0, window.innerHeight - panelRect.height)

      const nextX = clamp(dragState.startX + event.clientX - dragState.startClientX, 0, maxX)
      const nextY = clamp(dragState.startY + event.clientY - dragState.startClientY, 0, maxY)

      setPosition({ x: nextX, y: nextY })
    }

    const onPointerUp = (): void => {
      setIsDragging(false)
      dragRef.current = null
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)

    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      document.body.style.userSelect = ''
    }
  }, [isDragging])

  const handleDragStart = (event: ReactPointerEvent<HTMLElement>): void => {
    if (!isDesktop) {
      return
    }

    dragRef.current = {
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: position.x,
      startY: position.y
    }

    setIsDragging(true)
  }

  if (!open) {
    return null
  }

  return (
    <section
      ref={panelRef}
      className={[styles.panel, isDesktop ? styles.desktop : '', isDragging ? styles.dragging : ''].join(' ')}
      style={isDesktop ? { transform: `translate(${position.x}px, ${position.y}px)` } : undefined}
      role="dialog"
      aria-modal="false"
      aria-label="Ajuda da dashboard"
    >
      <header className={styles.header} onPointerDown={handleDragStart}>
        <h2>Ajuda rápida da dashboard</h2>
        <div className={styles.headerActions}>
          {isDesktop ? <span className={styles.dragHint}>Arraste aqui</span> : null}
          <button type="button" className={styles.closeButton} onClick={onClose}>
            Fechar
          </button>
        </div>
      </header>

      <div className={styles.content}>
        {HELP_ITEMS.map(([title, description]) => (
          <p key={title}>
            <strong>{title}:</strong> {description}
          </p>
        ))}
      </div>
    </section>
  )
}
