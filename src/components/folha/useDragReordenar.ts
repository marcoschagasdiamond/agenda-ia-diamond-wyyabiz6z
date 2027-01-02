import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

export interface EstadoArraste {
  /** Id do card sendo arrastado (null = nenhum arraste em andamento). */
  arrastandoId: string | null
  /** Id do card sobre o qual o ponteiro está (indicador de posição). */
  alvoId: string | null
  /** Se o card vai cair antes ou depois do card alvo. */
  posicaoAlvo: 'antes' | 'depois' | null
}

interface OpcoesDragReordenar {
  /** Ids na ordem exibida na tela (a ordem que o usuário vê e reordena). */
  ids: string[]
  /** Chamado ao soltar, com os índices de origem e destino na lista exibida. */
  aoSoltar: (deIdx: number, paraIdx: number) => void
  /** Desliga o arraste (ex.: enquanto a gravação da ordem está em andamento). */
  desabilitado?: boolean
}

/** Distância mínima (px) antes do arraste começar — cliques/toques curtos não arrastam. */
const DISTANCIA_INICIO = 6

/**
 * Reordenação por arrastar e soltar (mouse E toque), sem bibliotecas externas.
 *
 * - O arraste começa a partir da alça do card (pointerdown nela + movimento);
 *   cliques simples em botões e no corpo do card nunca iniciam arraste.
 * - Em toque, a alça usa touch-action: none (classe touch-none), então o
 *   navegador não converte o gesto em scroll.
 * - O card alvo recebe indicador de posição ('antes'/'depois') e o card em
 *   movimento fica destacado (estilização na tela consumidora).
 * - O card alvo é resolvido por geometria (retângulos na tela), o que funciona
 *   tanto na grade de 2 colunas quanto em listas verticais.
 */
export function useDragReordenar({ ids, aoSoltar, desabilitado }: OpcoesDragReordenar) {
  const [estado, setEstado] = useState<EstadoArraste>({
    arrastandoId: null,
    alvoId: null,
    posicaoAlvo: null,
  })

  const estadoRef = useRef(estado)
  estadoRef.current = estado

  const opcoesRef = useRef({ ids, aoSoltar, desabilitado })
  opcoesRef.current = { ids, aoSoltar, desabilitado }

  const sessaoRef = useRef<{
    idOrigem: string
    iniciou: boolean
    xInicial: number
    yInicial: number
  } | null>(null)

  // Encontra o card sob o ponteiro comparando retângulos: escolhe o card cujo
  // retângulo contém o ponto ou, entre gaps, o mais próximo; 'antes'/'depois'
  // pelo meio vertical do card.
  const resolverAlvo = useCallback((x: number, y: number) => {
    let melhor: { id: string; posicao: 'antes' | 'depois'; dist: number } | null = null
    for (const id of opcoesRef.current.ids) {
      const el = document.querySelector<HTMLElement>(`[data-drag-id="${id}"]`)
      if (!el) continue
      const r = el.getBoundingClientRect()
      const dentro = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
      const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0
      const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0
      const dist = dentro ? 0 : dx * dx + dy * dy
      if (!melhor || dist < melhor.dist) {
        melhor = { id, posicao: y < r.top + r.height / 2 ? 'antes' : 'depois', dist }
      }
    }
    return melhor ? { id: melhor.id, posicao: melhor.posicao } : null
  }, [])

  const finalizar = useCallback((cancelado: boolean) => {
    const sessao = sessaoRef.current
    if (!sessao) return
    const { arrastandoId, alvoId, posicaoAlvo } = estadoRef.current
    sessaoRef.current = null
    document.body.style.userSelect = ''
    setEstado({ arrastandoId: null, alvoId: null, posicaoAlvo: null })
    if (cancelado || !sessao.iniciou || !arrastandoId || !alvoId || alvoId === arrastandoId) return

    const lista = opcoesRef.current.ids
    const deIdx = lista.indexOf(arrastandoId)
    let paraIdx = lista.indexOf(alvoId)
    if (deIdx < 0 || paraIdx < 0) return
    if (posicaoAlvo === 'depois') paraIdx += 1
    if (paraIdx > deIdx) paraIdx -= 1 // compensa a remoção do próprio item
    if (paraIdx !== deIdx) opcoesRef.current.aoSoltar(deIdx, paraIdx)
  }, [])

  useEffect(() => {
    const aoMover = (e: PointerEvent) => {
      const sessao = sessaoRef.current
      if (!sessao) return
      if (!sessao.iniciou) {
        const distancia = Math.hypot(e.clientX - sessao.xInicial, e.clientY - sessao.yInicial)
        if (distancia < DISTANCIA_INICIO) return
        sessao.iniciou = true
        document.body.style.userSelect = 'none'
        setEstado((prev) => ({ ...prev, arrastandoId: sessao.idOrigem }))
      }
      e.preventDefault()
      const alvo = resolverAlvo(e.clientX, e.clientY)
      if (!alvo) return
      setEstado((prev) =>
        prev.alvoId === alvo.id && prev.posicaoAlvo === alvo.posicao
          ? prev
          : { ...prev, alvoId: alvo.id, posicaoAlvo: alvo.posicao },
      )
    }
    const aoSubir = () => finalizar(false)
    const aoCancelar = () => finalizar(true)

    window.addEventListener('pointermove', aoMover)
    window.addEventListener('pointerup', aoSubir)
    window.addEventListener('pointercancel', aoCancelar)
    return () => {
      window.removeEventListener('pointermove', aoMover)
      window.removeEventListener('pointerup', aoSubir)
      window.removeEventListener('pointercancel', aoCancelar)
      document.body.style.userSelect = ''
    }
  }, [resolverAlvo, finalizar])

  // Liga o início do arraste à alça do card (pointerdown); movimento e soltura
  // são acompanhados nos listeners de janela acima.
  const handleInicioArraste = useCallback((id: string, e: ReactPointerEvent) => {
    if (opcoesRef.current.desabilitado) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    sessaoRef.current = { idOrigem: id, iniciou: false, xInicial: e.clientX, yInicial: e.clientY }
  }, [])

  // Ref dos cards: marca cada card com data-drag-id para o hook achar sua
  // posição na tela durante o arraste.
  const registrarElemento = useCallback((id: string) => {
    return (el: HTMLElement | null) => {
      if (el) el.dataset.dragId = id
    }
  }, [])

  return { estado, handleInicioArraste, registrarElemento }
}
