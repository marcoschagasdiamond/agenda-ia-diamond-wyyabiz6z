// Painel lateral de grupos de contatos em /contatos — padrão DiamondGroup
// (segunda coluna com a lista de grupos, criar/renomear/excluir, clicar seleciona
// e filtra a listagem). Grupos ficam na coleção `listas` tipo 'contatos'.
import { useEffect, useRef, useState } from 'react'
import { Check, Loader2, MoreVertical, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'
import type { Lista } from '@/types'
import {
  criarGrupoContatos,
  excluirGrupoContatos,
  renomearGrupoContatos,
} from '@/services/gruposContatos'

interface PainelGruposContatosProps {
  grupos: Lista[]
  selecionadoId: string // '' = Todos os contatos
  onSelecionar: (id: string) => void
  onGruposMudaram: () => void
}

/** Cabeçalho do painel: título, contagem e botão '+ Grupo' bem visível. */
function CabecalhoPainel({ total, onCriar }: { total: number; onCriar: () => void }) {
  return (
    <div className="px-3 py-3 border-b border-[#E5E1D8] space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#1A1D21]">Grupos</h2>
          <p className="text-[10px] text-[#5B6470]">{total} grupos de contatos</p>
        </div>
      </div>
      {/* '+ Grupo': destaque cheio, um clique para criar (pedido do usuário) */}
      <Button
        onClick={onCriar}
        aria-label="Criar novo grupo de contatos"
        className="w-full h-9 text-xs font-semibold bg-[#0F766E] hover:bg-[#0D5C56] text-white shadow-sm gap-1.5"
      >
        <Plus className="w-4 h-4" />
        Grupo
      </Button>
    </div>
  )
}

/** Item "Todos os contatos" — volta à listagem sem filtro de grupo. */
function ItemTodos({
  selecionado,
  onSelecionar,
}: {
  selecionado: boolean
  onSelecionar: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelecionar}
      aria-pressed={selecionado}
      className={cn(
        'w-full flex items-center justify-between gap-2 px-3 py-2 text-xs text-left rounded-md transition-colors',
        'hover:bg-[#F5F3EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40',
        selecionado && 'bg-[#0F766E]/10 text-[#0F766E] font-semibold',
      )}
    >
      <span className="truncate">Todos os contatos</span>
      {selecionado && <Check className="w-3.5 h-3.5 shrink-0" />}
    </button>
  )
}

