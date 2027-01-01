// Grupos de contatos: CRUD na coleção 'listas' (tipo 'contatos') e busca
// paginada de contatos no servidor — a base tem milhares de registros (~3900),
// nenhuma função aqui carrega a lista inteira de uma vez.
import pb from '@/lib/pocketbase/client'
import type { Contato, Lista } from '@/types'

const TIPO_CONTATOS = 'contatos'
const PER_PAGE_CONTATOS = 24

function filtroTipoContatos() {
  return `tipo = "${TIPO_CONTATOS}"`
}

/**
 * Lista TODOS os grupos de contatos (coleção 'listas', tipo 'contatos').
 * O volume de grupos é pequeno (dezenas), diferente da base de contatos —
 * por isso aqui o limite é alto, mas ainda paginado no servidor.
 */
export async function listarGruposContatos(perPage = 200): Promise<Lista[]> {
  const res = await pb.collection('listas').getList<Lista>(1, perPage, {
    filter: filtroTipoContatos(),
    sort: 'nome',
  })
  return res.items
}

/** Cria um grupo de contatos com o nome informado. */
export async function criarGrupoContatos(nome: string): Promise<Lista> {
  return pb.collection('listas').create<Lista>({
    nome: nome.trim(),
    tipo: TIPO_CONTATOS,
    compartilhada_com: 'interno',
    itens_contatos: [],
  })
}

/** Renomeia o grupo (não altera os contatos vinculados). */
export async function renomearGrupoContatos(id: string, nome: string): Promise<void> {
  await pb.collection('listas').update<Lista>(id, { nome: nome.trim() })
}

/**
 * Exclui o grupo. Os contatos NÃO são apagados: o vínculo mora no registro do
 * grupo, que some com ele — os contatos continuam na base.
 */
export async function excluirGrupoContatos(id: string): Promise<void> {
  await pb.collection('listas').delete(id)
}

/**
 * Adiciona contatos a um grupo SEM carregar a base inteira: lê apenas o array
 * atual de itens do grupo (getOne), junta os novos ids e faz PATCH.
 */
export async function adicionarContatosAoGrupo(
  grupoId: string,
  contatosIds: string[],
): Promise<void> {
  if (contatosIds.length === 0) return
  const rec = await pb.collection('listas').getOne<Lista>(grupoId, {
    fields: 'id,itens_contatos',
  })
  const atuais = rec.itens_contatos || []
  const novos = contatosIds.filter((id) => !atuais.includes(id))
  if (novos.length === 0) return
  await pb.collection('listas').update<Lista>(grupoId, {
    itens_contatos: [...atuais, ...novos],
  })
}

/**
 * Remove um contato do grupo SEM carregar a base inteira: lê apenas o array
 * atual de itens do grupo (getOne), tira o id e faz PATCH.
 */
export async function removerContatoDoGrupo(grupoId: string, contatoId: string): Promise<void> {
  const rec = await pb.collection('listas').getOne<Lista>(grupoId, {
    fields: 'id,itens_contatos',
  })
  const atuais = rec.itens_contatos || []
  if (!atuais.includes(contatoId)) return
  await pb.collection('listas').update<Lista>(grupoId, {
    itens_contatos: atuais.filter((id) => id !== contatoId),
  })
}

/**
 * Lista TODOS os grupos de contatos percorrendo TODAS as páginas no servidor
 * (200 por página) — o seletor precisa oferecer todos os grupos criados, não
 * só a primeira página. Filtro sempre server-side.
 */
export async function listarTodosGruposContatos(): Promise<Lista[]> {
  const todos: Lista[] = []
  let page = 1
  for (;;) {
    const res = await pb.collection('listas').getList<Lista>(page, 200, {
      filter: filtroTipoContatos(),
      sort: 'nome',
      fields: 'id,nome,itens_contatos',
    })
    for (const item of res.items) todos.push(item)
    if (page >= res.totalPages) break
    page += 1
  }
  return todos
}

/** Grupos de contatos cujo nome casa com o termo (busca do seletor do modal). */
export async function buscarGruposContatosPorNome(termo: string, perPage = 50): Promise<Lista[]> {
  const t = termo.trim()
  const filtro = t
    ? `tipo = "${TIPO_CONTATOS}" && nome ~ "${escaparFiltro(t)}"`
    : filtroTipoContatos()
  const res = await pb.collection('listas').getList<Lista>(1, perPage, {
    filter: filtro,
    sort: 'nome',
    fields: 'id,nome,itens_contatos',
  })
  return res.items
}

/**
 * Ids dos grupos de contatos em que o contato já é membro, via relação
 * inversa `listas_via_itens_contatos.id` (mesma usada no filtro server-side
 * da listagem — NUNCA 'itens_contatos_via_listas', que devolve HTTP 400).
 */
