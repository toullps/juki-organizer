# Progresso — Lume Desktop

Atualizado em 31/12/2026.

## Objetivo
- Desktop personalizável para Windows ligado ao Juki Organizer, com dock de apps e faixa superior como destaques.
- Arte e ícones próprios.
- A especificação completa fica fora do repositório público (está na cópia local do projeto).

## Feito
- [Arquivos do Lume](ARQUIVOS.md) — primeira etapa implementada com histórico, atalhos, favoritos e lista por pasta. Validação visual pendente.
- Entrega 1: bandeja, painel, tema Lago (com sólido/alto contraste), relógio, Hoje, lista completa,
  edição de posição, armazenamento local, recuperação, primeiro uso, instância única.
- Antecipado: dock, faixa superior (mídia, Hoje, foco, atalhos), iniciar com o Windows.
- Juki: login, cache, fila offline, gravação com controle de versão, cópias de recuperação.

## Estado real (31/12/2026, noite)
- A usuária abriu a versão 0.1 no PC: relógio, Hoje, dock, faixa e tela do Juki apareceram; a faixa reconheceu
  um vídeo do Chrome. Spotify e sincronização do Juki não foram testados.
- Versão atual: música com capa/busca e widget, nova dock, animações, repetição, conflitos avisados,
  avisos do Windows (experimental). 20/20 testes; compila no Windows; no GitHub Actions o app abriu com dados
  fictícios e gerou as capturas sem erro. **As capturas ainda não foram vistas** (download bloqueado na sessão).
- Teste no PC (31/12): a dock dava erro quando um app novo abria (relógio reaproveitado preso ao contêiner
  antigo). Reproduzido nas capturas, que agora remontam a dock, e corrigido. Também corrigidos o ícone
  Iniciar ausente, o alinhamento dos ícones e o recuo das tarefas (conferidos por medição em
  `resultado.txt`). Falta confirmar no PC.
- Teste da build 53058062192: dock, três modos e Spotify web funcionaram. Juki não entrou ("Sem conexão";
  causa desconhecida — a próxima build mostra a etapa que falhou). Corrigido sem confirmação no PC: mensagens
  dos avisos não apareciam; widgets sumiam ao clicar/Win+D/cancelar edição (hipótese de ordem das janelas).
- Conector refeito para o Juki novo (25/25 testes com servidor fictício). O Juki em desenvolvimento muda
  rápido: se `src/core/model.ts` ou `actions.ts` mudarem no site, revisar `JukiRecords.cs`.
- Próximo passo: roteiro de `docs/PLANO.md` no PC.

### Noite de 31/12
- Looks do Juki (Rosinha, Pérola, Baunilha, Lavanda, Céu, Jardim) e Lago, claro/escuro/automático,
  com contraste testado. Animações com mola na dock, botões e faixa. Opção (desligada) de esconder a barra.
- Juki: corrigida perda de alteração quando o site gravava o mesmo item durante o envio; escuta de
  tempo real com reconexão. 29 testes. Falta o ok para ligar a tabela ao tempo real e publicar o site.

## Ilha como nas referências (31/12, noite)
- Letras (LRCLIB) na ilha, na pílula e no widget; cabeçalho só com ícones; fundo tingido pela capa.
- Falta ver no PC. Próximos: visuais completos (papel de parede, cor e vidro), widgets e galeria, mascote e janela central.

## Decisões
- Sem pacotes de terceiros: SQLite do Windows via P/Invoke; MVVM próprio; testes em console.
- Juki é um documento JSON por pessoa (`app_state`, `save_app_state` com `p_base_rev`). O Lume aplica
  alterações pequenas e idempotentes (`TaskOp`) e preserva o resto. `version` precisa ser 1.
- Com o Juki conectado, tarefas novas vão para o Juki. Tarefas locais anteriores continuam locais.
- Recorrência é porte de `src/domain/recurrence.ts`; se o site mudar, atualizar `Recurrence.cs` e `TaskDocument.cs`.

## Próximas entregas
Ver `docs/PLANO.md`.

## Atualização única: central, widgets, visuais, ilha e Arquivos

Feito e compilado no Windows (abre todas as telas novas, renderiza os 5 papéis de parede, testa copiar/renomear/mover e liga/desliga a pasta padrão). Falta o teste de uso no PC.
Ainda não feito das referências: letras em painel lateral, busca global nova, baixador, cursores coloridos, mural ("mood board"), livro e frase.