/** Ações do grupo no menu 3 pontinhos: renomear e excluir. */
function MenuAcoesGrupo({
  grupo,
  onRenomear,
  onExcluir,
}: {
  grupo: Lista
  onRenomear: () => void
  onExcluir: () => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 text-[#5B6470]"
          aria-label={`Ações do grupo ${grupo.nome}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="w-3.5 h-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={onRenomear}>
          <Pencil className="w-3.5 h-3.5 mr-2" /> Renomear
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onExcluir} className="text-red-600 focus:text-red-700">
          <Trash2 className="w-3.5 h-3.5 mr-2" /> Excluir grupo
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function PainelGruposContatos({
  grupos,
  selecionadoId,
  onSelecionar,
  onGruposMudaram,
}: PainelGruposContatosProps) {
  const { toast } = useToast()

  // Modal criar/renomear
  const [modalAberto, setModalAberto] = useState(false)
  const [modoModal, setModoModal] = useState<'criar' | 'renomear'>('criar')
  const [grupoEditando, setGrupoEditando] = useState<Lista | null>(null)
  const [nomeGrupo, setNomeGrupo] = useState('')
  const [salvandoModal, setSalvandoModal] = useState(false)

  // Confirmação de exclusão
  const [grupoExcluindo, setGrupoExcluindo] = useState<Lista | null>(null)
  const [excluindo, setExcluindo] = useState(false)

  const inputNomeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (modalAberto) {
      const t = setTimeout(() => inputNomeRef.current?.focus(), 50)
      return () => clearTimeout(t)
    }
  }, [modalAberto])

  const abrirCriar = () => {
    setModoModal('criar')
    setGrupoEditando(null)
    setNomeGrupo('')
    setModalAberto(true)
  }

  const abrirRenomear = (g: Lista) => {
    setModoModal('renomear')
    setGrupoEditando(g)
    setNomeGrupo(g.nome)
    setModalAberto(true)
  }

  const salvarModal = async (e: React.FormEvent) => {
    e.preventDefault()
    const nome = nomeGrupo.trim()
    if (!nome || salvandoModal) return
    setSalvandoModal(true)
    try {
      if (modoModal === 'criar') {
        await criarGrupoContatos(nome)
        toast({ title: 'Grupo criado com sucesso!' })
      } else if (grupoEditando) {
        await renomearGrupoContatos(grupoEditando.id, nome)
        toast({ title: 'Grupo renomeado com sucesso!' })
      }
      setModalAberto(false)
      onGruposMudaram()
    } catch {
      toast({
        title: modoModal === 'criar' ? 'Erro ao criar grupo' : 'Erro ao renomear grupo',
        variant: 'destructive',
      })
    } finally {
      setSalvandoModal(false)
    }
  }

  const confirmarExclusao = async () => {
    if (!grupoExcluindo || excluindo) return
    setExcluindo(true)
    try {
      await excluirGrupoContatos(grupoExcluindo.id)
      toast({ title: `Grupo "${grupoExcluindo.nome}" excluído. Os contatos foram mantidos.` })
      if (selecionadoId === grupoExcluindo.id) onSelecionar('')
      setGrupoExcluindo(null)
      onGruposMudaram()
    } catch {
      toast({ title: 'Erro ao excluir grupo', variant: 'destructive' })
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <aside
      aria-label="Grupos de contatos"
      className="w-full lg:w-56 shrink-0 rounded-xl border border-[#E5E1D8] bg-white shadow-xs self-start"
    >
      <CabecalhoPainel total={grupos.length} onCriar={abrirCriar} />

      <nav aria-label="Lista de grupos" className="p-1.5 space-y-0.5">
        <ItemTodos selecionado={selecionadoId === ''} onSelecionar={() => onSelecionar('')} />

        {grupos.length === 0 && (
          <p className="px-3 py-4 text-[11px] text-[#5B6470]">
            Nenhum grupo ainda. Crie o primeiro com o botão “+ Grupo”.
          </p>
        )}

        {grupos.map((g) => {
          const ativo = g.id === selecionadoId
          return (
            <div
              key={g.id}
              className={cn(
                'group flex items-center gap-1 rounded-md transition-colors',
                ativo ? 'bg-[#0F766E]/10' : 'hover:bg-[#F5F3EE]',
              )}
            >
              <button
                type="button"
                onClick={() => onSelecionar(g.id)}
                aria-pressed={ativo}
                className={cn(
                  'flex-1 min-w-0 flex items-center gap-2 px-3 py-2 text-xs text-left rounded-md',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40',
                  ativo ? 'text-[#0F766E] font-semibold' : 'text-[#1A1D21]',
                )}
              >
                <span className="truncate flex-1">{g.nome}</span>
                <span className="text-[10px] text-[#5B6470] shrink-0">
                  {g.itens_contatos?.length || 0}
                </span>
              </button>
              <MenuAcoesGrupo
                grupo={g}
                onRenomear={() => abrirRenomear(g)}
                onExcluir={() => setGrupoExcluindo(g)}
              />
            </div>
          )
        })}
      </nav>

      {/* Modal Criar / Renomear grupo */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {modoModal === 'criar' ? 'Novo grupo de contatos' : 'Renomear grupo'}
            </DialogTitle>
            <DialogDescription>
              {modoModal === 'criar'
                ? 'Crie um grupo (ex.: Investidores, Compradores, Família) e depois adicione contatos a ele.'
                : `Novo nome para o grupo “${grupoEditando?.nome}”.`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={salvarModal} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="nome-grupo-contatos" className="text-xs font-medium text-[#5B6470]">
                Nome do grupo
              </label>
              <Input
                id="nome-grupo-contatos"
                ref={inputNomeRef}
                value={nomeGrupo}
                onChange={(e) => setNomeGrupo(e.target.value)}
                placeholder="Ex.: Investidores"
                autoComplete="off"
                className="h-9 text-xs"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="border-[#E5E1D8]"
                onClick={() => setModalAberto(false)}
              >
                <X className="w-3.5 h-3.5 mr-1" /> Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoModal}
                className="bg-[#0F766E] hover:bg-[#0D5C56] text-white"
              >
                {salvandoModal && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {modoModal === 'criar' ? 'Criar grupo' : 'Salvar'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <AlertDialog
        open={!!grupoExcluindo}
        onOpenChange={(v) => {
          if (!v) setGrupoExcluindo(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o grupo “{grupoExcluindo?.nome}”?</AlertDialogTitle>
            <AlertDialogDescription>
              O grupo será removido, mas os contatos continuam cadastrados — apenas deixam de
              pertencer a ele. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={(e) => {
                e.preventDefault()
                confirmarExclusao()
              }}
            >
              {excluindo && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Excluir grupo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}
