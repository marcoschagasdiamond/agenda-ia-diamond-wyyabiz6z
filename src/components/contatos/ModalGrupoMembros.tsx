// Modal de grupo de contatos com marcação múltipla de membros: cria o grupo
// (coleção 'listas', tipo 'contatos') e/ou adiciona membros a um grupo já
// selecionado. Busca de contatos SEMPRE server-side e paginada — a base tem
// milhares de registros (~3900), nunca a lista inteira de uma vez. A gravação
// de membros usa adicionarContatosAoGrupo (read-modify-write atômico do array
// itens_contatos) — nunca escreve itens_contatos direto.
import { useEffect, useId, useRef, useState } from 'react'
import { Check, Loader2, Search, X } from 'lucide-react'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { Lista } from '@/types'
import {
  adicionarContatosAoGrupo,
  criarGrupoContatos,
  type ContatoResumo,
} from '@/services/gruposContatos'
import { buscarContatosParaGrupo } from '@/services/buscaContatosParaGrupo'

export type ModoModalGrupoMembros = 'criar' | 'adicionar'

interface ModalGrupoMembrosProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 'criar': cria o grupo e já grava os membros marcados. */
  modo: ModoModalGrupoMembros
  /** Grupo já selecionado (obrigatório no modo 'adicionar'). */
  grupo?: Lista | null
  /** Ids já membros do grupo no modo 'adicionar' (mostrados como "Já é membro"). */
  idsMembros?: string[]
  onSalvo: (grupoId?: string) => void
}

const PER_PAGE = 20

export function ModalGrupoMembros({
  open,
  onOpenChange,
  modo,
  grupo = null,
  idsMembros = [],
  onSalvo,
}: ModalGrupoMembrosProps) {
  const { toast } = useToast()
  const tituloId = useId()
  const buscaTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const reqIdRef = useRef(0)

  const [nomeGrupo, setNomeGrupo] = useState('')
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ContatoResumo[]>([])
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(0)
  const [carregando, setCarregando] = useState(false)
  const [selecionados, setSelecionados] = useState<Map<string, ContatoResumo>>(new Map())
  const [salvando, setSalvando] = useState(false)

  const jaMembro = (id: string) => modo === 'adicionar' && idsMembros.includes(id)

  // Reset quando abre
  useEffect(() => {
    if (open) {
      setNomeGrupo('')
      setBusca('')
      setResultados([])
      setPagina(1)
      setTotalPaginas(0)
      setSelecionados(new Map())
    }
  }, [open, modo, grupo?.id])

  // Busca com debounce de 350ms (padrão dos campos de busca de contato do app)
  useEffect(() => {
    if (!open) return
    if (modo === 'adicionar' && !grupo) return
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
  }, [open, modo, grupo, busca, pagina])

  const alternarSelecao = (ct: ContatoResumo) => {
    setSelecionados((prev) => {
      const proximo = new Map(prev)
      if (proximo.has(ct.id)) proximo.delete(ct.id)
      else proximo.set(ct.id, ct)
      return proximo
    })
  }

  const salvar = async () => {
    if (salvando) return
    if (modo === 'criar' && !nomeGrupo.trim()) return
    if (modo === 'adicionar' && (!grupo || selecionados.size === 0)) return
    setSalvando(true)
    try {
      if (modo === 'criar') {
        const novo = await criarGrupoContatos(nomeGrupo.trim())
        if (selecionados.size > 0) {
          await adicionarContatosAoGrupo(novo.id, Array.from(selecionados.keys()))
        }
        toast({
          title: `Grupo "${novo.nome}" criado${
            selecionados.size > 0 ? ` com ${selecionados.size} membro(s).` : '.'
          }`,
        })
        onSalvo(novo.id)
      } else if (grupo) {
        await adicionarContatosAoGrupo(grupo.id, Array.from(selecionados.keys()))
        toast({
          title: `${selecionados.size} contato(s) adicionado(s) ao grupo "${grupo.nome}".`,
        })
        onSalvo(grupo.id)
      }
      onOpenChange(false)
    } catch {
      toast({
        title: modo === 'criar' ? 'Erro ao criar grupo' : 'Erro ao adicionar contatos ao grupo',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const podeSalvar = modo === 'criar' ? !!nomeGrupo.trim() : !!grupo && selecionados.size > 0

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" aria-labelledby={tituloId}>
        <DialogHeader>
          <DialogTitle id={tituloId}>
            {modo === 'criar' ? 'Novo grupo de contatos' : `Adicionar membros — ${grupo?.nome}`}
          </DialogTitle>
          <DialogDescription>
            {modo === 'criar'
              ? 'Dê um nome ao grupo e marque os contatos que entram nele. A busca é paginada no servidor.'
              : 'Busque e marque vários contatos de uma vez. A busca é paginada no servidor.'}
          </DialogDescription>
        </DialogHeader>

        {modo === 'criar' && (
          <div className="space-y-1.5">
            <Label htmlFor="nome-novo-grupo-membros" className="text-xs font-medium text-[#5B6470]">
              Nome do grupo
            </Label>
            <Input
              id="nome-novo-grupo-membros"
              value={nomeGrupo}
              onChange={(e) => setNomeGrupo(e.target.value)}
              placeholder="Ex.: Investidores"
              autoComplete="off"
              className="h-9 text-xs"
            />
          </div>
        )}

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
            aria-label="Buscar contato para marcar no grupo"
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
              const marcado = selecionados.has(ct.id)
              const membro = jaMembro(ct.id)
              return (
                <div key={ct.id} className="flex items-center gap-2.5 p-2.5">
                  <Checkbox
                    id={`marcar-contato-${ct.id}`}
                    checked={marcado}
                    disabled={membro || salvando}
                    onCheckedChange={() => alternarSelecao(ct)}
                    aria-label={`Marcar ${ct.nome}`}
                  />
                  <Label
                    htmlFor={`marcar-contato-${ct.id}`}
                    className={cn(
                      'min-w-0 flex-1 cursor-pointer font-normal',
                      membro && 'opacity-60',
                    )}
                  >
                    <span className="block text-xs font-semibold text-[#1A1D21] truncate">
                      {ct.nome}
                    </span>
                    {ct.telefone && (
                      <span className="block text-[11px] text-[#5B6470]">{ct.telefone}</span>
                    )}
                  </Label>
                  {membro && (
                    <Badge className="bg-[#0F766E]/10 text-[#0F766E] border-none text-[10px] shrink-0">
                      Já é membro
                    </Badge>
                  )}
                  {marcado && (
                    <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" aria-hidden="true" />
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

        <div className="text-[11px] text-[#5B6470]" aria-live="polite">
          {selecionados.size} contato(s) selecionado(s)
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="border-[#E5E1D8]"
            onClick={() => onOpenChange(false)}
          >
            <X className="w-3.5 h-3.5 mr-1" /> Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={!podeSalvar || salvando}
            onClick={salvar}
            className="bg-[#0F766E] hover:bg-[#0D5C56] text-white"
          >
            {salvando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {modo === 'criar' ? 'Criar grupo' : 'Adicionar ao grupo'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
