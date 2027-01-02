import { GripVertical } from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'

interface AlcaArrasteProps {
  /** Ligado ao handleInicioArraste do useDragReordenar. */
  onPointerDown: (e: ReactPointerEvent) => void
  /** True enquanto este card está sendo arrastado. */
  arrastando: boolean
  className?: string
}

/**
 * Alça de arraste dos cards de assunto da Folha (ícone de grip).
 *
 * - Só aqui o arraste começa: cliques no corpo do card, botões e menu nunca
 *   iniciam reordenação.
 * - `touch-none` impede o navegador de converter o gesto em scroll no celular;
 *   o arraste por toque funciona pela mesma pointer API do mouse.
 */
export function AlcaArraste({ onPointerDown, arrastando, className }: AlcaArrasteProps) {
  return (
    <button
      type="button"
      aria-label="Reordenar assunto: arraste esta alça para mover o card"
      title="Arraste para reordenar"
      onPointerDown={onPointerDown}
      draggable={false}
      className={cn(
        'flex items-center justify-center w-5 h-7 shrink-0 rounded text-[#B4AC9E]',
        'cursor-grab active:cursor-grabbing touch-none select-none',
        'hover:bg-[#F4F2EE] hover:text-[#5B6470] focus-visible:outline-2 focus-visible:outline-[#0F766E]',
        arrastando && 'text-[#0F766E] bg-[#0F766E]/10',
        className,
      )}
    >
      <GripVertical className="w-3.5 h-3.5 pointer-events-none" aria-hidden="true" />
    </button>
  )
}
