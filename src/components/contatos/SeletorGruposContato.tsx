// Seletor de grupos de contatos para o formulário de contato — busca com
// filtro server-side (paginação), multi-seleção com badges APENAS dos grupos
// escolhidos (mais os já vinculados ao contato) e criação de grupo novo ali
// mesmo. Com a busca vazia NÃO há lista de grupos: só o campo de busca e o
// botão de criar. Vínculos gravam ao salvar via salvarGruposDoContato
// (read-modify-write de itens_contatos — nunca escrita direta).
import { useEffect, useId, useState } from 'react'
import { Check, Loader2, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/hooks/use-toast'
import type { Lista } from '@/types'
import pb from '@/lib/pocketbase/client'
import {
  buscarGruposContatosPorNome,
  criarGrupoContatos,
  listarGruposContatos,
} from '@/services/gruposContatos'

interface SeletorGruposContatoProps {
  disabled?: boolean
  /** Grupos já marcados (ids) — em edição, os atuais do contato. */
  valor: string[]
  onChange: (ids: string[]) => void
}

const RESULTADOS_POR_BUSCA = 50
// Primeira página com a busca vazia: poucos resultados, nunca "todos de uma
// vez" — para ver o resto, o usuário digita e o servidor filtra.
const PRIMEIRA_PAGINA = 8

function normalizar(texto: string) {
  return texto.trim().toLowerCase()
}

export function SeletorGruposContato({ disabled, valor, onChange }: SeletorGruposContatoProps) {
  const { toast } = useToast()
  const rotuloId = useId()
  const listaId = useId()

  const [busca, setBusca] = useState('')
  const [buscaDebounced, setBuscaDebounced] = useState('')
  // Resultado da busca server-side (paginada): até 50 com termo digitado,
  // poucos (PRIMEIRA_PAGINA) com a busca vazia — nunca "todos de uma vez".
  const [grupos, setGrupos] = useState<Lista[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState(false)
  const [criando, setCriando] = useState(false)
  // Nomes dos grupos marcados que não vieram na página atual (badge com nome
  // real em vez do genérico "Grupo").
  const [nomesExtra, setNomesExtra] = useState<Record<string, string>>({})

  // Debounce da busca (350ms, padrão do app)
  useEffect(() => {
    const t = setTimeout(() => setBuscaDebounced(busca.trim()), 350)
    return () => clearTimeout(t)
  }, [busca])

  // Busca SEMPRE no servidor: com termo, filtra por nome; sem termo, carrega
  // apenas a primeira página (limitado, nunca "todos").
  useEffect(() => {
    let vigente = true
    setCarregando(true)
    setErro(false)
    const pedido = buscaDebounced
      ? buscarGruposContatosPorNome(buscaDebounced, RESULTADOS_POR_BUSCA)
      : listarGruposContatos(PRIMEIRA_PAGINA)
    pedido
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
  }, [buscaDebounced])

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

  // Escolhidos SEMPRE visíveis, resolvidos do resultado atual da busca; os
  // grupos já vinculados ao contato continuam como badges mesmo com a busca
  // digitada (nome genérico "Grupo" só enquanto o nome individual carrega).
  const mapaGrupos = new Map(grupos.map((g) => [g.id, g]))
  const escolhidos = valor.map(
    (id) =>
      mapaGrupos.get(id) || (nomesExtra[id] ? { id, nome: nomesExtra[id] } : { id, nome: 'Grupo' }),
  )

  // Resolve o nome dos marcados que não estão na página carregada (getOne,
  // apenas os que faltam — nunca a coleção inteira).
  useEffect(() => {
    const faltando = valor.filter((id) => !mapaGrupos.has(id) && nomesExtra[id] === undefined)
    if (faltando.length === 0) return
    let vigente = true
    Promise.all(
      faltando.map((id) =>
        pb
          .collection('listas')
          .getOne<Lista>(id, { fields: 'id,nome' })
          .then((g) => [id, g.nome] as const)
          .catch(() => [id, 'Grupo'] as const),
      ),
    ).then((pares) => {
      if (vigente) setNomesExtra((atual) => ({ ...atual, ...Object.fromEntries(pares) }))
    })
    return () => {
      vigente = false
    }
    // mapaGrupos/nomesExtra derivados — valor é o gatilho real.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor])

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
          placeholder="Buscar grupo para vincular…"
          autoComplete="off"
          className="pl-9 text-xs h-9 border-[#E5E1D8]"
          aria-describedby={listaId}
          aria-autocomplete="list"
        />
      </div>

      {/* Opções: só a página atual da busca no servidor (nunca todos de uma vez) */}
      <div
        id={listaId}
        role="listbox"
        aria-label="Grupos de contatos correspondentes à busca"
        aria-multiselectable
        className="max-h-44 overflow-y-auto rounded-lg border border-[#E5E1D8] divide-y divide-[#E5E1D8]/60 bg-white"
      >
        {carregando ? (
          <div className="flex items-center gap-2 p-3 text-xs text-[#5B6470]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando grupos…
          </div>
        ) : erro ? (
          <div className="p-3 text-xs text-red-600">
            Erro ao buscar os grupos. Digite novamente para tentar de novo.
          </div>
        ) : grupos.length === 0 ? (
          <p className="p-3 text-xs text-[#5B6470]">
            {buscaDebounced
              ? 'Nenhum grupo encontrado para a busca. Crie um novo abaixo.'
              : 'Nenhum grupo ainda. Digite um nome para criar o primeiro.'}
          </p>
        ) : (
          grupos.map((g) => {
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
