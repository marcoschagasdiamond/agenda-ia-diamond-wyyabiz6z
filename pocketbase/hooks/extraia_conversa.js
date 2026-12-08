/// <reference path="../pb_data/types.d.ts" />

/**
 * Endpoint de extração por IA de conversa exportada do WhatsApp (.txt)
 * para a Folha do Dia.
 *
 * Rota: POST /backend/v1/extraia-conversa
 * Body: { texto: string, nome_arquivo?: string, data_referencia?: string }
 *
 * Fluxo:
 * 1. Lê o texto da conversa (já extraído no cliente de um .txt de WhatsApp).
 * 2. Procura no próprio texto o(s) contato(s) envolvidos: nome no topo do
 *    arquivo exportado ("Mensagens do WhatsApp com Fulano") e números/telefones
 *    citados nas linhas ("5531...: mensagem"). Casa com a base `contatos`
 *    (nome exato/parcial e telefone normalizado — só dígitos, últimos 8 dígitos).
 * 3. Usa a IA conectada do usuário (OpenAI ou Gemini, padrão de
 *    transcrever_reuniao.js) para extrair demandas/compromissos/pedidos.
 * 4. Retorna SUGESTÕES — nada é criado no banco; o cliente mostra a tela de
 *    revisão e só grava com aprovação do usuário.
 */

