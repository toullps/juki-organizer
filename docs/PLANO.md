# Inventário, ordem e critérios de teste (31/12/2026)

Referências vistas só em vídeo/página (Windrobe instalado nunca foi testado): Windrobe; Seelen UI,
Droptop Four, Winstep Nexus, Rainmeter, BeWidgets (apenas como inspiração de estados, modos e presets).

## Inventário
| Área | No Lume | Falta |
|---|---|---|
| Dock | Iniciar, fixar/remover/reordenar, apps abertos, várias janelas, minimizar, lixeira, volume, relógio, onda, rótulo, 3 tamanhos, 3 modos | ícones da bandeja do Windows, apps da Store fixados, agrupamento em pastas |
| Música | faixa, widget, capa, tempo, busca, trocar player | letras (exigem fonte autorizada), volume por app |
| Juki | entrar, ver, criar (com repetição), editar, concluir, offline, conflito avisado | arquivar pelo site refletido com histórico, subtarefas, agenda/shows/notas |
| Conversas | avisos do Windows (experimental), abrir Discord | chamada, mute, responder |
| Foco | 5/10/25 min | 15/45/60, modo ADHD, lista de sites (nada de bloquear sem pedir) |
| Aparência | tema Lago, sólido, tamanho do texto | presets, materiais, papéis de parede, cursores, efeitos |
| Widgets | relógio, Hoje, música | clima, fotos, mood board, água, lua, contagem, hábitos, nota, leitura, frase |
| Space | — | escrita, quadro de desenho, agenda semanal, estados |
| Outros | — | gato, busca de arquivos, janela de arquivos própria, prateleira, histórico de cópia, lembretes, gravação de tela, espaço em disco |

## Ordem proposta
1. **Base (agora):** testar dock, música e Juki no PC e corrigir.
2. **Acabamento:** 2 temas/presets, papel de parede, ajustes finos de movimento, DPI e telas.
3. **Widgets simples:** fotos, contagem regressiva, hábitos, água, lua, nota; do Juki: leituras e shows.
4. **Foco e gato:** durações extras, gato configurável.
5. **Maiores:** Space/agenda, mood board, busca e janela de arquivos.
6. **Sensíveis, só com pedido explícito:** histórico de cópia, gravação de tela, bloqueio de sites, limpeza.

## Critérios de teste no Windows
- **Spotify:** com o app tocando, faixa e widget mostram título, artista e capa certos; troca de faixa em até 2 s;
  tocar/pausar, anterior, próxima e arrastar o tempo funcionam; fechar o Spotify limpa o widget; com Chrome
  tocando junto, o Spotify tem prioridade e "Trocar player" alterna.
- **Juki:** só tarefas "teste lume" no começo. Criar/editar/concluir nos dois lados; offline e religar; editar o
  mesmo campo nos dois lados mostra o aviso; repetição "dias úteis" aparece no site; desconectar limpa o PC.
- **Dock:** onda sem saltos; abrir, trazer, minimizar; duas janelas mostram a lista; arrastar reordena;
  os três modos; tela cheia; 100% e 150% de escala; dois monitores; "Reduzir movimento".
- **Desempenho:** CPU parada abaixo de 1% e memória após 10 min (ainda não medidos).

## Discord: o que é possível
- Controle oficial (mensagens, mute, ensurdecer, sair) é pelo RPC local. Os escopos `rpc.*` exigem aprovação do
  Discord; a documentação antiga do RPC fala em lista de até 50 testadores durante o desenvolvimento.
  Caminho possível a investigar: a pessoa cria o próprio aplicativo no portal do Discord e o autoriza para a
  própria conta. **Não testado**; depende de criar o aplicativo e guardar o segredo dele só neste PC.
- Rich Presence só publica "o que estou fazendo": não lê mensagens nem controla chamada.
- Alternativa implementada: ler avisos que o Windows já mostrou (`UserNotificationListener`). A Microsoft pede
  a capacidade no manifesto (app empacotado); sem pacote o Windows pode negar ou devolver lista vazia.
  **Só o teste no PC responde.** Se falhar, a saída é um pacote de identidade assinado.
- Nunca: token pessoal, self-bot, modificar o cliente do Discord.
- Fontes: https://docs.discord.com/developers/topics/oauth2 ·
  https://learn.microsoft.com/windows/apps/develop/notifications/app-notifications/notification-listener ·
  https://support.discord.com/hc/articles/115002192352

## Barra do Windows (depois, só se pedido)
Modo opcional e reversível a investigar depois da dock estável: ocultação automática do Windows e/ou appbar
reservando a borda. Testar Iniciar, bandeja, notificações, vários monitores e tela cheia. Nada é alterado hoje.
- https://support.microsoft.com/en-us/windows/experience/personalization/customize-the-taskbar-in-windows
- https://learn.microsoft.com/en-us/windows/win32/shell/application-desktop-toolbars

## Juki novo (ligado, falta testar com a conta real)
O Lume usa o servidor e o formato do Juki atual (`records` + `push_records`). Testado só com servidor fictício.
Lê tarefas, ocorrências, ajustes e pontos; grava tarefas, ocorrências e pontos (10 por tarefa, como no site,
a partir de 01/01/2027). Não mostra etapas, prazos, vários dias, agenda, hábitos nem os lembretes do celular
(a lista de lembretes só é recalculada quando o site abre).

## Próxima etapa de design (ainda não implementada)
Referência observada no vídeo do Windrobe: onda na dock, nome do ícone, looks que combinam wallpaper, widgets,
dock e gato. Curvas e implementação deles não são conhecidas; os números abaixo são ponto de partida.
- Movimento macio e responsivo, sem gelatina: hover 150–250 ms, painéis 200–350 ms, ícone principal +10–20%,
  passagem do ponto 2–5%, compressão no clique 2–4%.
- Mola amortecida que muda de destino a partir do estado atual (sem saltos nem atraso no clique; área clicável
  estável). `ElasticEase` só se ficar com no máximo um rebote.
- Notch: a pílula cresce até virar o painel, interpolando tamanho e cantos, e volta.
- Intensidade ajustável ou desligada, respeito à redução de movimento do Windows, opção opaca e legível.
- Looks inspirados no Juki novo: Rosinha sobre papel primeiro; depois Pérola, Baunilha, Lavanda, Céu e Jardim.
  Sem sistema de níveis; contraste e tamanho independentes do look; wallpaper opcional.
- https://learn.microsoft.com/pt-br/dotnet/desktop/wpf/graphics-multimedia/easing-functions
