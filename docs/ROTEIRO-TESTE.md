# Roteiro de aceite (no Windows)

Faça primeiro **sem conectar o Juki**, com tarefas descartáveis.

1. Abra o app, escolha *À direita*: relógio e Hoje aparecem sobre o papel de parede.
2. Digite "Enviar orçamento" + Enter: aparece uma vez. Adicione mais quatro: 3 itens e "Ver mais 2".
3. Conclua uma e clique *Desfazer*: volta ao mesmo lugar. Adie outra (seta no item): sai de Hoje; confira em Tarefas → Próximas.
4. Editar posição: arraste o relógio, *Cancelar* (volta). Repita e *Concluir*. Feche o painel, saia pela bandeja, abra de novo.
5. Editor maximizado: digite sem interrupções. Win+D: widgets visíveis. Botão direito numa área vazia e seleção por arraste funcionam.
6. Bandeja → Mostrar ou ocultar → depois mostrar. Saia: nada invisível continua capturando cliques.

## Dock e faixa
7. Adicione 3 programas. Passe o mouse (ampliam e mostram nome), clique (abre), clique de novo (traz à frente), veja o ponto de aberto.
8. Toque uma música no Spotify ou navegador: a pílula mostra o nome; abra e teste anterior, pausa, próxima.
9. Faixa → Foco → 5. Suspenda o PC por 1 min e volte: o tempo continua certo.
10. Jogo ou vídeo em tela cheia: a faixa some e volta ao sair.

## Juki
11. Conecte. Confira que as tarefas de hoje do site aparecem (os exemplos fictícios do site são ignorados).
12. Crie "teste lume" no Lume e veja no celular; conclua no celular e espere até 1 min no Lume.
13. Desligue a internet, conclua uma tarefa, religue: deve sincronizar.

## Vidro e ilha — validação visual pendente em ambiente de teste

- Comparar vidro, transparência sem desfoque e modo sólido em fundos claros e escuros. Conferir cantos, recorte superior e contraste ao trocar de tema e com alto contraste.
- Interromper a expansão da ilha e a retração da dock, mover o ponteiro rapidamente e alternar telas com escalas diferentes. Conferir se o fundo acompanha o cartão sem retângulos residuais, captura de cliques ou entradas no Alt+Tab.
- Alternar música, foco e aviso fictício, com e sem movimento reduzido. Conferir a volta ao resumo anterior, a capa e os botões. Verificar a dock na área de trabalho, sobre janelas e em tela cheia. Conferir volume, relógio e acesso à bandeja.

## Arquivos com dois painéis — validação manual pendente

Em uma conta de teste com pastas fictícias, verificar a abertura de Downloads em lista e Imagens em grade, com uma das pastas indisponível e com ambas acessíveis. Conferir a troca de foco por clique e Shift+F6, a busca e a ordenação no painel ativo, a seleção depois de recolher e reabrir com F6 e a largura após trocar de aba. Conferir abas, arraste da janela, maximização, restauração, redimensionamento e legibilidade em escalas diferentes, modo sólido e alto contraste.

## Temas, animações e barra do Windows
- [ ] Trocar os sete looks em claro e escuro: texto legível em dock, faixa, widgets e painel.
- [ ] Dock: ícones crescem e assentam sem tremer; faixa abre a partir da pílula e volta.
- [ ] Desligar "leve rebote" e ligar "reduzir movimento".
- [ ] Ligar "Esconder a barra do Windows": some; desligar, sair do Lume e encerrar pelo Gerenciador: volta.

## Sincronização
- [ ] Concluir no site e ver no Lume; concluir no Lume e ver no site.
- [ ] Desligar a internet, mudar no Lume, religar: a mudança chega ao site.
- [ ] Editar o mesmo item nos dois enquanto offline: aviso de conflito, nada some.

## Medições a registrar
Versão do Windows, hardware, monitores e escala; tempo de abertura; CPU em repouso
(meta: < 1%); memória depois de 10 minutos. **Ainda pendentes.**

## Dock, janelas e notificações — validação pendente em ambiente de teste

- Com uma janela normal ou minimizada, clicar no ícone deve trazer a janela para a frente. Com várias, verificar miniaturas, títulos, paginação, seleção por teclado, Esc e fechamento ao perder o foco. Testar o menu “Mostrar todas as janelas” também com um único item.
- Com a ocultação ligada e as barras de ambas as telas inicialmente registradas, provocar avisos repetidos num aplicativo de teste sem trocar o foco. Verificar se a barra some novamente, sem abrir o Lume ou fechar a notificação. Repetir com a dock recolhida, em tela cheia e com escalas diferentes.
- Desmarcar a opção durante um aviso. Confirmar que eventos atrasados não ocultam a barra restaurada. Verificar a saída normal, a recuperação após falha e os dois estados iniciais de ocultação automática.
