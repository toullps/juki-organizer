# Limitações e pendências

## Não verificado
- O app compila no Windows (GitHub Actions), e a versão 0.1 foi aberta num PC; as novidades ainda não.
  Os 20 testes do núcleo passam em Linux e Windows.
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
- Dock inferior. A Central de Controle permite reativar a barra nativa e abrir a bandeja. A ocultação é global e a dock ocupa um monitor. Após recriação das janelas do Explorer, a visibilidade anterior de identificadores desconhecidos é presumida visível.
- Tempo real com o Juki: depende de incluir a tabela `records` no `supabase_realtime` (servidor) e de
  publicar a mudança correspondente no site. Sem isso, o Lume confere a cada minuto.
- Música: letras só quando o LRCLIB tem versos com tempo para a mesma duração; sem volume por app; busca depende do player aceitar.
- Avisos de conversas: experimental; pode não funcionar sem pacote instalado.
- Foco: não continua se o app for fechado.

## Ainda não existe
Temas Papel e Ameixa, papel de parede, calendário, fotos, notas, perfis, mascote, efeitos,
subtarefas, edição de repetição, lembretes, hábitos, wishlist, leituras, shows,
instalador, exportação/importação.

## Arquivos, widgets e visuais

- O Windows não permite substituir o Explorador por completo: janelas de abrir/salvar, "Mostrar na pasta" de alguns programas, "Este Computador", Lixeira, celular e o menu de contexto de outros programas continuam nele.
- Com "Abrir pastas no Arquivos do Lume" ligado, mover ou apagar o Lume quebra a abertura de pastas até desmarcar (ou rodar `restaurar-explorador.cmd` na pasta de dados).
- Trocar o visual guarda só a imagem de fundo anterior; apresentação de slides ou imagens diferentes por monitor precisam ser reconfiguradas no Windows.
- Efeitos só na tela principal. O volume por programa lista quem usa a saída de som padrão.
- Não verificado no PC da usuária: aparência das telas novas, arrastar e soltar, Win+E, efeitos e volume com áudio real (a máquina de compilação não tem som).
