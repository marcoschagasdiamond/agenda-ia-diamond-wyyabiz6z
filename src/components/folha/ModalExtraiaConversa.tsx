import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, MessageSquareText, Sparkles, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CampoVinculoBusca, type OpcaoVinculo } from '@/components/folha/CampoVinculoBusca'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import type { Contato } from '@/types'

export interface SugestaoDemandaIA {
  registro: string
  data_hora: string | null
  prioridade: 'baixa' | 'media' | 'alta' | 'urgente'
  contato_id: string | null
  origem_ref: string
  /** Estado de revisão do usuário (não vem do servidor). */
  marcada: boolean
}

interface ModalExtraiaConversaProps {
  aberto: boolean
  onFechar: () => void
  /** Nome do arquivo .txt anexado ao assunto (para exibição). */
  nomeArquivo: string
  /** Sugestões vindas do servidor, já com `marcada` preenchido pelo cliente. */
  sugestoes: SugestaoDemandaIA[]
  resumo: string
  /** Contato casado automaticamente pelo servidor (por nome/número no texto). */
  contatoSugeridoNome: string
  /** Troca o contato de UMA sugestão — a busca usa CampoVinculoBusca (server-side paginada). */
  onChangeContatoSugestao: (idx: number, contatoId: string | null) => void
  /** Liga/desliga a seleção de UMA sugestão. */
  onToggleSugestao: (idx: number) => void
  /** Marca/desmarca todas de uma vez. */
  onToggleTodas: (marcar: boolean) => void
  /** Criação dos lançamentos na folha (só das marcadas). */
  onAprovar: () => Promise<void>
  criando: boolean
  /** Erro vindo da criação (status + mensagem, sem engolir). */
  erroCriacao: string | null
  /** Lista de contatos carregada pela Folha (rótulos do badge). */
  contatos: Contato[]
}

const ROTULO_PRIORIDADE: Record<string, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
}

const COR_PRIORIDADE: Record<string, string> = {
  baixa: 'bg-slate-100 text-slate-700',
  media: 'bg-amber-50 text-amber-800',
  alta: 'bg-orange-50 text-orange-800',
  urgente: 'bg-red-50 text-red-800',
}

/**
 * Modal de revisão das demandas sugeridas pela IA a partir de um .txt de
 * conversa WhatsApp anexado ao assunto da Folha. Cada demanda aparece com
 * checkbox (marcada por padrão) e contato casado editável; só as marcadas
 * viram lançamentos ao aprovar.
 */
