import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/hooks/use-auth'
import { diamondApi } from '@/services/diamondApi'
import { Sparkles, Brain, CheckCircle2, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from '@/components/ui/card'
import { useToast } from '@/hooks/use-toast'

// Um perfil conta como "completo" quando as 4 perguntas fundamentais têm resposta.
function respostasCompletas(
  respostas?: {
    quem_e_voce?: string
    o_que_faz?: string
    quais_projetos?: string
    quais_objetivos?: string
  } | null,
): boolean {
  return Boolean(
    respostas?.quem_e_voce?.trim() &&
    respostas?.o_que_faz?.trim() &&
    respostas?.quais_projetos?.trim() &&
    respostas?.quais_objetivos?.trim(),
  )
}

export default function Onboarding() {
  const { user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [quemEVoce, setQuemEVoce] = useState('')
  const [oQueFaz, setOQueFaz] = useState('')
  const [quaisProjetos, setQuaisProjetos] = useState('')
  const [quaisObjetivos, setQuaisObjetivos] = useState('')
  const [posicionamento, setPosicionamento] = useState('')
  const [precos, setPrecos] = useState('')
  const [loading, setLoading] = useState(false)
  // Estado da verificação do perfil existente:
  // - 'consultando': ainda buscando o perfil no banco
  // - 'indefinido': falha de rede / erro de consulta — não decide nada
  // - 'completo': perfil existe e respostas_onboarding completo
  // - 'incompleto' | 'inexistente': exibe o formulário
  const [estadoPerfil, setEstadoPerfil] = useState<
    'consultando' | 'indefinido' | 'completo' | 'incompleto' | 'inexistente'
  >('consultando')
  const [perfilId, setPerfilId] = useState<string | null>(null)
  const [verificando, setVerificando] = useState(false)

  // Consulta direta ao banco (tolerante a falha de rede) — o profile do contexto
  // pode ainda não ter carregado ou estar desatualizado.
  const verificarPerfil = React.useCallback(async () => {
    if (!user) return
    setVerificando(true)
    setEstadoPerfil('consultando')
    try {
      const { perfil, erro } = await diamondApi.verificarPerfilOnboarding(user.id)
      if (erro) {
        setEstadoPerfil('indefinido')
        return
      }
      if (!perfil) {
        setPerfilId(null)
        setEstadoPerfil('inexistente')
        return
      }
      setPerfilId(perfil.id)
      if (respostasCompletas(perfil.respostas_onboarding)) {
        setEstadoPerfil('completo')
      } else {
        // Pré-preenche o formulário com o que já existe no perfil
        setQuemEVoce(perfil.respostas_onboarding?.quem_e_voce || '')
        setOQueFaz(perfil.respostas_onboarding?.o_que_faz || '')
        setQuaisProjetos(perfil.respostas_onboarding?.quais_projetos || '')
        setQuaisObjetivos(perfil.respostas_onboarding?.quais_objetivos || '')
        setPosicionamento((perfil.posicionamento as string) || '')
        setPrecos((perfil.precos as string) || '')
        setEstadoPerfil('incompleto')
      }
    } catch {
      setEstadoPerfil('indefinido')
    } finally {
      setVerificando(false)
    }
  }, [user])

  useEffect(() => {
    verificarPerfil()
  }, [verificarPerfil])

  // Perfil completo: o onboarding nem deve aparecer — leva direto ao dashboard.
  // A tela com o botão "Continuar" (abaixo) cobre o instante antes do redirect
  // e o caso raro de o onboarding abrir mesmo com o perfil completo.
  // Atualiza o profile do contexto antes de navegar para o Dashboard não
  // redirecionar de volta ao /onboarding (evita ping-pong de rotas).
  useEffect(() => {
    if (estadoPerfil !== 'completo') return
    let ativo = true
    const t = setTimeout(async () => {
      try {
        await refreshProfile()
      } catch {
        /* melhor-esforço */
      }
      if (ativo) navigate('/', { replace: true })
    }, 600)
    return () => {
      ativo = false
      clearTimeout(t)
    }
  }, [estadoPerfil, navigate, refreshProfile])

  // Sincroniza o formulário quando o profile do contexto chega depois (pré-preencher)
  const preenchidoRef = useRef(false)
  useEffect(() => {
    if (estadoPerfil !== 'incompleto' || preenchidoRef.current) return
    if (profile?.respostas_onboarding) {
      preenchidoRef.current = true
      setQuemEVoce((v) => v || profile.respostas_onboarding?.quem_e_voce || '')
      setOQueFaz((v) => v || profile.respostas_onboarding?.o_que_faz || '')
      setQuaisProjetos((v) => v || profile.respostas_onboarding?.quais_projetos || '')
      setQuaisObjetivos((v) => v || profile.respostas_onboarding?.quais_objetivos || '')
      setPosicionamento((v) => v || (profile.posicionamento as string) || '')
      setPrecos((v) => v || (profile.precos as string) || '')
    }
  }, [profile, estadoPerfil])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      navigate('/login')
      return
    }

    if (!quemEVoce.trim() || !oQueFaz.trim() || !quaisProjetos.trim() || !quaisObjetivos.trim()) {
      toast({
        title: 'Perguntas obrigatórias',
        description: 'Por favor, responda as quatro perguntas fundamentais do Segundo Cérebro.',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      await diamondApi.saveOnboarding(
        user.id,
        {
          quem_e_voce: quemEVoce,
          o_que_faz: oQueFaz,
          quais_projetos: quaisProjetos,
          quais_objetivos: quaisObjetivos,
          posicionamento,
          precos,
        },
        perfilId ?? undefined,
      )

      await refreshProfile()

      toast({
        title: 'Segundo Cérebro Ativado!',
        description: 'Suas informações foram salvas permanentemente e alimentarão o Agente IA.',
      })

      navigate('/')
    } catch (err) {
      toast({
        title: 'Erro ao salvar',
        description: (err as Error)?.message || 'Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  // Enquanto o estado do perfil não está decidido, mostra apenas um placeholder
  if (estadoPerfil === 'consultando') {
    return (
      <div className="min-h-screen py-10 px-4 flex items-center justify-center bg-[#F4F2EE] text-xs text-[#5B6470]">
        Carregando seu perfil...
      </div>
    )
  }

  // Falha de rede / erro de consulta: NÃO redireciona nem decide sozinho.
  // Oferece tentar de novo e um "Continuar" para não travar o usuário.
  if (estadoPerfil === 'indefinido') {
    return (
      <div className="min-h-screen py-10 px-4 flex items-center justify-center bg-[#F4F2EE]">
        <div className="w-full max-w-md text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#0F766E] mx-auto flex items-center justify-center text-white shadow-lg">
            <Brain className="w-8 h-8" />
          </div>
          <h1 className="text-lg font-semibold text-[#1A1D21]">
            Não foi possível verificar seu perfil
          </h1>
          <p className="text-sm text-[#5B6470]">
            Houve um problema de conexão ao consultar o seu cadastro. Tente novamente ou continue
            direto para o app.
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            <Button
              variant="outline"
              onClick={verificarPerfil}
              disabled={verificando}
              className="text-xs border-[#E5E1D8]"
            >
              {verificando ? 'Verificando...' : 'Tentar novamente'}
            </Button>
            <Button
              onClick={() => navigate('/')}
              className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs px-5 shadow-sm font-medium"
            >
              Continuar para o app
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Perfil já completo: oferece ir direto ao app (o formulário permanece acessível
  // abaixo, já pré-preenchido, caso o usuário queira revisar/atualizar).
  if (estadoPerfil === 'completo') {
    return (
      <div className="min-h-screen py-10 px-4 flex items-center justify-center bg-[#F4F2EE]">
        <div className="w-full max-w-md text-center space-y-4 animate-fade-in-up">
          <div className="w-14 h-14 rounded-2xl bg-emerald-600 mx-auto flex items-center justify-center text-white shadow-lg">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#1A1D21]">
            Segundo Cérebro já ativado
          </h1>
          <p className="text-sm text-[#5B6470]">
            Detectamos que seu perfil já está completo. Você pode continuar direto para o app ou
            revisar suas respostas abaixo.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              onClick={() => navigate('/')}
              className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs px-5 shadow-sm font-medium w-full sm:w-auto"
            >
              Continuar
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
            <Button
              variant="outline"
              onClick={() => setEstadoPerfil('incompleto')}
              className="text-xs border-[#E5E1D8] w-full sm:w-auto"
            >
              Revisar respostas
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen py-10 px-4 flex items-center justify-center bg-[#F4F2EE]">
      <div className="w-full max-w-2xl animate-fade-in-up">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-[#0F766E] mx-auto flex items-center justify-center text-white shadow-lg mb-3">
            <Brain className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1A1D21]">
            Ativação do Segundo Cérebro
          </h1>
          <p className="text-sm text-[#5B6470] mt-1 max-w-lg mx-auto">
            Guarde essas informações uma única vez. O sistema lembrará de tudo permanentemente ao
            longo de semanas ou meses.
          </p>
        </div>

        <Card className="border-[#E5E1D8] shadow-sm bg-white">
          <CardHeader className="border-b border-[#E5E1D8]/60 pb-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0F766E]" />
              <CardTitle className="text-base font-semibold text-[#1A1D21]">
                Template de Cadastro Inicial (Obrigatório)
              </CardTitle>
            </div>
            <CardDescription className="text-xs text-[#5B6470]">
              Estas 4 respostas estruturam o contexto do seu negócio, posicionamento e decisões.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-5 pt-5">
              {/* Pergunta 1 */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#1A1D21] flex items-center justify-between">
                  <span>1. Quem é você? *</span>
                  <span className="text-[10px] text-[#5B6470]">
                    Nome, formação, perfil profissional
                  </span>
                </Label>
                <Input
                  required
                  placeholder="Ex: Marcos Chagas, consultor estratégico e fundador..."
                  value={quemEVoce}
                  onChange={(e) => setQuemEVoce(e.target.value)}
                  className="text-sm border-[#E5E1D8]"
                />
              </div>

              {/* Pergunta 2 */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#1A1D21] flex items-center justify-between">
                  <span>2. O que você faz? *</span>
                  <span className="text-[10px] text-[#5B6470]">
                    Sua proposta de valor e serviços
                  </span>
                </Label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Ex: Ajudo marcas e executivos a estruturarem precificação, expansão digital e lançamentos de alto valor..."
                  value={oQueFaz}
                  onChange={(e) => setOQueFaz(e.target.value)}
                  className="text-sm border-[#E5E1D8]"
                />
              </div>

              {/* Pergunta 3 */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#1A1D21] flex items-center justify-between">
                  <span>3. Quais são seus projetos? *</span>
                  <span className="text-[10px] text-[#5B6470]">
                    Projetos ativos, clientes e iniciativas
                  </span>
                </Label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Ex: Consultoria de e-commerce Loja Y, mentoria de precificação para agências, desenvolvimento de devices..."
                  value={quaisProjetos}
                  onChange={(e) => setQuaisProjetos(e.target.value)}
                  className="text-sm border-[#E5E1D8]"
                />
              </div>

              {/* Pergunta 4 */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-[#1A1D21] flex items-center justify-between">
                  <span>4. Quais são seus objetivos? *</span>
                  <span className="text-[10px] text-[#5B6470]">Metas de curto e médio prazo</span>
                </Label>
                <Textarea
                  required
                  rows={2}
                  placeholder="Ex: Consolidar rotina operacional sem gargalos, manter histórico impecável com clientes e acelerar entregas..."
                  value={quaisObjetivos}
                  onChange={(e) => setQuaisObjetivos(e.target.value)}
                  className="text-sm border-[#E5E1D8]"
                />
              </div>

              {/* Campos Complementares */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E5E1D8]/60">
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#1A1D21]">
                    Posicionamento de Mercado (Opcional)
                  </Label>
                  <Input
                    placeholder="Ex: Consultoria Premium e Estratégica"
                    value={posicionamento}
                    onChange={(e) => setPosicionamento(e.target.value)}
                    className="text-sm border-[#E5E1D8]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium text-[#1A1D21]">
                    Política de Preços / Honorários (Opcional)
                  </Label>
                  <Input
                    placeholder="Ex: R$ 15.000/mês retainer ou R$ 30k projeto"
                    value={precos}
                    onChange={(e) => setPrecos(e.target.value)}
                    className="text-sm border-[#E5E1D8]"
                  />
                </div>
              </div>
            </CardContent>
            <CardFooter className="flex justify-between items-center border-t border-[#E5E1D8]/60 py-4">
              <span className="text-xs text-[#5B6470] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Armazenado no banco com criptografia
              </span>
              <Button
                type="submit"
                disabled={loading}
                className="bg-[#0F766E] hover:bg-[#0D5C56] text-white text-xs px-5 shadow-sm font-medium"
              >
                {loading ? 'Gravando Memória...' : 'Salvar e Abrir Dashboard'}
                <ArrowRight className="w-4 h-4 ml-1.5" />
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}
