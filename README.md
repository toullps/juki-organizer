# Lume Desktop

Área de trabalho personalizável para Windows 11, ligada ao Juki Organizer.
Nome provisório: está centralizado em `src/Lume.Core/Branding.cs`.

## Pré-requisitos
- Windows 11 (64 bits)
- SDK do .NET 10: `winget install Microsoft.DotNet.SDK.10`
- Internet na primeira compilação (baixa os componentes da Microsoft). O app não usa bibliotecas de terceiros.

## Gerar o executável
Dê dois cliques em `compilar.cmd`, ou na raiz do projeto:

```
dotnet run --project tests/Lume.Core.Tests
dotnet publish src/Lume.App -c Release -r win-x64 --self-contained true -o publish/Lume
```

O programa fica em `publish\Lume\Lume.exe`. Para instalar, copie a pasta `publish\Lume`
para um lugar fixo (ex.: `%LOCALAPPDATA%\Programs\Lume`) e abra o `Lume.exe`.
Ainda não há instalador e o executável **não é assinado**: o Windows pode avisar que o
editor é desconhecido.

## Vidro, dock e ilha

Em **Aparência**, desmarque **Painéis sólidos** para ver a transparência. **Desfocar o fundo dos widgets e do Arquivos quando disponível** permite usar o acrílico no Windows 11 compatível. Sem ele, o Lume usa o degradê do tema. A dock e a ilha vêm no tom escuro da paleta e podem acompanhar o modo claro.

Passe o ponteiro sobre a ilha para abrir música, Hoje, foco, atalhos e avisos. A lupa, o Iniciar, o alto-falante, as janelas e o relógio abrem painéis do Lume. A seta abre a central. [Teste os painéis com dados fictícios](Lume-Paineis-Previa.html). A [prévia local](Lume-Vidro-Previa.html) demonstra a interação com dados fictícios e efeitos do navegador, sem executar o aplicativo.

## Letras
Na aba Música da ilha, o botão **Letras** liga e desliga os versos sincronizados. Com ele ligado, o Lume envia o nome da faixa e do artista ao [LRCLIB](https://lrclib.net) (em vídeos curtos do navegador, o título e o canal). Nem toda música tem letra lá.

## Usar
- **Ícone da bandeja** (perto do relógio do Windows, talvez na setinha `^`): um círculo escuro com uma luz pêssego.
  Clique abre o painel; o botão direito mostra o menu.
- **Recuperar widgets:** bandeja → *Recuperar janelas*.
- **Mover widgets:** bandeja → *Editar posição*. Arraste, ou use as setas (Shift = 10). Alt solta o encaixe. Esc cancela.
- **Arquivos** abre Downloads em lista e Imagens em grade. Clique em um painel ou use Shift+F6 para escolher onde navegar e filtrar. Arraste a divisória para redimensionar. F6 recolhe e restaura a direita. Use “Abrir pasta selecionada ao lado” para trocar a pasta do outro painel. [Experimente com dados fictícios](Arquivos-Vidro-Previa.html).
- **Janelas:** clique direito no app → *Fechar janela* ou *Mostrar todas as janelas* → × na miniatura. O aplicativo pode pedir para salvar. Até três janelas minimizadas aparecem à direita, conforme o espaço disponível.
- **Dock:** painel → *Dock* → *Adicionar aplicativo*; ou arraste arquivos para o dock.
- **Faixa do topo:** encoste o mouse na pílula no alto da tela.
- **Juki:** painel → *Juki* → entre com o mesmo e-mail e senha do site.
- **Sair:** bandeja → *Sair*.

## Barra do Lume

Veja a [comparação com a barra do Windows](docs/BARRA.md) para encontrar os comandos, gestos e limitações da versão atual.

## Dados e backup
Tudo fica em `%LOCALAPPDATA%\LumeDesktop` (banco `lume.db`, `preferencias.json`, pasta `recuperacao`
com as 10 últimas versões do Juki antes de cada gravação). Para backup, saia do app e copie a pasta.

## Remover
1. No painel → Ajustes, desmarque *Iniciar com o Windows*.
2. Bandeja → *Sair*.
3. Apague a pasta do programa. Para apagar também os dados, apague `%LOCALAPPDATA%\LumeDesktop`.

A opção de esconder a barra vem desligada. Enquanto a dock estiver ativa, o Lume esconde as barras em todas as telas e mantém a preferência de ocultação automática do Windows. Se sobrar uma faixa de papel de parede, a opção adicional *Usar a tela até a borda inferior* ativa a ocultação automática temporariamente para liberar essa área. Desmarque se a barra piscar. Ao sair, o vigia tenta restaurar o estado anterior. Para usar a bandeja durante 15 segundos, clique na seta junto ao relógio e escolha “Bandeja do Windows”. Para desativar a ocultação, clique com o botão direito na seta e escolha “Manter a barra do Windows visível”. Também é possível desativar pelo menu da dock. O Lume tenta restaurar o estado anterior ao sair ou falhar. Se o Explorer estiver indisponível, a recuperação pode ficar pendente até a próxima abertura.

## Documentos
- `docs/PLANO.md` — inventário, ordem, critérios de teste e Discord
- `docs/PROGRESSO.md` — estado do projeto para continuar em outra sessão
- `docs/ROTEIRO-TESTE.md` — percurso de aceite no seu PC
- `docs/LIMITACOES.md` — o que não faz ou ainda não foi verificado

## Central, widgets e visuais

- **Central do Lume** (ícone da bandeja, ou ilha > Atalhos > Central): Início, Foco, Gatinho, Widgets e Visuais.
- **Widgets soltos** (começam desligados): relógio de pontos, hábitos, água, lua, contagem, fotos, nota e gatinho. Botão direito tira da tela ou entra no modo de mover. "Alinhar" organiza em colunas.
- **Visuais**: um clique troca papel de parede (desenhos do próprio Lume), cores e efeito (chuva, neve, vagalumes, estrelas). "Voltar ao meu papel de parede" desfaz. O efeito só anima com a área de trabalho em foco.
- **Ilha**: volume por programa, área de transferência (desligada até você ligar; fica só na memória), prateleira de arquivos e ações rápidas.

## Arquivos

Copiar, recortar, colar, arrastar, renomear, nova pasta, Lixeira, .zip, "Abrir com" e propriedades, com os atalhos do Explorador (Ctrl+C/X/V/A, F2, Del, Shift+Del, Ctrl+Shift+N, Alt+Enter) e o menu do botão direito. Em Ajustes dá para abrir pastas e Win+E no Arquivos do Lume (desligado por padrão).
