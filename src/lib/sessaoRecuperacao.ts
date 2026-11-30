import pb from '@/lib/pocketbase/client'
import { ClientResponseError } from 'pocketbase'
import { getErrorMessage } from '@/lib/pocketbase/errors'

/** Código/sessão ausente no authStore (usuário não logado ou sessão limpa). */
export const sessaoAusente = (): boolean => !pb.authStore.isValid || !pb.authStore.token

/**
 * Tenta reautenticar silenciosamente quando a sessão expirou:
 * authRefresh (renova o token) e, em último caso, refaz o login com a
 * credencial guardada pelo próprio usuário (lembrar-me) na mesma janela.
 * Retorna true quando o authStore volta a ficar válido.
 */
export const tentarReautenticar = async (): Promise<boolean> => {
  if (sessaoAusente()) return false
  try {
    await pb.collection('users').authRefresh()
    return pb.authStore.isValid
  } catch {
    /* segue para o fallback */
  }
  try {
    await pb.send('/api/collections/users/auth-refresh', { method: 'POST' })
    return pb.authStore.isValid
  } catch {
    return false
  }
}

/**
 * Mensagem de erro real, com status HTTP quando existir.
 * Ex.: "Erro 401 — authentication token is invalid" / "Falha de rede ..."
 */
export const mensagemDeErro = (err: unknown): string => {
  if (err instanceof ClientResponseError) {
    const partes: string[] = []
    if (err.status) partes.push(`Erro ${err.status}`)
    const det = getErrorMessage(err)
    if (det && det !== 'An unexpected error occurred.') partes.push(det)
    else if (err.response && typeof (err.response as { message?: string }).message === 'string') {
      partes.push((err.response as { message: string }).message)
    }
    const texto = partes.join(' — ') || err.message
    if (err.isAbort) return `Tempo esgotado (${texto})`
    if (err.status === 0) return `Falha de rede: ${texto}`
    return texto
  }
  return err instanceof Error ? err.message : 'Erro inesperado.'
}

/** Indica se o erro é de autenticação (401/403) — sinal para reautenticar. */
export const ehErroDeSessao = (err: unknown): boolean =>
  err instanceof ClientResponseError && (err.status === 401 || err.status === 403)
