// Modal para ADICIONAR contatos a um grupo — busca com filtro server-side
// paginado (a base tem milhares de registros: nunca lista única sem limite).
import { useEffect, useId, useRef, useState } from 'react'
import { Loader2, Plus, Search, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import type { Lista } from '@/types'
import { adicionarContatosAoGrupo, type ContatoResumo } from '@/services/gruposContatos'
import { buscarContatosParaGrupo } from '@/services/buscaContatosParaGrupo'

interface ModalAdicionarContatoGrupoProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  grupo: Lista | null
  /** Ids já membros do grupo (não aparecem na busca). */
  idsMembros: string[]
  onAdicionado: () => void
}

const PER_PAGE = 20

export function ModalAdicionarContatoGrupo({
  open,
  onOpenChange,
  grupo,
  idsMembros,
  onAdicionado,
}: ModalAdicionarContatoGrupoProps) {
  const { toast } = useToast()
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ContatoResumo[]>([])
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(0)
  const [carregando, setCarregando] = useState(false)
  const [adicionando, setAdicionando] = useState<string | null>(null)
  const buscaTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const reqIdRef = useRef(0)
  const tituloId = useId()

  // Reset quando abre/troca de grupo
  useEffect(() => {
    if (open) {
      setBusca('')
      setResultados([])
      setPagina(1)
      setTotalPaginas(0)
    }
  }, [open, grupo?.id])

  // Busca com debounce de 350ms (padrão dos campos de busca de contato do app)
  useEffect(() => {
    if (!open || !grupo) return
    const reqId = ++reqIdRef.current
    setCarregando(true)
    const t = setTimeout(async () => {
      try {
        const res = await buscarContatosParaGrupo(busca, pagina, PER_PAGE)
        if (reqIdRef.current !== reqId) return // resposta obsoleta
        setResultados(res.itens)
        setTotalPaginas(res.totalPaginas)
      } catch {
        if (reqIdRef.current !== reqId) return
        setResultados([])
        setTotalPaginas(0)
      } finally {
        if (reqIdRef.current === reqId) setCarregando(false)
      }
    }, 350)
    buscaTimerRef.current = t
    return () => clearTimeout(t)
  }, [open, grupo, busca, pagina])

  const fechar = () => onOpenChange(false)

  const adicionar = async (contato: ContatoResumo) => {
    if (!grupo) return
    setAdicionando(contato.id)
    try {
      await adicionarContatosAoGrupo(grupo.id, [contato.id])
      toast({ title: `${contato.nome} adicionado ao grupo "${grupo.nome}".` })
      onAdicionado()
      setResultados((prev) => prev.filter((r) => r.id !== contato.id))
    } catch (err) {
      toast({ title: 'Erro ao adicionar contato ao grupo', variant: 'destructive' })
    } finally {
      setAdicionando(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" aria-labelledby={tituloId}>
        <DialogHeader>
          <DialogTitle id={tituloId}>Adicionar contatos — {grupo?.nome}</DialogTitle>
          <DialogDescription>
            Busque pelo nome ou número e adicione contatos ao grupo. A busca é paginada no servidor.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-[#5B6470]" />
          <Input
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setPagina(1)
            }}
            placeholder="Buscar por nome, número ou e-mail…"
            className="pl-9 text-xs h-9 bg-white border-[#E5E1D8]"
            aria-label="Buscar contato para adicionar ao grupo"
            autoComplete="off"
          />
        </div>

        <div className="max-h-72 overflow-y-auto rounded-lg border border-[#E5E1D8] divide-y divide-[#E5E1D8]/60">
          {carregando ? (
            <div className="flex items-center gap-2 p-3 text-xs text-[#5B6470]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando…
            </div>
          ) : resultados.length === 0 ? (
            <div className="p-3 text-xs text-[#5B6470]">
              {busca ? 'Nenhum contato encontrado para a busca.' : 'Nenhum contato disponível.'}
            </div>
          ) : (
            resultados.map((ct) => {
              const jaMembro = idsMembros.includes(ct.id)
              return (
                <div key={ct.id} className="flex items-center justify-between gap-2 p-2.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1A1D21] truncate">{ct.nome}</p>
                    {ct.telefone && <p className="text-[11px] text-[#5B6470]">{ct.telefone}</p>}
                  </div>
                  {jaMembro ? (
                    <Badge className="bg-[#0F766E]/10 text-[#0F766E] border-none text-[10px] shrink-0">
                      Já é membro
                    </Badge>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={adicionando === ct.id}
                      onClick={() => adicionar(ct)}
                      className="h-7 px-2 text-[11px] shrink-0 gap-1"
                      aria-label={`Adicionar ${ct.nome} ao grupo ${grupo?.nome || ''}`}
                    >
                      {adicionando === ct.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Plus className="w-3 h-3" />
                      )}
                      Adicionar
                    </Button>
                  )}
                </div>
              )
            })
          )}
        </div>

        {totalPaginas > 1 && (
          <div className="flex items-center justify-between text-xs text-[#5B6470]">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagina <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              className="h-7 text-[11px]"
            >
              Anterior
            </Button>
            <span>
              Página {pagina} de {totalPaginas}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pagina >= totalPaginas}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
              className="h-7 text-[11px]"
            >
              Próxima
            </Button>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={fechar} className="text-xs">
            <X className="w-3.5 h-3.5 mr-1" /> Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
