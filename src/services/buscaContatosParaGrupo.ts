// Busca de contatos para grupos em /contatos — toda paginada no servidor
// (a base tem milhares de registros, nunca carregar a lista inteira).
import {
  buscarContatosPaginado,
  buscarContatosDoGrupoPaginado,
  type ContatoResumo,
} from '@/services/gruposContatos'

export type { ContatoResumo }

export type ResultadoBuscaContatos = {
  itens: ContatoResumo[]
  totalPaginas: number
  total: number
}

/**
 * Busca paginada de contatos (nome, empresa, e-mail ou telefone) para o
 * seletor de "adicionar contato ao grupo". Nunca carrega a base inteira.
 */
export function buscarContatosParaGrupo(
  busca: string,
  page: number,
  perPage = 20,
): Promise<ResultadoBuscaContatos> {
  return buscarContatosPaginado(busca, page, perPage)
}

/**
 * Página de contatos da listagem principal de /contatos: com grupoId, filtra
 * server-side pela relação inversa do grupo; sem, lista todos. Combinado com
 * termo de busca. Nunca carrega a base inteira.
 */
export function listarContatosDaPagina(
  grupoId: string | null | undefined,
  busca: string,
  page: number,
  perPage = 24,
): Promise<ResultadoBuscaContatos> {
  if (grupoId) return buscarContatosDoGrupoPaginado(grupoId, busca, page, perPage)
  return buscarContatosPaginado(busca, page, perPage)
}
