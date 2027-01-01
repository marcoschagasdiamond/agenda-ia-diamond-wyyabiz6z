import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Contato, Lista, Projeto, Negocio } from '@/types'
import {
  Plus,
  Upload,
  Search,
  Mail,
  Phone,
  Building,
  ArrowRight,
  Pencil,
  UserMinus,
  Loader2,
  FolderKanban,
  UserRoundPlus,
  UsersRound,
  AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useToast } from '@/hooks/use-toast'
import { ModalImportarContatos } from '@/components/contatos/ModalImportarContatos'
import { ModalEditarContato } from '@/components/contatos/ModalEditarContato'
import { PainelGruposContatos } from '@/components/contatos/PainelGruposContatos'
import { ModalAdicionarContatoGrupo } from '@/components/contatos/ModalAdicionarContatoGrupo'
import {
  ModalGrupoMembros,
  type ModoModalGrupoMembros,
} from '@/components/contatos/ModalGrupoMembros'
import { useNavegacao } from '@/contexts/NavegacaoContext'
import { listarGruposContatos, removerContatoDoGrupo } from '@/services/gruposContatos'
import { listarContatosDaPagina } from '@/services/buscaContatosParaGrupo'
import { diamondApi } from '@/services/diamondApi'

const PER_PAGE = 24

