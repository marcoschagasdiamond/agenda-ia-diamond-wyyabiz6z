// Busca de contatos com paginação server-side — a base tem milhares de
// registros, nunca carregar a lista inteira. Consultas leves (id/nome) e
// paginação por página (perPage) com termo de busca no servidor.
import pb from '@/lib/pocketbase/client'

export interface SugestaoContato {
  id: string
  nome: string
  telefone?: string
}

export interface OpcoesListarContatos {
  /** Inclui telefone na consulta e busca também por número (além do nome) */
  incluirTelefone?: boolean
  /** Busca exata por id (usado para resolver o rótulo de um vínculo salvo) */
  id?: string
}

/**
 * Lista paginada de contatos para sugestão no campo Parceiro.
 * Consulta apenas id+nome (e telefone, se pedido) no servidor, com filtro de
 * busca e limite de páginas. O filtro por texto casa nome OU telefone.
 */
export async function listarContatosPaginado(
  busca: string,
  page: number,
  perPage = 20,
  opcoes: OpcoesListarContatos = {},
): Promise<{ itens: SugestaoContato[]; totalPaginas: number; total: number }> {
  const camposBase = opcoes.incluirTelefone ? 'id,nome,telefone' : 'id,nome'
  try {
    // Consulta por id (rótulo de vínculo salvo no rascunho)
    if (opcoes.id) {
      const rec = await pb.collection('contatos').getOne<SugestaoContato>(opcoes.id, {
        fields: camposBase,
      })
      return { itens: [rec], totalPaginas: 1, total: 1 }
    }

    const termo = busca.trim()
    let filtro = ''
    if (termo) {
      const esc = termo.replace(/"/g, '\\"')
      filtro = opcoes.incluirTelefone
        ? `(nome ~ "${esc}" || telefone ~ "${esc}")`
        : `nome ~ "${esc}"`
    }
    const res = await pb.collection('contatos').getList<SugestaoContato>(page, perPage, {
      fields: camposBase,
      filter: filtro,
      sort: 'nome',
    })
    return { itens: res.items, totalPaginas: res.totalPages, total: res.totalItems }
  } catch {
    return { itens: [], totalPaginas: 0, total: 0 }
  }
}
