# Barra do Lume

A comparação usa as [funções da barra de tarefas](https://support.microsoft.com/pt-br/windows/experience/personalization/customize-the-taskbar-in-windows) e os [atalhos do Windows](https://support.microsoft.com/en-us/accessibility/windows/keyboard-shortcuts-in-windows) documentados pela Microsoft. A barra nativa não apareceu no inventário de janelas acessíveis durante a revisão. As funções abaixo descrevem o código desta versão. A lista pessoal de ícones e a execução no Windows ainda precisam de conferência.

## Painéis da dock

O clique principal abre um painel de vidro do Lume sobre o ícone. Use Esc, clique fora ou clique no mesmo ícone para fechar. O botão direito oferece opções avançadas do Windows. [Prévia interativa](../Lume-Paineis-Previa.html) com dados fictícios e volume simulado.

A pesquisa usa os atalhos do menu Iniciar, apps empacotados identificados pelo Shell, itens fixados e janelas abertas. A lista de apps fica na memória por um minuto. Digite termos em qualquer ordem. Use Enter para escolher o primeiro resultado ou a seta para baixo para navegar. A pesquisa não indexa documentos.

| Ação | Onde encontrar |
| --- | --- |
| Iniciar | Atalhos do Lume, busca e lista de apps. Botão direito para comandos avançados. |
| Pesquisa e janelas | Lupa e janelas ou central da seta. Clique em uma janela para ativá-la ou no × para fechar. |
| Áreas virtuais | Botão direito no Iniciar → Visão de tarefas do Windows |
| Fixar, reordenar, desafixar | Clique direito no aplicativo ou arraste os atalhos |
| Trazer atalhos clássicos | Painel → Dock → Escolher atalhos da barra do Windows. Só são adicionadas as referências escolhidas. A ordem do Explorer não é importada e o vínculo pode quebrar se o Windows remover o atalho. |
| Trocar, minimizar e restaurar | Clique no app. Com várias janelas, escolha uma miniatura ou use Ctrl+clique para percorrer. Shift+clique solicita outra instância. |
| Prévia e fechar | Deixe o ponteiro no ícone de um programa aberto. Use o × da janela ou o menu do app. O programa pode solicitar confirmação ou salvamento. |
| Atividade | Ponto para app aberto, traço para app ativo ou grupo e realce laranja quando o Windows entrega um pedido de atenção. |
| Widgets e clima, Gerenciador de Tarefas, configurações | Botão direito na seta. A disponibilidade dos painéis nativos depende do Windows. |
| Configurações rápidas | Rede, bateria e idioma mostram o estado no Lume. Botão direito na rede ou no som para opções do sistema. |
| Volume | Clique no alto-falante para volume, mudo e reprodução. A roda ajusta a saída e o botão central alterna o mudo. O controle usa o [áudio do dispositivo de saída](https://learn.microsoft.com/en-us/windows/win32/api/endpointvolume/nn-endpointvolume-iaudioendpointvolume). |
| Teclado | Clique na sigla para consultar. Botão direito na seta → Idioma e teclado para trocar pelo Windows. |
| Calendário e avisos | O relógio abre o calendário mensal do Lume e mostra conversas recentes se já houver permissão. Botão direito oferece acesso ao histórico do Windows. |
| Projetar ou transmitir | Botão direito na seta |
| Mostrar ou restaurar área de trabalho | Traço na ponta direita ou botão direito na seta |
| Bandeja original, listas de atalhos e ícones específicos de apps | Central da seta → Bandeja do Windows. O Lume mostra a barra principal temporariamente e esconde sua dock. Para um acesso mais longo, clique com o botão direito na seta e escolha Manter a barra do Windows visível. |

Os atalhos visíveis se adaptam à largura e podem ser reduzidos no painel Dock. A carga só aparece em equipamento que informa bateria. Os indicadores usam APIs locais e não registram o nome da rede.

## Limites e validação

- O Lume não reproduz os ícones de bandeja de outros programas, suas listas de recentes, emblemas de contagem e progresso, os botões de compartilhar em reunião nem os controles específicos de tablet. O indicador de atenção depende do [aviso do Shell](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-registershellhookwindow). A associação de janelas por caminho tem limitações em apps empacotados, PWAs e atalhos com argumentos.
- A dock continua em um monitor escolhido. A ocultação alcança as barras das demais telas. Não há uma dock separada por monitor.
- Em máquina de teste com apps e dados fictícios, validar primeiro pedido de ocultação, interrupção por avisos, acesso à bandeja por 15 segundos, expiração, desativação e falha durante o acesso. Verificar retorno ao estado original com e sem ocultação automática, inclusive após reinício do Explorer.
- Conferir ícones, contraste, escalas, menus, digitação em dois idiomas, mudança de rede e bateria, miniaturas sem roubo de foco, volume, ocultação em tela cheia e retorno. Testar o fechamento com um documento fictício não salvo.
