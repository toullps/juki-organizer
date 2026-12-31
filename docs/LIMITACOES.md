# Limitações e pendências

## Não verificado
- O projeto visual (`src/Lume.App`) **ainda não foi compilado nem executado em Windows**.
  Só o núcleo (`Lume.Core`) foi compilado e testado (14 testes, em Linux).
- O `winsqlite3.dll` do Windows e o DPAPI não foram exercitados.
- A sincronização foi testada contra uma imitação do Supabase, não contra a conta real.
- Win+D, Alt+Tab, reinício do Explorer, várias telas e escalas: a verificar.

## Comportamento
- "Mostrar área de trabalho" pode esconder os widgets; o app tenta trazê-los de volta. Se falhar: bandeja → Recuperar janelas.
- Monitor desconectado: o widget vai para o principal e volta sozinho quando o monitor retorna.
- Juki: se o site estiver aberto **com mudanças ainda não salvas** quando o Lume grava, o site pergunta qual versão manter.
  Escolha **a da nuvem** para não perder o que veio do Lume (e refaça a mudança do site).
- Excluir de vez não existe no Lume: há *Arquivar* (reversível na hora e visível no site em Arquivadas).
- Rotinas: editar título, hora, prioridade ou notas vale para a série; data vale só para aquela ocorrência.
- "Fixar" e a ordem manual ficam só neste PC.
- Dock: ponto de "aberto" só para programas clássicos (.exe ou atalho sem argumentos); apps da Store e PWAs abrem normalmente, sem o ponto.
- Dock só na parte de baixo, sem ocultação automática.
- Faixa: sem letras de música nem controle de volume.
- Foco: não continua se o app for fechado.

## Ainda não existe
Temas Papel e Ameixa, papel de parede, calendário, fotos, notas, perfis, mascote, efeitos,
subtarefas, recorrência criada no Lume, lembretes, hábitos, wishlist, leituras, shows,
instalador, exportação/importação.
