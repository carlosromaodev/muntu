# MUNTU RUN · versão local para Expo Go

## Como testar

No Samsung, na mesma rede Wi-Fi do MateBook, abrir `exp://<IP_LOCAL>:8091` no Expo Go. Se já estiver aberto, recarregar. A API responde em `http://<IP_LOCAL>:8091/v1/saude` através do Metro e em `http://127.0.0.1:3100/v1/saude` no computador. Os serviços temporários continuam com os nomes técnicos de Treinos.

1. Sem sessão, esperar pelo símbolo e pela revelação de RUN. A entrada fica à espera do toque. «Começar a correr» abre a apresentação sem pedir GPS.
2. Percorrer os quatro cartões. «Meu território» é um polígono de demonstração em Talatona sobre o mapa da app, com atribuição OpenFreeMap e OpenStreetMap. O mapa precisa de internet. As outras três cenas são imagens realistas geradas para a app, inspiradas na Marginal, no Miradouro da Lua e na Ilha de Luanda. Estão incluídas localmente em duas resoluções, 416 × 244 e 832 × 488.
3. Escolher criar conta ou entrar. Na pré-visualização, usar o código apresentado pelo próprio ecrã de teste. Uma conta nova segue para o perfil e uma conta completa abre o Início. A corrida depende de sessão e de acesso à localização.
4. Com sessão ativa, reabrir a aplicação. A entrada segue automaticamente para o Início. A redução de movimento do sistema elimina a espera pela animação.

## Âmbito

O nome visível e o manifesto passam a MUNTU RUN. Os identificadores técnicos, o esquema de links, o armazenamento de sessão e a base de teste foram preservados. O catálogo de rotas e as entradas diretas excluem força, máquinas e vínculos de ginásio. Mantêm-se os registos GPS, ritmos, recordes, histórico, território, percursos, planos e intervalos de corrida, desafios, grupos, revezamentos, comunidade e classificações. Registos antigos de outras modalidades não são convertidos nem apagados. Os filtros e as validações também se aplicam na API, incluindo eventos mistos, lotes e ligações diretas.

## Verificação

- TypeScript da app e do backend sem erros. Testes do backend com base em memória em série, 69 passaram em 69.
- 214 entradas de navegação coincidem com o gerador e os ecrãs. 57 com barra de separadores. 192 destinos literais distintos encontrados no código sem ligação em falta.
- `node tools/test-entrada.cjs` exercita os componentes de entrada e acesso com respostas e navegação simuladas. Cobre hidratação tardia, sessão ativa, regresso, redução de movimento, toque duplo, cartões, termos, telefone com +244, erro, nova tentativa e destinos dos dois perfis.
- Manifesto Android, bundle servido pelo Expo Go, bundle completo e verificação de saúde da API na rede local com HTTP 200. Sem publicação, migração ou alteração de dados reais.
- Os seis JPEG servidos pela rota declarada pelo Metro foram comparados com os originais locais, byte a byte. Sem credenciais, as rotas de atividades, perfil, salas, evolução, grupos e temporizadores devolveram HTTP 401. As rotas antigas de máquinas, ginásios, plano de força, força e exercícios devolveram HTTP 404.
- A recuperação é uma estimativa. Relógio GPS e cinta cardíaca continuam indicados como funcionalidades futuras.
- O teste local não substitui uma corrida real no Samsung. Ficam por observar no aparelho o mapa em WebView, os gestos, GPS, vibração e integração de sessão. Sem APK assinado, SMS real, cobrança, autenticação social externa ou chamada de voz real.

O arquivo original `.run-snapshots/antes-run-01.tar.gz` foi preservado. As cópias de código, testes e recursos não incluem credenciais, dependências nem base de dados de utilização.

## Cópia de entrega

O arquivo `.run-snapshots/muntu-run-final-01.tar.gz` reúne a app nativa, o código da API e a sua compilação, os testes e os recursos. A soma SHA-256 está em `.run-snapshots/muntu-run-final-01.tar.gz.sha256`. A cópia não inclui o servidor em execução, dados do utilizador ou credenciais. Para repor, usar uma pasta vazia para que ficheiros de rotas de versões anteriores não reapareçam.
