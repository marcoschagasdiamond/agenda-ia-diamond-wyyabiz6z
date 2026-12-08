// Migração 1762800038 — Anexos de documento no assunto da Folha do Dia.
// Campo arquivo (múltiplo) na coleção folha_dia: PDF, imagem, texto, planilha,
// word etc. Exibidos no lançamento com possibilidade de abrir/baixar depois.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('folha_dia')
    if (!col.fields.getByName('arquivos_assunto')) {
      col.fields.add(
        new FileField({
          name: 'arquivos_assunto',
          maxSelect: 10,
          maxSize: 20971520, // 20MB por arquivo
          mimeTypes: [
            'application/pdf',
            'image/png',
            'image/jpeg',
            'image/webp',
            'image/gif',
            'text/plain',
            'text/csv',
            'application/json',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          ],
        }),
      )
    }
    col.addIndex('idx_folha_dia_arquivos_assunto', false, 'arquivos_assunto', '')
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('folha_dia')
    try {
      col.removeIndex('idx_folha_dia_arquivos_assunto')
    } catch (_) {
      // índice pode não existir em bases antigas
    }
    try {
      const campo = col.fields.getByName('arquivos_assunto')
      if (campo) col.fields.remove(campo)
    } catch (_) {
      // campo já ausente — down idempotente
    }
    app.save(col)
  },
)