export default function Contatos() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { modalNovoContatoPendente, setModalNovoContatoPendente } = useNavegacao()

  // Paginação server-side da listagem principal — a base tem milhares de
  // registros e NUNCA é carregada de uma vez.
  const [contatos, setContatos] = useState<Contato[]>([])
  const [pagina, setPagina] = useState(1)
  const [totalPaginas, setTotalPaginas] = useState(1)
  const [totalContatos, setTotalContatos] = useState(0)
  const [carregandoContatos, setCarregandoContatos] = useState(true)
  const [busca, setBusca] = useState('')
  const [buscaAplicada, setBuscaAplicada] = useState('')
  // Erro real do último carregamento (com status HTTP) — a lista NUNCA fica
  // vazia silenciosamente: os dados já renderizados são mantidos (padrão da
  // Folha, 0.0.168) e o usuário pode tentar de novo.
  const [erroContatos, setErroContatos] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)

  const [projetos, setProjetos] = useState<Projeto[]>([])
  const [negocios, setNegocios] = useState<Negocio[]>([])

  // Grupos (coleção listas, tipo 'contatos') e grupo selecionado no painel
  const [grupos, setGrupos] = useState<Lista[]>([])
  const [grupoSelecionadoId, setGrupoSelecionadoId] = useState('')
  const grupoSelecionado = useMemo(
    () => grupos.find((g) => g.id === grupoSelecionadoId) || null,
    [grupos, grupoSelecionadoId],
  )

  // Modal Criar / Editar Contato
  const [modalOpen, setModalOpen] = useState(false)
  const [modalModo, setModalModo] = useState<'criar' | 'editar'>('criar')
  const [contatoEditando, setContatoEditando] = useState<Contato | null>(null)

  // Modal Importar Contatos (.vcf e .csv)
  const [modalImportarOpen, setModalImportarOpen] = useState(false)

  // Modal Adicionar contatos ao grupo selecionado
  const [modalAdicionarOpen, setModalAdicionarOpen] = useState(false)
  // Modal "+ Grupo" / marcação múltipla de membros (criar grupo ou adicionar
  // vários de uma vez ao grupo selecionado)
  const [modalGrupoMembrosOpen, setModalGrupoMembrosOpen] = useState(false)
  const [modoGrupoMembros, setModoGrupoMembros] = useState<ModoModalGrupoMembros>('criar')
  const [removendoId, setRemovendoId] = useState<string | null>(null)

  // Em telas pequenas (< lg) o painel de grupos abre em sheet/drawer — a coluna
  // fixa some (hidden lg:block) e sem isso não haveria como acessar os grupos.
  const [sheetGruposOpen, setSheetGruposOpen] = useState(false)

  const carregarGrupos = async () => {
    try {
      setGrupos(await listarGruposContatos())
    } catch (err) {
      console.error(err)
    }
  }

  // Listagem principal paginada: busca e filtro de grupo são aplicados NO
  // SERVIDOR (filtro do grupo via back-relation listas_via_itens_contatos).
  useEffect(() => {
    if (!busca.trim()) {
      setBuscaAplicada('')
      return
    }
    const t = setTimeout(() => setBuscaAplicada(busca.trim()), 350)
    return () => clearTimeout(t)
  }, [busca])

  useEffect(() => {
    let ativo = true
    setCarregandoContatos(true)
    listarContatosDaPagina(grupoSelecionadoId || null, buscaAplicada, pagina, PER_PAGE)
      .then((res) => {
        if (!ativo) return
        setContatos(res.itens)
        setTotalPaginas(Math.max(1, res.totalPaginas))
        setTotalContatos(res.total)
        setErroContatos(null)
      })
      .catch((err) => {
        if (!ativo) return
        const status = (err as { status?: number } | null)?.status
        const mensagem = (err as Error | null)?.message || 'erro desconhecido'
        setErroContatos(
          `Falha ao consultar os contatos${status ? ` (HTTP ${status})` : ''}: ${mensagem}`,
        )
        // Mantém contatos, total e paginação já renderizados — não zera nada.
      })
      .finally(() => {
        if (ativo) setCarregandoContatos(false)
      })
    return () => {
      ativo = false
    }
  }, [buscaAplicada, pagina, grupoSelecionadoId, recarga])

  useEffect(() => {
    const carregar = async () => {
      try {
        const [p, n] = await Promise.all([diamondApi.listProjetos(), diamondApi.listNegocios()])
        setProjetos(p)
        setNegocios(n)
      } catch (err) {
        console.error(err)
      }
    }
    carregar()
    carregarGrupos()
  }, [])

  const abrirCriarContato = () => {
    setContatoEditando(null)
    setModalModo('criar')
    setModalOpen(true)
    // Coluna contextual já consumiu o pedido de "+ Novo" — reseta.
    setModalNovoContatoPendente(false)
  }

  // "+ Novo" da coluna contextual de contatos: abre o modal de criação NA
  // MESMA tela (nunca navegar para /contatos/:id).
  useEffect(() => {
    if (modalNovoContatoPendente) abrirCriarContato()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalNovoContatoPendente])

  /** "+ Grupo" no topo: cria grupo e marca vários membros de uma vez. */
  const abrirCriarGrupo = () => {
    setModoGrupoMembros('criar')
    setModalGrupoMembrosOpen(true)
  }

  /** Marcação múltipla de membros para o grupo já selecionado. */
  const abrirAdicionarVarios = () => {
    setModoGrupoMembros('adicionar')
    setModalGrupoMembrosOpen(true)
  }

  const abrirEditarContato = (c: Contato, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    setContatoEditando(c)
    setModalModo('editar')
    setModalOpen(true)
  }

  const recarregarContatos = () => {
    setRecarga((r) => r + 1)
    setPagina(1)
  }

  const selecionarGrupo = (id: string) => {
    setGrupoSelecionadoId(id)
    setPagina(1)
  }

  /** Seleciona o grupo a partir do sheet mobile e fecha o drawer. */
  const selecionarGrupoNoSheet = (id: string) => {
    selecionarGrupo(id)
    setSheetGruposOpen(false)
  }

  const removerDoGrupo = async (ct: Contato, e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    if (!grupoSelecionadoId || !grupoSelecionado) return
    setRemovendoId(ct.id)
    try {
      await removerContatoDoGrupo(grupoSelecionadoId, ct.id)
      toast({ title: `${ct.nome} removido do grupo "${grupoSelecionado.nome}".` })
      await carregarGrupos()
    } catch {
      toast({ title: 'Erro ao remover contato do grupo', variant: 'destructive' })
    } finally {
      setRemovendoId(null)
    }
  }

  return (
    <div className="flex items-start gap-6">
      {/* Coluna lateral de grupos (modelo DiamondGroup) */}
      <div className="hidden lg:block w-64 shrink-0">
        <PainelGruposContatos
          grupos={grupos}
          selecionadoId={grupoSelecionadoId}
          onSelecionar={selecionarGrupo}
          onGruposMudaram={carregarGrupos}
        />
      </div>

      {/* Botão de grupos — apenas fora de lg (o painel fixo assume em lg+) */}
      <Button
        variant="outline"
        size="sm"
        onClick={() => setSheetGruposOpen(true)}
        aria-label="Abrir grupos de contatos"
        className="lg:hidden fixed bottom-4 right-4 z-50 h-11 px-4 rounded-full bg-white border-[#E5E1D8] shadow-md gap-1.5 text-xs font-medium"
      >
        <FolderKanban className="w-4 h-4 text-[#0F766E]" />
        Grupos
        {grupoSelecionado && (
          <Badge className="bg-[#0F766E] text-white border-none text-[10px] px-1.5">
            {grupos.find((g) => g.id === grupoSelecionadoId)?.nome}
          </Badge>
        )}
      </Button>

      {/* Sheet mobile: mesmo painel, mesmas ações (criar/renomear/excluir/selecionar) */}
      <Sheet open={sheetGruposOpen} onOpenChange={setSheetGruposOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Grupos de contatos</SheetTitle>
          </SheetHeader>
          <PainelGruposContatos
            grupos={grupos}
            selecionadoId={grupoSelecionadoId}
            onSelecionar={selecionarGrupoNoSheet}
            onGruposMudaram={carregarGrupos}
          />
        </SheetContent>
      </Sheet>

      <div className="flex-1 min-w-0 space-y-6">
        {/* Top Header */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E1D8] shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[#1A1D21]">
                Contatos & Pessoas Chave
              </h1>
              <Badge className="bg-[#0F766E]/10 text-[#0F766E] border-none text-[11px] font-semibold">
                {totalContatos} {grupoSelecionado ? 'no grupo' : 'Cadastrados'}
              </Badge>
            </div>
            <p className="text-xs text-[#5B6470] mt-1">
              {grupoSelecionado ? (
                <span className="inline-flex items-center gap-1">
                  <FolderKanban className="w-3.5 h-3.5 text-[#0F766E]" />
                  Exibindo apenas os contatos do grupo <strong>{grupoSelecionado.nome}</strong>.
                </span>
              ) : (
                'Mantenha o histórico e contexto de conversas de cada contato conectado a projetos e demandas.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {grupoSelecionado && (
              <Button
                size="sm"
                onClick={abrirAdicionarVarios}
                className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs h-9 px-4 font-medium shadow-sm gap-1.5"
              >
                <UsersRound className="w-4 h-4" />
                Adicionar vários
              </Button>
            )}
            {grupoSelecionado && (
              <Button
                size="sm"
                onClick={() => setModalAdicionarOpen(true)}
                className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs h-9 px-4 font-medium shadow-sm gap-1.5"
              >
                <UserRoundPlus className="w-4 h-4" />
                Adicionar contatos
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalImportarOpen(true)}
              className="text-xs h-9 border-[#E5E1D8] gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[#5B6470]" />
              Importar Contatos (.vcf / .csv)
            </Button>
            <Button
              size="sm"
              onClick={abrirCriarContato}
              className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs h-9 px-4 font-medium shadow-sm gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Novo Contato
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={abrirCriarGrupo}
              className="text-xs h-9 border-[#0F766E]/40 text-[#0F766E] hover:bg-[#0F766E]/10 gap-1.5"
            >
              <FolderKanban className="w-4 h-4" />
              Grupo
            </Button>
          </div>
        </div>

        {/* Busca */}
        <div className="relative max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-[#5B6470]" />
          <Input
            placeholder="Buscar por nome, empresa ou e-mail..."
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value)
              setPagina(1)
            }}
            className="pl-9 text-xs h-8 bg-white border-[#E5E1D8]"
            aria-label="Buscar contatos"
          />
        </div>

        {/* Aviso de erro: mensagem real + Tentar novamente (nunca lista vazia silenciosa) */}
        {erroContatos && !carregandoContatos && (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border border-red-200 bg-red-50"
          >
            <div className="flex items-start gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Erro ao carregar os contatos</p>
                <p className="mt-0.5 break-words">{erroContatos}</p>
                {contatos.length > 0 && (
                  <p className="mt-0.5 text-red-700/80">Os contatos já exibidos foram mantidos.</p>
                )}
              </div>
            </div>
            <Button
              size="sm"
              onClick={recarregarContatos}
              className="bg-red-600 hover:bg-red-700 text-white text-xs h-8 shrink-0"
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {/* Grid de Contatos */}
        {carregandoContatos ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-[#5B6470]">
            <Loader2 className="w-4 h-4 animate-spin" />
            Carregando contatos…
          </div>
        ) : contatos.length === 0 && !erroContatos ? (
          <div className="py-16 text-center text-sm text-[#5B6470]">
            {buscaAplicada ? (
              <>Nenhum contato encontrado para “{buscaAplicada}”.</>
            ) : grupoSelecionado ? (
              <>Este grupo ainda não tem contatos. Use “Adicionar contatos” para preenchê-lo.</>
            ) : (
              <>Nenhum contato cadastrado ainda.</>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-4">
            {contatos.map((ct) => (
              <div
                key={ct.id}
                onClick={() => navigate(`/contatos/${ct.id}`)}
                className="p-4 rounded-xl bg-white border border-[#E5E1D8] shadow-xs diamond-card-hover cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#1A1D21] line-clamp-1">{ct.nome}</h3>
                      <p className="text-xs text-[#5B6470]">
                        {ct.cargo || 'Contato'} {ct.empresa && `• ${ct.empresa}`}
                      </p>
                    </div>
                    <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                      {ct.origem || 'manual'}
                    </Badge>
                  </div>

                  <div className="space-y-1 my-3 text-xs text-[#5B6470]">
                    {ct.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        <span className="truncate">{ct.email}</span>
                      </div>
                    )}
                    {ct.telefone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#0F766E] shrink-0" />
                        <span className="truncate">{ct.telefone}</span>
                      </div>
                    )}
                  </div>

                  {ct.contexto_resumido && (
                    <div className="bg-[#F4F2EE]/50 p-2 rounded text-[11px] text-[#5B6470] line-clamp-2 border border-[#E5E1D8]/50">
                      {ct.contexto_resumido}
                    </div>
                  )}
                </div>

                <div className="pt-3 mt-3 border-t border-[#E5E1D8]/60 flex items-center justify-between text-xs text-[#0F766E] font-medium">
                  <span className="flex items-center gap-1">
                    Abrir histórico e demandas
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                  <span className="flex items-center gap-1">
                    {grupoSelecionado && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={removendoId === ct.id}
                        onClick={(e) => removerDoGrupo(ct, e)}
                        className="h-6 px-2 text-[11px] text-[#5B6470] hover:text-red-600 hover:bg-red-50 gap-1 rounded"
                        aria-label={`Remover ${ct.nome} do grupo ${grupoSelecionado.nome}`}
                      >
                        {removendoId === ct.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <UserMinus className="w-3 h-3" />
                        )}
                        <span>Remover</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => abrirEditarContato(ct, e)}
                      className="h-6 px-2 text-[11px] text-[#5B6470] hover:text-[#0F766E] hover:bg-[#0F766E]/10 gap-1 rounded"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </Button>
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Paginação server-side */}
        {totalPaginas > 1 && (
          <div className="flex items-center justify-center gap-4 pt-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagina <= 1 || carregandoContatos}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
              className="text-xs h-8"
            >
              Anterior
            </Button>
            <span className="text-xs text-[#5B6470]">
              Página {pagina} de {totalPaginas} — {totalContatos} contatos
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={pagina >= totalPaginas || carregandoContatos}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
              className="text-xs h-8"
            >
              Próxima
            </Button>
          </div>
        )}

        {/* Modal Criar / Editar Contato */}
        <ModalEditarContato
          open={modalOpen}
          onOpenChange={setModalOpen}
          contato={contatoEditando}
          modo={modalModo}
          projetosDisponiveis={projetos}
          onSalvo={() => recarregarContatos()}
        />

        {/* Modal Importar Contatos (.vcf / .csv) */}
        <ModalImportarContatos
          open={modalImportarOpen}
          onOpenChange={setModalImportarOpen}
          contatosExistentes={contatos}
          onSucesso={() => {
            setPagina(1)
            setBuscaAplicada('')
            setBusca('')
            recarregarContatos()
          }}
        />

        {/* Modal Adicionar contatos ao grupo */}
        {grupoSelecionado && (
          <ModalAdicionarContatoGrupo
            open={modalAdicionarOpen}
            onOpenChange={setModalAdicionarOpen}
            grupo={grupoSelecionado}
            idsMembros={grupoSelecionado.itens_contatos || []}
            onAdicionado={carregarGrupos}
          />
        )}

        {/* Modal "+ Grupo" / marcação múltipla de membros */}
        <ModalGrupoMembros
          open={modalGrupoMembrosOpen}
          onOpenChange={setModalGrupoMembrosOpen}
          modo={modoGrupoMembros}
          grupo={modoGrupoMembros === 'adicionar' ? grupoSelecionado : null}
          idsMembros={
            modoGrupoMembros === 'adicionar' ? grupoSelecionado?.itens_contatos || [] : []
          }
          onSalvo={(grupoId) => {
            carregarGrupos()
            if (modoGrupoMembros === 'adicionar') {
              recarregarContatos()
            } else if (grupoId) {
              selecionarGrupo(grupoId)
            }
          }}
        />
      </div>
    </div>
  )
}