routerAdd('POST', '/backend/v1/extraia-conversa', (c) => {
  try {
    const authRecord = c.auth
    if (!authRecord || !authRecord.id) {
      return c.json(401, {
        sucesso: false,
        codigo: 'NAO_AUTORIZADO',
        mensagem: 'Usuário não autenticado. Faça login para continuar.',
      })
    }

    const body = c.requestInfo().body || {}
    const texto = String(body.texto || '')
    const nomeArquivo = String(body.nome_arquivo || 'conversa.txt')
    const dataReferencia = String(body.data_referencia || new Date().toISOString())

    if (!texto.trim()) {
      return c.json(400, {
        sucesso: false,
        codigo: 'TEXTO_OBRIGATORIO',
        mensagem: 'Envie o conteúdo do arquivo de conversa para a IA analisar.',
      })
    }
    if (texto.length > 200000) {
      return c.json(413, {
        sucesso: false,
        codigo: 'TEXTO_MUITO_GRANDE',
        mensagem: 'A conversa é muito grande (limite de ~200 mil caracteres por análise).',
      })
    }

    // ---------- 1. Candidatos a contato citados no texto ----------
    const candidatos = []

    // a) Linha de cabeçalho do arquivo exportado (Ex.: "Mensagens do WhatsApp com Fulano")
    const mCab = texto.match(/(?:mensagens? d[oa]s? whats?app com|conversa com)\s+([^\n]{2,80})/i)
    if (mCab && mCab[1]) candidatos.push(mCab[1].trim())

    // b) Números de telefone presentes nas linhas de mensagem (Ex.: "5531987654321: oi")
    const numeros = {}
    const reNumeros = /([0-9]{2,4})[\s-]?9?[0-9]{4}[\s-]?[0-9]{4}(?=\s*:)/g
    let mNum
    while ((mNum = reNumeros.exec(texto)) !== null) {
      const bruto = mNum[0].replace(/[^0-9]/g, '')
      if (bruto.length >= 8) numeros[bruto] = true
    }
    const listaNumeros = Object.keys(numeros)
    for (const n of listaNumeros) candidatos.push(n)

    // c) Nome antes do horário nas linhas do próprio chat (ex.: "12/05/2025, 10:31 - Maria: oi")
    const nomesEmLinha = {}
    const reNomeLinha = /^\s*[0-9/\-,.: ]+\s*-\s*([^:]{2,40}?):\s/m
    if (reNomeLinha.test(texto)) {
      const reTodos = /^\s*[0-9/\-,.: ]+\s*-\s*([^:]{2,40}?):\s/gm
      let mNome
      while ((mNome = reTodos.exec(texto)) !== null) {
        const nome = mNome[1].trim()
        if (nome && !/^\d+$/.test(nome)) nomesEmLinha[nome] = true
      }
      for (const n of Object.keys(nomesEmLinha).slice(0, 5)) candidatos.push(n)
    }

    // ---------- 2. Casar candidatos com a base `contatos` ----------
    const soDigitos = (s) => String(s || '').replace(/[^0-9]/g, '')
    const contatosCruzados = [] // { contato_id, nome, como_casou }
    const vistos = {}

    for (const cand of candidatos.slice(0, 12)) {
      let recs = []
      const soNum = soDigitos(cand)

      if (soNum.length >= 8) {
        // Telefone: casa pelos últimos 8 dígitos (prefixo DDI/DDD varia na base)
        const cauda = soNum.slice(-8)
        try {
          recs = $app.findRecordsByFilter('contatos', `telefone ~ "${cauda}"`, '-created', 3, 0)
        } catch (_) {}
      }
      if (recs.length === 0) {
        // Nome: casa exato/parcial (mínimo 3 chars para evitar ruído)
        if (cand.length >= 3) {
          try {
            recs = $app.findRecordsByFilter('contatos', `nome ~ "${cand}"`, '-created', 3, 0)
          } catch (_) {}
        }
      }

      for (const r of recs) {
        if (vistos[r.id]) continue
        vistos[r.id] = true
        contatosCruzados.push({
          contato_id: r.id,
          nome: r.getString('nome'),
          empresa: r.getString('empresa'),
          telefone: r.getString('telefone'),
          como_casou: soNum.length >= 8 ? 'telefone' : 'nome',
          candidato: cand,
        })
        if (contatosCruzados.length >= 5) break
      }
      if (contatosCruzados.length >= 5) break
    }

    // ---------- 3. Extração das demandas/compromissos com IA do usuário ----------
    const isNotConnectedError = (errStr) => {
      const s = String(errStr || '').toLowerCase()
      return (
        s.includes('not connected') ||
        s.includes('no active connection') ||
        s.includes('not configured') ||
        s.includes('connection not found') ||
        s.includes('account not connected') ||
        s.includes('is not connected')
      )
    }

    const promptSistema = `Você é o assistente executivo da plataforma Agenda IA Diamond.
Analise uma conversa exportada do WhatsApp e extraia TODAS as demandas, compromissos, pedidos e tarefas mencionados.

Hoje é: ${dataReferencia} (fuso America/Sao_Paulo). Resolva datas relativas ("amanhã", "quinta às 15h") contra essa data.
Não invente demandas: extraia somente o que está dito ou claramente pedido na conversa.

Contatos casados com a base do sistema (use contato_id quando a demanda for desse contato):
${JSON.stringify(contatosCruzados)}

Retorne ESTRITAMENTE JSON puro, sem markdown e sem crases, no formato:
{
  "resumo": "resumo de 1 a 3 frases da conversa",
  "contato_id_sugerido": "id do contato principal da conversa da lista acima, ou null",
  "sugestoes": [
    {
      "registro": "Descrição direta da demanda/compromisso em pt-BR, como ficaria na folha",
      "tipo_origem": "whatsapp",
      "data_hora": "YYYY-MM-DDTHH:mm" (do compromisso citado; se não citado, null),
      "prioridade": "baixa" | "media" | "alta" | "urgente",
      "contato_id": "id do contato vinculado ou null",
      "origem_ref": "referência curta (ex.: WhatsApp com Fulano)"
    }
  ]
}`

    let sugestoes = []
    let contatoIdSugerido = null
    let resumo = ''
    let iaUtilizada = null
    let openaiDisponivel = true
    let geminiDisponivel = true

    const parseJson = (contentStr) => {
      const cleaned = String(contentStr || '')
        .replace(/```json/gi, '')
        .replace(/```/g, '')
        .trim()
      const inicio = cleaned.indexOf('{')
      const fim = cleaned.lastIndexOf('}')
      if (inicio !== -1 && fim !== -1 && fim > inicio) {
        return JSON.parse(cleaned.substring(inicio, fim + 1))
      }
      return JSON.parse(cleaned)
    }

    if (openaiDisponivel) {
      try {
        const resChat = $connectors.execute(authRecord, 'OPENAI_CREATE_CHAT_COMPLETION', {
          model: 'gpt-4o-mini',
          messages: [
            { role: 'system', content: promptSistema },
            {
              role: 'user',
              content: 'ARQUIVO: ' + nomeArquivo + '\nCONVERSA EXPORTADA DO WHATSAPP:\n\n' + texto,
            },
          ],
          response_format: { type: 'json_object' },
          temperature: 0.2,
        })
        if (resChat && resChat.successful) {
          const d = resChat.data || {}
          const contentStr =
            d.choices && d.choices[0] && d.choices[0].message
              ? d.choices[0].message.content || ''
              : typeof d === 'string'
                ? d
                : ''
          if (contentStr) {
            const parsed = parseJson(contentStr)
            sugestoes = Array.isArray(parsed.sugestoes) ? parsed.sugestoes : []
            contatoIdSugerido = parsed.contato_id_sugerido || null
            resumo = String(parsed.resumo || '')
            iaUtilizada = 'openai'
          }
        } else {
          const errStr = String(resChat?.error || '')
          if (isNotConnectedError(errStr)) openaiDisponivel = false
          else console.log('Aviso OPENAI_CREATE_CHAT_COMPLETION (extraia-conversa):', errStr)
        }
      } catch (eOpen) {
        const msg = String(eOpen?.message || eOpen || '')
        if (isNotConnectedError(msg)) openaiDisponivel = false
        else console.log('Erro OpenAI (extraia-conversa):', eOpen)
      }
    }

    if (!sugestoes.length && geminiDisponivel) {
      try {
        const promptGemini =
          promptSistema +
          '\n\nARQUIVO: ' +
          nomeArquivo +
          '\nCONVERSA EXPORTADA DO WHATSAPP:\n\n' +
          texto +
          '\n\nLembrete: retorne EXCLUSIVAMENTE o objeto JSON puro, sem markdown.'
        const resGemini = $connectors.execute(authRecord, 'GEMINI_GENERATE_CONTENT', {
          prompt: promptGemini,
          temperature: 0.2,
        })
        if (resGemini && resGemini.successful) {
          const gData = resGemini.data || {}
          let contentStr = ''
          if (typeof gData === 'string') contentStr = gData
          else if (gData.text) contentStr = gData.text
          else if (gData.candidates && gData.candidates[0]?.content?.parts?.[0]?.text)
            contentStr = gData.candidates[0].content.parts[0].text
          else if (gData.response) contentStr = String(gData.response)

          if (contentStr) {
            const parsed = parseJson(contentStr)
            sugestoes = Array.isArray(parsed.sugestoes) ? parsed.sugestoes : []
            contatoIdSugerido = parsed.contato_id_sugerido || null
            resumo = String(parsed.resumo || '')
            iaUtilizada = 'gemini'
          }
        } else {
          const errStr = String(resGemini?.error || '')
          if (isNotConnectedError(errStr)) geminiDisponivel = false
          else console.log('Aviso GEMINI_GENERATE_CONTENT (extraia-conversa):', errStr)
        }
      } catch (eGem) {
        const msg = String(eGem?.message || eGem || '')
        if (isNotConnectedError(msg)) geminiDisponivel = false
        else console.log('Erro Gemini (extraia-conversa):', eGem)
      }
    }

    if (!iaUtilizada) {
      return c.json(400, {
        sucesso: false,
        codigo: 'IA_NAO_CONECTADA',
        mensagem:
          'Nenhuma IA está conectada. Conecte sua conta OpenAI ou Google Gemini (chave gratuita em aistudio.google.com) em Configurações → Memória Estratégica & Conectores.',
      })
    }

    // ---------- 4. Sanitização das sugestões (nada é gravado aqui) ----------
    const prioridadesValidas = ['baixa', 'media', 'alta', 'urgente']
    const sugestoesSanitizadas = sugestoes
      .map((s) => {
        const registro = String(s.registro || '').trim()
        if (!registro) return null
        let dataHora = String(s.data_hora || '').trim()
        if (dataHora && isNaN(new Date(dataHora).getTime())) dataHora = ''
        if (dataHora) dataHora = dataHora.slice(0, 16) // YYYY-MM-DDTHH:mm
        const prioridade = prioridadesValidas.includes(s.prioridade) ? s.prioridade : 'media'
        let contatoId = String(s.contato_id || '').trim() || null
        const contatoValido =
          contatoId && contatosCruzados.some((cc) => cc.contato_id === contatoId) ? contatoId : null
        return {
          registro: registro.substring(0, 4000),
          tipo_origem: 'whatsapp',
          data_hora: dataHora || null,
          prioridade: prioridade,
          contato_id: contatoValido,
          origem_ref: String(s.origem_ref || 'Conversa WhatsApp').substring(0, 120),
        }
      })
      .filter(Boolean)

    return c.json(200, {
      sucesso: true,
      ia_utilizada: iaUtilizada,
      resumo: resumo,
      contatos_cruzados: contatosCruzados,
      contato_id_sugerido: contatoIdSugerido || null,
      sugestoes: sugestoesSanitizadas,
    })
  } catch (err) {
    console.log('Erro geral em /backend/v1/extraia-conversa:', err)
    return c.json(500, {
      sucesso: false,
      codigo: 'ERRO_INTERNO',
      mensagem: 'Erro interno ao extrair conversa: ' + (err?.message || String(err)),
    })
  }
})
