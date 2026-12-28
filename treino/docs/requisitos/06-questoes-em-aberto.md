# 6. Questões em aberto

Decisões por tomar. Cada uma tem a proposta que o backend segue hoje; mudar é mudar uma constante.

| # | Questão | Proposta actual | Quem decide |
|---|---|---|---|
| 1 | O desenho do Chase diz "3 minutos dá 50 %" para 25:40 contra 31:20. Pela fórmula, a vantagem justa é 5:40. O desenho é ilustrativo ou há outro critério (forma recente)? | Riegel + 3 % de variação; as opções de 1, 2 e 3 min mostram a hipótese de cada uma. | Produto |
| 2 | Limite de velocidade a correr: 25 km/h numa janela de 30 s? (O desenho mostra um troço a 38 km/h como exemplo.) | 25 km/h | Produto + equipa MUNTU |
| 3 | O território deve contar também a caminhar e de bicicleta? | Corrida e caminhada sim, bicicleta não (limite de 20 km/h). | Produto |
| 4 | Cores de território repetidas no mesmo bairro: impedir, ou deixar e mostrar o nome? | Deixar repetir. | Design |
| 5 | Onde vêm as vias rápidas e sem passeio? OpenStreetMap (`highway=trunk/motorway`, `sidewalk=no`) é incompleto em Angola. | Tabela `excluded_cells` mantida pela equipa MUNTU, com importação inicial do OSM. | Operação |
| 6 | Revisão de actividades em 48 h: quem na equipa MUNTU, e com que ferramenta? | Consola de operação do Ginásio (`/operacao`), fase 2. | Operação |
| 7 | Os patrocinadores pagam por inscrição, por km ou por troca? | Por troca (RN-T66); números agregados só. | Negócio |
| 8 | Push: Expo Push (mais simples) ou FCM/APNs directo? | Expo Push na fase 2, com o `outbox` como fila. | Engenharia |
| 9 | Mosaicos do mapa: alojar o ficheiro PMTiles de Angola num bucket próprio, ou usar um serviço (MapTiler, Stadia)? | Alojar (custo fixo baixo, sem contagem por visita). Ver [mapa](../arquitectura/mapa.md). | Engenharia + custos |
| 10 | A Lei n.º 22/11 pede registo do tratamento na APD (Agência de Protecção de Dados). Já foi feito para o MUNTU? | Fazer antes do lançamento público. | Jurídico |
