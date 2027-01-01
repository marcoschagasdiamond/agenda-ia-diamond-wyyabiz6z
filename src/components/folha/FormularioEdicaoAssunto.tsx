import { useState } from 'react'
import { Loader2, Save, X, FileText, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { CampoVinculoBusca, type OpcaoVinculo } from '@/components/folha/CampoVinculoBusca'
import type { FolhaDia, OrigemTipo } from '@/types'

export interface ValoresEdicaoAssunto {
  registro: string
  dataHora: string
  tipoOrigem: OrigemTipo
  origemRef: string
  projetoId: string
  negocioId: string
  contatoId: string
  fluxo: string
  timeline: string
  /** Anexos já gravados que devem PERMANECER no registro. */
  anexosExistentes: string[]
  /** Novos arquivos escolhidos pelo usuário (ainda não enviados). */
  novosArquivos: File[]
}

export interface OpcoesVinculos {
  projetos: OpcaoVinculo[]
  negocios: OpcaoVinculo[]
  fluxos: OpcaoVinculo[]
  timelines: OpcaoVinculo[]
}

interface Props {
  assunto: FolhaDia
  opcoes: OpcoesVinculos
  salvando: boolean
  onSalvar: (valores: ValoresEdicaoAssunto) => void
  onCancelar: () => void
}

const TIPOS_ORIGEM: { valor: OrigemTipo; rotulo: string }[] = [
  { valor: 'manual', rotulo: 'Ligação (Manual)' },
  { valor: 'whatsapp', rotulo: 'WhatsApp' },
  { valor: 'email', rotulo: 'E-mail' },
  { valor: 'importado', rotulo: 'Importado' },
]

const none = (v?: string | null) => (!v ? 'none' : v)

/**
 * Formulário de edição de assunto persistido (folha_dia): mesmos campos do
 * formulário de captura, já preenchido com os dados atuais do card.
 */
export function FormularioEdicaoAssunto({
  assunto,
  opcoes,
  salvando,
  onSalvar,
  onCancelar,
}: Props) {
  const [registro, setRegistro] = useState(assunto.registro || '')
  const [dataHora, setDataHora] = useState(() => {
    if (!assunto.data_hora) return ''
    try {
      const d = new Date(assunto.data_hora)
      if (isNaN(d.getTime())) return ''
      const pad = (n: number) => n.toString().padStart(2, '0')
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
    } catch {
      return ''
    }
  })
  const [tipoOrigem, setTipoOrigem] = useState<OrigemTipo>(assunto.tipo_origem || 'manual')
  const [origemRef, setOrigemRef] = useState(assunto.origem_ref || '')
  const [projetoId, setProjetoId] = useState(none(assunto.projeto))
  const [negocioId, setNegocioId] = useState(none(assunto.negocio))
  const [contatoId, setContatoId] = useState(none(assunto.contato))
  const [fluxo, setFluxo] = useState(none(assunto.fluxo))
  const [timeline, setTimeline] = useState<string>(assunto.timeline || 'none')
  // Anexos existentes; desmarcar um remove-o do registro ao salvar (arquivos_assunto-)
  const [anexosExistentes, setAnexosExistentes] = useState<string[]>(assunto.arquivos_assunto ?? [])
  const [novosArquivos, setNovosArquivos] = useState<File[]>([])

  const alternarAnexoExistente = (nome: string) => {
    setAnexosExistentes((prev) =>
      prev.includes(nome) ? prev.filter((a) => a !== nome) : [...prev, nome],
    )
  }

  const escolherNovosArquivos = (lista: FileList | null) => {
    if (!lista || lista.length === 0) return
    setNovosArquivos((prev) => [...prev, ...Array.from(lista)])
    // limpa o input para permitir reescolher o mesmo arquivo depois
    const input = document.getElementById('edit-assunto-arquivo') as HTMLInputElement | null
    if (input) input.value = ''
  }

  const submeter = (e: React.FormEvent) => {
    e.preventDefault()
    if (!registro.trim() || salvando) return
    onSalvar({
      registro,
      dataHora,
      tipoOrigem,
      origemRef,
      projetoId,
      negocioId,
      contatoId,
      fluxo,
      timeline,
      anexosExistentes,
      novosArquivos,
    })
  }

  return (
    <form
      onSubmit={submeter}
      className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 p-4 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#0F766E] flex items-center gap-1.5">
          <Pencil className="w-4 h-4" />
          Editando assunto {assunto.ordem ? `#${assunto.ordem}` : ''}
        </span>
        <div className="flex items-center gap-2">
          <Button type="submit" size="sm" disabled={salvando || !registro.trim()}>
            {salvando ? (
              <>
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> Salvando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-1.5" /> Salvar alterações
              </>
            )}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancelar}>
            <X className="w-4 h-4 mr-1.5" /> Cancelar
          </Button>
        </div>
      </div>

      {/* Registro (texto) */}
      <div className="space-y-1.5">
        <Label htmlFor="edit-assunto-registro">Registro</Label>
        <Textarea
          id="edit-assunto-registro"
          value={registro}
          onChange={(e) => setRegistro(e.target.value)}
          rows={5}
        />
      </div>

      {/* Anexos existentes: clique para manter/remover */}
      {(assunto.arquivos_assunto?.length ?? 0) > 0 && (
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#5B6470]">
            Anexos atuais (clique para remover)
          </span>
          <div className="flex flex-wrap gap-2 mt-1.5">
            {(assunto.arquivos_assunto ?? []).map((nome) => {
              const ativo = anexosExistentes.includes(nome)
              return (
                <button
                  type="button"
                  key={nome}
                  onClick={() => alternarAnexoExistente(nome)}
                  className={`flex items-center gap-1 text-[11px] border rounded-full px-2.5 py-0.5 transition-colors ${
                    ativo
                      ? 'bg-white border-[#E5E1D8] text-[#1A1D21] hover:border-red-400 hover:text-red-600'
                      : 'bg-red-50 border-red-300 text-red-500 line-through hover:bg-red-100'
                  }`}
                  title={
                    ativo
                      ? 'Clique para remover este anexo ao salvar'
                      : 'Clique para manter este anexo'
                  }
                  aria-pressed={ativo}
                >
                  <FileText className="w-3 h-3" />
                  <span className="max-w-[180px] truncate">{nome}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Novos anexos */}
      <div className="space-y-1.5">
        <Label htmlFor="edit-assunto-arquivo" className="text-xs">
          Adicionar anexos
        </Label>
        <Input
          id="edit-assunto-arquivo"
          type="file"
          multiple
          onChange={(e) => escolherNovosArquivos(e.target.files)}
          className="text-xs"
          disabled={salvando}
        />
        {novosArquivos.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-1.5">
            {novosArquivos.map((f, i) => (
              <Badge key={`${f.name}-${i}`} variant="secondary">
                {f.name}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Data/hora + origem */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="edit-assunto-datahora">Data e hora</Label>
          <Input
            id="edit-assunto-datahora"
            type="datetime-local"
            value={dataHora}
            onChange={(e) => setDataHora(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-assunto-origem">Tipo de origem</Label>
          <Select value={tipoOrigem} onValueChange={(v) => setTipoOrigem(v as OrigemTipo)}>
            <SelectTrigger id="edit-assunto-origem">
              <SelectValue placeholder="Origem" />
            </SelectTrigger>
            <SelectContent>
              {TIPOS_ORIGEM.map((t) => (
                <SelectItem key={t.valor} value={t.valor}>
                  {t.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="edit-assunto-origemref">Referência da origem</Label>
          <Input
            id="edit-assunto-origemref"
            value={origemRef}
            onChange={(e) => setOrigemRef(e.target.value)}
            placeholder="Ex.: nome do remetente, grupo..."
          />
        </div>
      </div>

      {/* Vínculos: projeto / negócio / fluxo / timeline / contato */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <CampoVinculoBusca
            label="Projeto"
            tipo="projeto"
            valor={projetoId}
            opcoes={opcoes.projetos}
            onChange={setProjetoId}
            placeholder="Buscar projeto..."
          />
        </div>
        <div className="space-y-1.5">
          <CampoVinculoBusca
            label="Negócio"
            tipo="negocio"
            valor={negocioId}
            opcoes={opcoes.negocios}
            onChange={setNegocioId}
            placeholder="Buscar negócio..."
          />
        </div>
        <div className="space-y-1.5">
          <CampoVinculoBusca
            label="Fluxo"
            tipo="fluxo"
            valor={fluxo}
            opcoes={opcoes.fluxos}
            onChange={setFluxo}
            placeholder="Buscar fluxo..."
          />
        </div>
        <div className="space-y-1.5">
          <CampoVinculoBusca
            label="Timeline"
            tipo="fluxo"
            valor={timeline}
            opcoes={opcoes.timelines}
            onChange={setTimeline}
            placeholder="Buscar marco..."
          />
        </div>
        <div className="space-y-1.5">
          <CampoVinculoBusca
            label="Contato"
            tipo="contato"
            valor={contatoId}
            opcoes={[]}
            onChange={setContatoId}
            placeholder="Buscar contato..."
          />
        </div>
      </div>
    </form>
  )
}
