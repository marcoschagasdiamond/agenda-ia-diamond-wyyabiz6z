/// <reference path="../pb_data/types.d.ts" />

/**
 * Onboarding — "Segundo Cérebro" (coleção profiles).
 *
 * POST /backend/v1/onboarding/salvar
 *   { quem_e_voce, o_que_faz, quais_projetos, quais_objetivos, posicionamento?, precos? }
 *
 * Correção da causa raiz (logs: POST /api/collections/profiles/records → 400):
 * o cliente consulta e grava o perfil por caminhos separados, e qualquer queda
 * entre eles fazia o create estourar em cima do perfil já existente. Aqui a
 * consulta e a gravação acontecem na MESMA chamada autenticada, dentro do
 * servidor: se o perfil já existe ele é ATUALIZADO (update), se não existe é
 * criado — nunca mais 400 por registro duplicado. Reescreve o próprio id do
 * usuário no servidor (nunca confia no body).
 *
 * IMPORTANTE (JSVM do PocketBase): callbacks routerAdd NÃO veem declarações
 * de topo — toda a lógica vive inline dentro do callback.
 */
routerAdd(
  'POST',
  '/backend/v1/onboarding/salvar',
  (e) => {
    try {
      const userId = e.auth && e.auth.id ? e.auth.id : ''
      if (!userId) return e.unauthorizedError('autenticação obrigatória')

      const body = e.requestInfo().body || {}

      const norm = (v) =>
        String(v == null ? '' : v)
          .trim()
          .slice(0, 5000)

      const respostas = {
        quem_e_voce: norm(body.quem_e_voce),
        o_que_faz: norm(body.o_que_faz),
        quais_projetos: norm(body.quais_projetos),
        quais_objetivos: norm(body.quais_objetivos),
      }

      if (
        !respostas.quem_e_voce ||
        !respostas.o_que_faz ||
        !respostas.quais_projetos ||
        !respostas.quais_objetivos
      ) {
        return e.badRequestError(
          'Responda as quatro perguntas fundamentais do Segundo Cérebro antes de salvar.',
        )
      }

      const posicionamento = norm(body.posicionamento)
      const precos = norm(body.precos)
      const objetivos = respostas.quais_objetivos

      // Consulta + gravação no MESMO passo: se o perfil já existe, ATUALIZA;
      // só cria quando não existe. Nunca 400 por registro duplicado.
      const existentes = $app.findRecordsByFilter(
        'profiles',
        'user = "' + userId + '"',
        '-created',
        1,
        0,
      )

      let rec
      let criado = false
      if (existentes.length > 0) {
        rec = existentes[0]
      } else {
        const col = $app.findCollectionByNameOrId('profiles')
        rec = new Record(col)
        rec.set('user', userId)
        criado = true
      }

      rec.set('respostas_onboarding', respostas)
      rec.set('posicionamento', posicionamento)
      rec.set('precos', precos)
      rec.set('objetivos', objetivos)
      $app.save(rec)

      return e.json(200, {
        sucesso: true,
        id: rec.id,
        criado,
        perfil: {
          id: rec.id,
          respostas_onboarding: respostas,
          posicionamento: posicionamento,
          precos: precos,
        },
      })
    } catch (err) {
      return e.json(500, { error: err.message || 'Falha ao salvar o Segundo Cérebro' })
    }
  },
  $apis.requireAuth(),
)
