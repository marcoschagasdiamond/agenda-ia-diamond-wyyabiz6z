import { useEffect, useRef, useState } from 'react'
import { Check, ChevronsUpDown, Loader2, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { listarContatosPaginado, type SugestaoContato } from '@/services/contatosSugestao'

export interface OpcaoVinculo {
  id: string
  label: string
  sublabel?: string
}

interface CampoVinculoBuscaProps {
  /** Rótulo do campo (acessibilidade e cabeçalho interno) */
  label: string
  /** Mostra a Label interna (padrão). Desligue quando o campo já tem cabeçalho próprio. */
  rotuloVisivel?: boolean
  /** 'contato' busca server-side paginada (base com milhares de registros); demais filtram local */
  tipo: 'contato' | 'projeto' | 'negocio' | 'fluxo'
  valor: string // id do vínculo, valorVazio (padrão 'none') ou ''
  opcoes: OpcaoVinculo[]
  onChange: (valor: string) => void
  placeholder?: string
  /** Valor que representa "nada selecionado" (padrão 'none'). Ex.: 'todos' em filtros. */
  valorVazio?: string
  /** Rótulo da opção que limpa a seleção (padrão 'Sem vínculo'). */
  rotuloSemVinculo?: string
}

/**
 * Seletor de vínculo com busca por texto.
 * - contato: busca server-side paginada via listarContatosPaginado (debounce 350ms,
 *   página de 20) — nunca carrega a base inteira (~3900 contatos).
 * - projeto/negocio/fluxo: filtro local por texto sobre opções já carregadas
 *   (bases pequenas).
 */
export function CampoVinculoBusca({
  label,
  rotuloVisivel = true,
  tipo,
  valor,
  opcoes,
  onChange,
  placeholder,
  valorVazio = 'none',
  rotuloSemVinculo = 'Sem vínculo',
}: CampoVinculoBuscaProps) {
  const ehContato = tipo === 'contato'
  const [aberto, setAberto] = useState(false)
  const [termo, setTermo] = useState('')
  const [opcoesContato, setOpcoesContato] = useState<OpcaoVinculo[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reqIdRef = useRef(0)

  const opcoesEfetivas: OpcaoVinculo[] = ehContato ? opcoesContato : opcoes

  // Rotulo do valor atual: busca na lista local; para contato, mantém o último
  // rótulo conhecido (cache local) enquanto não há busca nova.
  const rotulosCacheRef = useRef<Record<string, string>>({})
  const rotuloSelecionado =
    valor && valor !== valorVazio
      ? rotulosCacheRef.current[valor] ||
        opcoes.find((o) => o.id === valor)?.label ||
        opcoesEfetivas.find((o) => o.id === valor)?.label ||
        'Carregado'
      : ''

  // Fecha ao clicar fora
  useEffect(() => {
    if (!aberto) return
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [aberto])

  // Foco no input ao abrir
  useEffect(() => {
    if (aberto) inputRef.current?.focus()
    else setTermo('')
  }, [aberto])

  // Busca server-side paginada de contatos (debounce)
  useEffect(() => {
    if (!aberto || !ehContato) return
    const reqId = ++reqIdRef.current
    setCarregando(true)
    setErro(null)
    const t = setTimeout(async () => {
      try {
        const res = await listarContatosPaginado(termo, 1, 20, { incluirTelefone: true })
        if (reqIdRef.current !== reqId) return // resposta obsoleta
        const mapeados: OpcaoVinculo[] = (res.itens || []).map((c: SugestaoContato) => ({
          id: c.id,
          label: c.nome || '(sem nome)',
          sublabel: c.telefone || undefined,
        }))
        setOpcoesContato(mapeados)
        // guarda rótulos para exibir seleção mesmo após nova busca
        mapeados.forEach((o) => {
          rotulosCacheRef.current[o.id] = o.label
        })
      } catch (err) {
        if (reqIdRef.current !== reqId) return
        setErro('Falha ao buscar contatos. Tente novamente.')
      } finally {
        if (reqIdRef.current === reqId) setCarregando(false)
      }
    }, 350)
    return () => clearTimeout(t)
  }, [aberto, termo, ehContato])

  // Rascunho salva id; se o id não está no cache (ex.: recarregou a página),
  // busca o contato uma única vez pelo id para exibir o nome.
  const [rotuloPendente, setRotuloPendente] = useState(false)
  useEffect(() => {
    if (!ehContato || !valor || valor === valorVazio) return
    if (rotulosCacheRef.current[valor]) return
    let ativo = true
    setRotuloPendente(true)
    listarContatosPaginado('', 1, 1, { id: valor })
      .then((res) => {
        if (!ativo) return
        const it = (res.itens || [])[0]
        if (it) {
          rotulosCacheRef.current[it.id] = it.nome || '(sem nome)'
        }
      })
      .catch(() => {})
      .finally(() => {
        if (ativo) setRotuloPendente(false)
      })
    return () => {
      ativo = false
    }
  }, [valor, ehContato, valorVazio])

  const termoNorm = termo.trim().toLowerCase()
  const filtradas = ehContato
    ? opcoesEfetivas
    : termoNorm
      ? opcoesEfetivas.filter(
          (o) =>
            o.label.toLowerCase().includes(termoNorm) ||
            (o.sublabel || '').toLowerCase().includes(termoNorm),
        )
      : opcoesEfetivas

  const selecionar = (id: string) => {
    onChange(id)
    setAberto(false)
  }

  return (
    <div className="space-y-1.5" ref={containerRef}>
      {rotuloVisivel && <Label className="text-xs font-medium text-[#5B6470]">{label}</Label>}
      <div className="relative">
        <button
          type="button"
          role="combobox"
          aria-expanded={aberto}
          aria-label={label}
          onClick={() => setAberto((v) => !v)}
          className={cn(
            'flex h-9 w-full items-center justify-between rounded-md border border-[#E5E1D8] bg-white px-3 py-2 text-xs text-left',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40',
          )}
        >
          <span className={cn('truncate', !valor || valor === valorVazio ? 'text-[#5B6470]' : '')}>
            {valor && valor !== valorVazio
              ? rotuloSelecionado !== 'Carregado'
                ? rotuloSelecionado
                : rotuloPendente
                  ? 'Carregando…'
                  : 'Selecionado'
              : placeholder || 'Selecione…'}
          </span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 text-[#5B6470]" />
        </button>

        {aberto && (
          <div
            className="absolute z-50 mt-1 w-full rounded-md border border-[#E5E1D8] bg-white shadow-lg"
            role="listbox"
            aria-label={`Opções de ${label}`}
          >
            <div className="flex items-center gap-2 border-b border-[#E5E1D8] px-2.5 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#5B6470]" />
              <Input
                ref={inputRef}
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder={ehContato ? 'Buscar por nome ou número…' : 'Filtrar por nome…'}
                className="h-7 border-0 p-0 text-xs shadow-none focus-visible:ring-0"
                aria-label={`Buscar ${label}`}
              />
              {termo && (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => setTermo('')}
                  className="text-[#5B6470] hover:text-[#1A1D21]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto py-1">
              {carregando ? (
                <div className="flex items-center gap-2 px-3 py-3 text-xs text-[#5B6470]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando…
                </div>
              ) : erro ? (
                <div className="px-3 py-3 text-xs text-red-600">{erro}</div>
              ) : filtradas.length === 0 ? (
                <div className="px-3 py-3 text-xs text-[#5B6470]">
                  {termo ? 'Nenhum resultado para a busca.' : 'Nenhuma opção disponível.'}
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    role="option"
                    aria-selected={valor === valorVazio}
                    onClick={() => selecionar(valorVazio)}
                    className={cn(
                      'flex w-full items-center justify-between px-3 py-2 text-xs hover:bg-[#F5F3EE]',
                      valor === valorVazio && 'bg-[#0F766E]/5 font-semibold text-[#0F766E]',
                    )}
                  >
                    <span>{rotuloSemVinculo}</span>
                    {valor === valorVazio && <Check className="h-3.5 w-3.5" />}
                  </button>
                  {filtradas.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      role="option"
                      aria-selected={valor === o.id}
                      onClick={() => selecionar(o.id)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 px-3 py-2 text-xs text-left hover:bg-[#F5F3EE]',
                        valor === o.id && 'bg-[#0F766E]/5 font-semibold text-[#0F766E]',
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {o.label}
                        {o.sublabel && (
                          <span className="ml-1.5 text-[10px] text-[#5B6470]">{o.sublabel}</span>
                        )}
                      </span>
                      {valor === o.id && <Check className="h-3.5 w-3.5 shrink-0" />}
                    </button>
                  ))}
                </>
              )}
            </div>

            {ehContato && (
              <div className="border-t border-[#E5E1D8] px-3 py-1.5 text-[10px] text-[#5B6470]">
                Busca no servidor • {filtradas.length} de ~3900 contatos por página
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
