# Arquivos do Lume

A primeira etapa já tem uma janela própria, aberta pela dock ou pelo painel. A navegação da etapa 3 começou antes das operações de escrita da etapa 2. O Explorador continua disponível e as associações do Windows ficam intactas. Referência de interação sugerida pela usuária — [Files](https://files.community/).

## Ponto de partida

A dock já aceita caminhos de pastas. DockService verifica destinos e Native.ShellImage fornece ícones. A Lixeira abre pelo Explorer. A janela usa os recursos dinâmicos dos widgets e independe da conta Juki. O serviço de operações de escrita fica para a próxima etapa.

## 1. Encontrar e abrir

A janela WPF FilesWindow tem lista virtualizada. Shell mantém a instância e a traz para a frente. Abra pelo ícone de pasta na dock, por “Arquivos do Lume” na seção Dock do painel ou por “Abrir no Lume” no menu de uma pasta fixada. O clique comum na pasta fixada continua igual.

A [prévia com vidro e divisória](../Arquivos-Vidro-Previa.html) simula a navegação com pastas fictícias. Ao abrir pelo ícone, o app inicia em Downloads à esquerda e Imagens à direita. Ao abrir uma pasta específica em uma nova janela, ela ocupa a esquerda. Se a janela já estiver aberta, o caminho solicitado vai para o painel ativo. Os favoritos ficam nas preferências do Lume. O duplo clique em um arquivo usa a associação do Windows e pode iniciar um programa.

- À esquerda, favoritos escolhidos pela pessoa e unidades disponíveis. No topo, Voltar, Avançar, Subir e caminho com segmentos clicáveis. Ctrl+L permite editar o caminho. Alt+Seta navega pelo histórico.
- No centro, nome, tipo, tamanho e data, com ordenação. Enter abre uma pasta ou usa o aplicativo associado ao arquivo. Ao voltar, recuperar seleção e rolagem. Oferecer “Abrir no Explorador”.
- FilesNavigation controla histórico e seleção. FolderReader enumera em lotes fora da interface e entrega a lista completa após ordenar. Cancelar a leitura anterior ao navegar e descartar respostas atrasadas. Diferenciar pasta vazia, acesso negado e unidade desconectada, mantendo o último caminho válido.
- A moldura e a lateral usam a paleta do Lume, com mais opacidade na área de leitura. A janela usa o próprio acrílico do Windows quando disponível e habilitado em Aparência. Sem desfoque, usa uma base opaca com as cores do tema. Painéis sólidos e alto contraste desativam o efeito.

Testes do núcleo cobrem 5 mil itens fictícios, nomes longos, acentos, acesso negado, unidade desconectada, histórico e leituras atrasadas. Ainda falta validar a interação WPF, inclusive rolagem, teclado e atalhos quebrados.

## 2. Operações confiáveis

Adicionar criar pasta, renomear, copiar, recortar, colar e enviar à Lixeira por um serviço separado de operações do Windows. Mostrar origem, destino e quantidade. Em conflitos, oferecer manter ambos, ignorar ou substituir com confirmação. Impedir mover uma pasta para dentro dela mesma. Se a Lixeira estiver indisponível, interromper e explicar.

Mostrar progresso, cancelamento e resultado por item. Em falha parcial, atualizar ambas as pastas e permitir repetir só as falhas. Testar arquivos bloqueados, falta de espaço, conflitos e remoção da unidade durante a cópia. Não apagar a origem de uma cópia incompleta.

## 3. Mais formas de navegar

A janela já oferece abas com histórico, filtro e modo de exibição independentes. Ctrl+T abre a pasta atual em outra aba e Ctrl+W fecha a aba em uso. Ctrl+F filtra nomes apenas na pasta aberta. O menu lateral pode ser ocultado. A grade mostra miniaturas de fotos e vídeos locais conforme aparecem na área visível, com símbolos quando indisponíveis. Arquivos offline, de rede ou com pontos de nova análise ficam sem miniatura. Para pastas grandes, prefira a lista virtualizada.

Cada painel tem histórico, seleção, filtro e visualização independentes. Clique ou use Shift+F6 para escolher o painel que recebe os comandos da barra superior. Arraste a divisória para ajustar a proporção por aba. F6 recolhe a direita sem perder a pasta ou a seleção e restaura o painel na mesma aba. Em abas novas com um só painel, F6 abre a pasta selecionada ou a atual à direita. O botão de abrir ao lado troca a pasta do painel oposto. Ctrl+Tab alterna abas. A barra de comandos inclui abrir, fixar, copiar caminho e abrir no Explorador. A prévia HTML inicia com duas pastas fictícias. Referências de interação do Files — [abas](https://files.community/docs/features/tabs), [lateral](https://files.community/docs/features/sidebar) e [visualizações](https://files.community/docs/features/layout).

## 4. Personalização

Adicionar tags locais opcionais separadas dos arquivos, com tratamento explícito para itens movidos ou ausentes. Permitir fundo personalizado apenas na janela, com área de leitura opaca e opção de voltar ao tema. No alto contraste, usar as cores do sistema. Nenhuma mudança no papel de parede do Windows.

Etapa 2 (operações de arquivo) implementada em `FileOps.cs` e `FilesPane.Operations.cs`, usando as rotinas do Windows. Pendente: etapa 4 (etiquetas).
