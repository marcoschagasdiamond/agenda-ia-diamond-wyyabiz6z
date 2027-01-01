// Seção "Grupos" da página do contato (/contatos/:id), FORA do modal de
// edição: mostra os grupos atuais do contato como badges (SEMPRE visíveis,
// mesmo com busca digitada), campo de busca com filtro SERVER-SIDE paginado
// (sem busca não há lista de todos os grupos — poucos resultados apenas) e
// criação de grupo novo ali mesmo — gravando NA HORA via salvarGruposDoContato
// (read-modify-write de itens_contatos, nunca escrita direta).
import { useEffect, useId, useState } from 'react'
import { Check, Loader2, Plus, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'
import pb from '@/lib/pocketbase/client'
import type { Lista } from '@/types'
import {
  buscarGruposContatosPorNome,
  criarGrupoContatos,
  gruposDoContato,
  listarGruposContatos,
  salvarGruposDoContato,
} from '@/services/gruposContatos'

interface SecaoGruposContatoProps {
  contatoId: string
}

const RESULTADOS_POR_BUSCA = 50
// Primeira página com a busca vazia: poucos resultados, nunca "todos de uma
// vez" — para ver o resto, o usuário digita e o servidor filtra.
const PRIMEIRA_PAGINA = 8

function normalizar(texto: string) {
  return texto.trim().toLowerCase()
}

export function SecaoGruposContato({ contatoId }: SecaoGruposContatoProps) {
  const { toast } = useToast()
  const rotuloId = useId()
  const listaId = useId()

  // Grupos atuais do contato (ids) — viram badges SEMPRE visíveis.
  const [marcados, setMarcados] = useState<string[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(false)

  const [busca, setBusca] = useState('')
  const [buscaDebounced, setBuscaDebounced] = useState('')
  // Página atual do resultado da busca server-side (paginada): até 50 com
  // termo, poucos com a busca vazia — nunca "todos de uma vez".
  const [grupos, setGrupos] = useState<Lista[]>([])
  const [buscando, setBuscando] = useState(false)
  const [buscaErro, setBuscaErro] = useState(false)
  // Nomes dos grupos marcados que não vieram na página atual (badge com nome
  // real em vez do genérico "Grupo").
  const [nomesExtra, setNomesExtra] = useState<Record<string, string>>({})
  const [salvandoId, setSalvandoId] = useState<string | null>(null)
  const [criando, setCriando] = useState(false)

  // Debounce da busca (350ms, padrão do app)
  useEffect(() => {
    const t = setTimeout(() => setBuscaDebounced(busca.trim()), 350)
    return () => clearTimeout(t)
  }, [busca])

  // Busca SEMPRE no servidor: com termo, filtra por nome; sem termo, apenas a
  // primeira página (limitada, nunca "todos").
  useEffect(() => {
    let vigente = true
    setBuscando(true)
    setBuscaErro(false)
    const pedido = buscaDebounced
      ? buscarGruposContatosPorNome(buscaDebounced, RESULTADOS_POR_BUSCA)
      : listarGruposContatos(PRIMEIRA_PAGINA)
    pedido
      .then((res) => {
        if (vigente) setGrupos(res)
      })
      .catch(() => {
        if (vigente) setBuscaErro(true)
      })
      .finally(() => {
        if (vigente) setBuscando(false)
      })
    return () => {
      vigente = false
    }
  }, [buscaDebounced])

  const recarregar = async () => {
    setCarregando(true)
    setErro(false)
    try {
      setMarcados(await gruposDoContato(contatoId))
    } catch {
      setErro(true)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    recarregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contatoId])

  // Marca/desmarca e grava NA HORA (read-modify-write de itens_contatos)
  const alternar = async (grupoId: string) => {
    if (salvandoId) return
    const novos = marcados.includes(grupoId)
      ? marcados.filter((id) => id !== grupoId)
      : [...marcados, grupoId]
    const antes = marcados
    setMarcados(novos)
    setSalvandoId(grupoId)
    try {
      await salvarGruposDoContato(novos, antes, contatoId)
      const nome = grupos.find((g) => g.id === grupoId)?.nome || nomesExtra[grupoId] || 'grupo'
      toast({
        title: novos.includes(grupoId)
          ? `Contato adicionado ao grupo ${nome}.`
          : `Contato removido do grupo ${nome}.`,
      })
    } catch (err) {
      setMarcados(antes)
      const status = (err as { status?: number } | null)?.status
      toast({
        title: 'Erro ao salvar os grupos do contato',
        description: status ? `HTTP ${status}` : undefined,
        variant: 'destructive',
      })
    } finally {
      setSalvandoId(null)
    }
  }

  // Cria o grupo e já vincula o contato a ele, gravando na hora
  const criarGrupo = async () => {
    const nome = busca.trim()
    if (!nome || criando || salvandoId) return
    setCriando(true)
    try {
      const novo = await criarGrupoContatos(nome)
      const novos = [...marcados, novo.id]
      setMarcados(novos)
      await salvarGruposDoContato(novos, marcados, contatoId)
      toast({ title: `Grupo "${novo.nome}" criado e vinculado ao contato.` })
      setBusca('')
    } catch (err) {
      const status = (err as { status?: number } | null)?.status
      toast({
        title: 'Erro ao criar grupo',
        description: status ? `HTTP ${status}` : undefined,
        variant: 'destructive',
      })
      await recarregar()
    } finally {
      setCriando(false)
    }
  }

  const mapaGrupos = new Map(grupos.map((g) => [g.id, g]))
  // Grupos atuais SEMPRE visíveis como badges (não dependem da busca): nome
  // real da página carregada, do cache de nomes ou getOne individual.
  const atuais = marcados.map(
    (id) =>
      mapaGrupos.get(id) || (nomesExtra[id] ? { id, nome: nomesExtra[id] } : { id, nome: 'Grupo' }),
  )

  // Resolve o nome dos marcados que não estão na página carregada (getOne,
  // apenas os que faltam — nunca a coleção inteira).
  useEffect(() => {
    const faltando = marcados.filter((id) => !mapaGrupos.has(id) && nomesExtra[id] === undefined)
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
    // mapaGrupos/nomesExtra derivados — marcados é o gatilho real.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marcados])

  const nomeExatoJaExiste = grupos.some((g) => normalizar(g.nome) === normalizar(busca))

  return (
    <Card className="border-[#E5E1D8] bg-white shadow-xs">
      <CardHeader className="pb-3 border-b border-[#E5E1D8]/60">
        <CardTitle className="text-sm font-bold text-[#1A1D21] flex items-center gap-2">
          <Users className="w-4 h-4 text-[#0F766E]" />
          Grupos do Contato
          {marcados.length > 0 && (
            <span className="text-[10px] font-medium text-[#0F766E]">
              ({marcados.length} {marcados.length === 1 ? 'grupo' : 'grupos'})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="p-4 space-y-3">
        {carregando ? (
          <div className="flex items-center gap-2 py-2 text-xs text-[#5B6470]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando grupos…
          </div>
        ) : erro ? (
          <div className="flex items-center justify-between gap-2 py-2 text-xs text-red-600">
            <span>Erro ao carregar os grupos.</span>
            <Button variant="outline" size="sm" className="h-7 text-[11px]" onClick={recarregar}>
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            {/* Grupos atuais: badges removíveis, sempre visíveis */}
            <div className="flex flex-wrap gap-1.5" aria-live="polite">
              {atuais.length === 0 ? (
                <p className="text-xs text-[#5B6470]">
                  Este contato não pertence a nenhum grupo ainda. Busque abaixo ou crie um novo.
                </p>
              ) : (
                atuais.map((g) => (
                  <Badge
                    key={g.id}
                    className="bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20 text-[10px] font-medium gap-1 max-w-full"
                  >
                    <Users className="w-3 h-3 shrink-0" />
                    <span className="truncate max-w-40">{g.nome}</span>
                    <button
                      type="button"
                      onClick={() => alternar(g.id)}
                      disabled={!!salvandoId || criando}
                      aria-label={`Remover o contato do grupo ${g.nome}`}
                      className="ml-0.5 rounded-full hover:bg-[#0F766E]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40 disabled:opacity-50"
                    >
                      ×
                    </button>
                  </Badge>
                ))
              )}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#5B6470]" />
              <Input
                id={rotuloId}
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
              {buscando ? (
                <div className="flex items-center gap-2 p-3 text-xs text-[#5B6470]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando grupos…
                </div>
              ) : buscaErro ? (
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
                  const marcado = marcados.includes(g.id)
                  return (
                    <button
                      key={g.id}
                      type="button"
                      role="option"
                      aria-selected={marcado}
                      disabled={!!salvandoId || criando}
                      onClick={() => alternar(g.id)}
                      className={classeOpcao(marcado)}
                    >
                      <span className="truncate flex-1 min-w-0">{g.nome}</span>
                      <span className="text-[10px] text-[#5B6470] shrink-0">
                        {g.itens_contatos?.length || 0}
                      </span>
                      {salvandoId === g.id ? (
                        <Loader2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0 animate-spin" />
                      ) : (
                        marcado && <Check className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                      )}
                    </button>
                  )
                })
              )}
            </div>

            {/* Criar grupo ali mesmo, gravando o vínculo na hora */}
            {busca.trim() && !nomeExatoJaExiste && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={criando || !!salvandoId}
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
          </>
        )}
      </CardContent>
    </Card>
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
