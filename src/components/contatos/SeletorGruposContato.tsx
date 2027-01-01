// Seletor de grupos de contatos para o formulário de contato — carrega TODOS
// os grupos (paginação server-side), busca com filtro, multi-seleção com
// badges de escolhidos SEMPRE visíveis (mesmo fora do resultado da busca) e
// criação de grupo novo ali mesmo. Membros entram na coleção 'listas'
// (itens_contatos) só ao SALVAR o contato, via salvarGruposDoContato
// (read-modify-write).
import { useEffect, useId, useState } from 'react'
import { Check, Loader2, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import type { Lista } from '@/types'
import { listarTodosGruposContatos, criarGrupoContatos } from '@/services/gruposContatos'

interface SeletorGruposContatoProps {
  disabled?: boolean
  /** Grupos já marcados (ids) — em edição, os atuais do contato. */
  valor: string[]
  onChange: (ids: string[]) => void
}

function normalizar(texto: string) {
  return texto.trim().toLowerCase()
}

export function SeletorGruposContato({ disabled, valor, onChange }: SeletorGruposContatoProps) {
  const { toast } = useToast()
  const rotuloId = useId()
  const listaId = useId()

  const [busca, setBusca] = useState('')
  const [buscaDebounced, setBuscaDebounced] = useState('')
  // TODOS os grupos, carregados com paginação no servidor (200/pág.)
  const [grupos, setGrupos] = useState<Lista[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(false)
  const [criando, setCriando] = useState(false)

  // Debounce da busca (350ms, padrão do app)
  useEffect(() => {
    const t = setTimeout(() => setBuscaDebounced(busca.trim()), 350)
    return () => clearTimeout(t)
  }, [busca])

  // Carrega TODOS os grupos uma vez (todas as páginas, no servidor)
  useEffect(() => {
    let vigente = true
    setCarregando(true)
    setErro(false)
    listarTodosGruposContatos()
      .then((res) => {
        if (vigente) setGrupos(res)
      })
      .catch(() => {
        if (vigente) setErro(true)
      })
      .finally(() => {
        if (vigente) setCarregando(false)
      })
    return () => {
      vigente = false
    }
  }, [])

  const alternar = (id: string) => {
    if (disabled) return
    onChange(valor.includes(id) ? valor.filter((v) => v !== id) : [...valor, id])
  }

  const criarGrupo = async () => {
    const nome = busca.trim()
    if (!nome || criando) return
    setCriando(true)
    try {
      const novo = await criarGrupoContatos(nome)
      // Já entra marcado para o contato (grava ao salvar o formulário)
      if (!valor.includes(novo.id)) onChange([...valor, novo.id])
      // Entra na lista na hora (sem esperar nova busca)
      setGrupos((atual) => (atual.some((g) => g.id === novo.id) ? atual : [...atual, novo]))
      toast({ title: `Grupo "${novo.nome}" criado e vinculado ao contato.` })
      setBusca('')
    } catch (err) {
      const status = (err as { status?: number } | null)?.status
      toast({
        title: 'Erro ao criar grupo',
        description: status ? `HTTP ${status}` : undefined,
        variant: 'destructive',
      })
    } finally {
      setCriando(false)
    }
  }

  // Escolhidos SEMPRE visíveis: resolvidos do conjunto completo, não do
  // resultado da busca (busca digitada não esconde badge).
  const mapaGrupos = new Map(grupos.map((g) => [g.id, g]))
  const escolhidos = valor.map((id) => mapaGrupos.get(id) || { id, nome: 'Grupo' })

  const termo = normalizar(buscaDebounced)
  const opcoesFiltradas = termo ? grupos.filter((g) => normalizar(g.nome).includes(termo)) : grupos
  const nomeExatoJaExiste = grupos.some((g) => normalizar(g.nome) === normalizar(busca))

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={rotuloId} className="text-xs font-semibold text-[#5B6470] block">
          Grupos de Contatos
        </label>
        {valor.length > 0 && (
          <span className="text-[10px] text-[#0F766E] font-medium">
            {valor.length} {valor.length === 1 ? 'selecionado' : 'selecionados'}
          </span>
        )}
      </div>

      {/* Escolhidos: badges removíveis, sempre visíveis (em edição, os grupos
          atuais do contato — independem da busca digitada) */}
      {escolhidos.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5" aria-live="polite">
          {escolhidos.map((g) => (
            <Badge
              key={g.id}
              className="bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20 text-[10px] font-medium gap-1 max-w-full"
            >
              <Users className="w-3 h-3 shrink-0" />
              <span className="truncate max-w-40">{g.nome}</span>
              {!disabled && (
                <button
                  type="button"
                  onClick={() => alternar(g.id)}
                  aria-label={`Remover o contato do grupo ${g.nome}`}
                  className="ml-0.5 rounded-full hover:bg-[#0F766E]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40"
                >
                  ×
                </button>
              )}
            </Badge>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#5B6470]" />
        <Input
          id={rotuloId}
          disabled={disabled}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar grupo ou criar novo…"
          autoComplete="off"
          className="pl-9 text-xs h-9 border-[#E5E1D8]"
          aria-describedby={listaId}
          aria-autocomplete="list"
        />
      </div>

      {/* Opções: multi-seleção + criação ali mesmo */}
      <div
        id={listaId}
        role="listbox"
        aria-label="Grupos de contatos disponíveis"
        aria-multiselectable
        className="max-h-44 overflow-y-auto rounded-lg border border-[#E5E1D8] divide-y divide-[#E5E1D8]/60 bg-white"
      >
        {carregando ? (
          <div className="flex items-center gap-2 p-3 text-xs text-[#5B6470]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando grupos…
          </div>
        ) : erro ? (
          <div className="p-3 text-xs text-red-600">
            Erro ao carregar os grupos. Feche e reabra o formulário para tentar de novo.
          </div>
        ) : opcoesFiltradas.length === 0 ? (
          <p className="p-3 text-xs text-[#5B6470]">
            Nenhum grupo encontrado
            {busca ? ' para a busca' : ''}. Crie um novo abaixo.
          </p>
        ) : (
          opcoesFiltradas.map((g) => {
            const marcado = valor.includes(g.id)
            return (
              <button
                key={g.id}
                type="button"
                role="option"
                aria-selected={marcado}
                disabled={disabled}
                onClick={() => alternar(g.id)}
                className={classeOpcao(marcado)}
              >
                <span className="truncate flex-1 min-w-0">{g.nome}</span>
                <span className="text-[10px] text-[#5B6470] shrink-0">
                  {g.itens_contatos?.length || 0}
                </span>
                {marcado && <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />}
              </button>
            )
          })
        )}
      </div>

      {/* Criar grupo ali mesmo, sem sair do formulário */}
      {busca.trim() && !nomeExatoJaExiste && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled || criando}
          onClick={criarGrupo}
          className="w-full h-8 text-[11px] border-[#0F766E]/30 text-[#0F766E] hover:bg-[#0F766E]/10 gap-1.5"
        >
          {criando ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Plus className="w-3.5 h-3.5" />
          )}
          Criar grupo “{busca.trim()}” e vincular ao contato
        </Button>
      )}
    </div>
  )
}

/** Classe do item de opção (marcado em destaque, teclado com ring visível). */
function classeOpcao(marcado: boolean) {
  return [
    'w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F766E]/40',
    marcado ? 'bg-[#0F766E]/10 text-[#0F766E] font-semibold' : 'hover:bg-[#F5F3EE] text-[#1A1D21]',
  ].join(' ')
}