export function ModalExtraiaConversa({
  aberto,
  onFechar,
  nomeArquivo,
  sugestoes,
  resumo,
  contatoSugeridoNome,
  onChangeContatoSugestao,
  onToggleSugestao,
  onToggleTodas,
  onAprovar,
  criando,
  erroCriacao,
  contatos,
}: ModalExtraiaConversaProps) {
  const marcadas = useMemo(() => sugestoes.filter((s) => s.marcada).length, [sugestoes])
  const botaoAprovarRef = useRef<HTMLButtonElement>(null)

  // Rótulo do contato casado da sugestão: lista local da Folha; fallback 'Contato casado'
  const rotuloContato = (contatoId: string | null): string => {
    if (!contatoId) return ''
    return contatos.find((c) => c.id === contatoId)?.nome || 'Contato casado'
  }

  // Foco no botão Aprovar ao abrir (navegação por teclado)
  useEffect(() => {
    if (aberto) {
      const t = setTimeout(() => botaoAprovarRef.current?.focus(), 50)
      return () => clearTimeout(t)
    }
  }, [aberto])

  const todasMarcadas = sugestoes.length > 0 && marcadas === sugestoes.length

  return (
    <Dialog
      open={aberto}
      onOpenChange={(v) => {
        if (!v && !criando) onFechar()
      }}
    >
      <DialogContent className="max-w-2xl max-h-[85dvh] overflow-y-auto bg-white border border-[#E5E1D8]">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-[#1A1D21] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0F766E]" />
            Demandas sugeridas pela IA
          </DialogTitle>
          <DialogDescription className="text-xs text-[#5B6470]">
            Extraídas do anexo{' '}
            <span className="font-semibold text-[#1A1D21]">{nomeArquivo || 'conversa.txt'}</span>.
            Revise, ajuste o contato e aprove para criar os lançamentos na Folha.
          </DialogDescription>
        </DialogHeader>

        {erroCriacao && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription className="text-xs">{erroCriacao}</AlertDescription>
          </Alert>
        )}

        {resumo && (
          <div className="rounded-lg bg-[#F4F2EE] border border-[#E5E1D8] p-2.5 text-xs text-[#1A1D21]">
            <span className="font-semibold flex items-center gap-1.5">
              <MessageSquareText className="w-3.5 h-3.5 text-[#0F766E]" />
              Resumo da conversa
            </span>
            <p className="mt-1 leading-relaxed whitespace-pre-wrap">{resumo}</p>
          </div>
        )}

        {sugestoes.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#5B6470]">
            A IA não encontrou demandas nesta conversa.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-[#5B6470]">
                {marcadas} de {sugestoes.length} demandas marcadas
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px] text-[#0F766E] hover:bg-[#0F766E]/10"
                onClick={() => onToggleTodas(!todasMarcadas)}
              >
                {todasMarcadas ? 'Desmarcar todas' : 'Marcar todas'}
              </Button>
            </div>

            <div className="space-y-2.5">
              {sugestoes.map((s, idx) => (
                <div
                  key={`${idx}-${s.registro.slice(0, 24)}`}
                  className={
                    'rounded-lg border p-3 space-y-2 transition-colors ' +
                    (s.marcada
                      ? 'border-[#0F766E]/40 bg-[#0F766E]/[0.04]'
                      : 'border-[#E5E1D8] bg-white opacity-80')
                  }
                >
                  <div className="flex items-start gap-2.5">
                    <Checkbox
                      id={`sugestao-demanda-${idx}`}
                      checked={s.marcada}
                      onCheckedChange={() => onToggleSugestao(idx)}
                      className="mt-0.5"
                      aria-label={`Incluir demanda: ${s.registro.slice(0, 60)}`}
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <Label
                        htmlFor={`sugestao-demanda-${idx}`}
                        className="text-xs font-semibold text-[#1A1D21] leading-snug cursor-pointer block"
                      >
                        {s.registro}
                      </Label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          className={
                            'text-[10px] font-medium border-0 ' +
                            (COR_PRIORIDADE[s.prioridade] || COR_PRIORIDADE.media)
                          }
                        >
                          {ROTULO_PRIORIDADE[s.prioridade] || 'Média'}
                        </Badge>
                        {s.data_hora && (
                          <span className="text-[10px] text-[#5B6470]">
                            📅 {s.data_hora.replace('T', ' ')}
                          </span>
                        )}
                        {s.contato_id && (
                          <Badge className="text-[10px] font-medium bg-[#F4F2EE] text-[#1A1D21] border-0">
                            <UserRound className="w-2.5 h-2.5 mr-1" />
                            {rotuloContato(s.contato_id)}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Contato casado visível/editável por sugestão (busca server-side paginada) */}
                  <div className="pt-1 border-t border-[#E5E1D8]/60">
                    <CampoVinculoBusca
                      label="Vínculo: Contato"
                      tipo="contato"
                      valor={s.contato_id || 'none'}
                      opcoes={[]}
                      onChange={(v) => onChangeContatoSugestao(idx, v === 'none' ? null : v)}
                      placeholder="Sem vínculo"
                    />
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <DialogFooter className="flex justify-end gap-2 pt-3 border-t border-[#E5E1D8]">
          <Button type="button" variant="outline" size="sm" onClick={onFechar} disabled={criando}>
            Cancelar
          </Button>
          <Button
            ref={botaoAprovarRef}
            type="button"
            size="sm"
            disabled={criando || marcadas === 0}
            onClick={() => {
              void onAprovar()
            }}
            className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs px-4"
          >
            {criando ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" />
                Criando lançamentos...
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                Aprovar ({marcadas}) {marcadas === 1 ? 'lançamento' : 'lançamentos'}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