export async function gruposDoContato(contatoId: string): Promise<string[]> {
  const ids: string[] = []
  let page = 1
  for (;;) {
    const res = await pb.collection('listas').getList<Lista>(page, 200, {
      filter: `listas_via_itens_contatos.id = "${contatoId}"`,
      fields: 'id',
    })
    for (const item of res.items) ids.push(item.id)
    if (page >= res.totalPages) break
    page += 1
  }
  return ids
}

/**
 * Grava os grupos do contato: para CADA grupo tocado faz read-modify-write
 * atômico do array itens_contatos (getOne → junta/tira → PATCH), mesmo
 * padrão de adicionarContatosAoGrupo/removerContatoDoGrupo — nunca sobrescreve
 * o array inteiro do grupo com o estado do formulário.
 */
export async function salvarGruposDoContato(
  gruposIds: string[],
  atuaisIds: string[],
  contatoId: string,
): Promise<void> {
  const novos = gruposIds.filter((id) => !atuaisIds.includes(id))
  const removidos = atuaisIds.filter((id) => !gruposIds.includes(id))
  for (const grupoId of novos) await adicionarContatosAoGrupo(grupoId, [contatoId])
  for (const grupoId of removidos) await removerContatoDoGrupo(grupoId, contatoId)
}

/** Escapa o termo para uso dentro de filtro do PocketBase. */
export function escaparFiltro(texto: string) {
  return texto.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
}

export type ContatoResumo = Omit<Contato, 'expand'> & { expand?: Contato['expand'] }

export interface ResultadoContatosPaginado {
  itens: ContatoResumo[]
  totalPaginas: number
  total: number
}

/**
 * Busca paginada de contatos no servidor (nunca a base inteira). Casa por
 * nome, empresa, e-mail ou telefone. Sem termo, devolve a primeira página em
 * ordem alfabética.
 */
export async function buscarContatosPaginado(
  busca: string,
  page = 1,
  perPage = PER_PAGE_CONTATOS,
): Promise<ResultadoContatosPaginado> {
  const termo = busca.trim()
  const filtro = termo
    ? `(nome ~ "${escaparFiltro(termo)}" || empresa ~ "${escaparFiltro(termo)}" || email ~ "${escaparFiltro(termo)}" || telefone ~ "${escaparFiltro(termo)}")`
    : ''
  const res = await pb.collection('contatos').getList<ContatoResumo>(page, perPage, {
    filter: filtro,
    sort: 'nome',
    fields: 'id,nome,telefone,email,empresa,origem',
  })
  return {
    itens: res.items,
    totalPaginas: res.totalPages,
    total: res.totalItems,
  }
}

/**
 * Ids de TODOS os contatos membros de um grupo, para filtragem client-side.
 * Percorre a coleção 'contatos' com o filtro pela relação inversa
 * `listas_via_itens_contatos.id = <grupoId>`, em páginas de 500 — o grupo pode
 * ter poucas centenas de membros, nunca a base inteira de contatos.
 */
export async function buscarIdsContatosDoGrupo(grupoId: string): Promise<string[]> {
  const ids: string[] = []
  let page = 1
  for (;;) {
    const res = await pb.collection('contatos').getList<ContatoResumo>(page, 500, {
      filter: `listas_via_itens_contatos.id = "${grupoId}"`,
      fields: 'id',
    })
    for (const item of res.items) ids.push(item.id)
    if (page >= res.totalPages) break
    page += 1
  }
  return ids
}

/**
 * Página de contatos de UM grupo, no servidor: filtro pela relação inversa
 * `listas_via_itens_contatos.id = <grupoId>`, combinado com o termo de busca.
 * Nunca carrega o grupo inteiro de uma vez.
 */
export async function buscarContatosDoGrupoPaginado(
  grupoId: string,
  busca: string,
  page = 1,
  perPage = PER_PAGE_CONTATOS,
): Promise<ResultadoContatosPaginado> {
  const partes = [`listas_via_itens_contatos.id = "${grupoId}"`]
  const termo = busca.trim()
  if (termo) {
    const esc = escaparFiltro(termo)
    partes.push(
      `(nome ~ "${esc}" || empresa ~ "${esc}" || email ~ "${esc}" || telefone ~ "${esc}")`,
    )
  }
  const res = await pb.collection('contatos').getList<ContatoResumo>(page, perPage, {
    filter: partes.join(' && '),
    sort: 'nome',
    fields: 'id,nome,telefone,email,empresa,origem',
  })
  return {
    itens: res.items,
    totalPaginas: res.totalPages,
    total: res.totalItems,
  }
}
