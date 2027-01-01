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

## Usar
- **Ícone da bandeja** (perto do relógio do Windows, talvez na setinha `^`): um círculo escuro com uma luz pêssego.
  Clique abre o painel; o botão direito mostra o menu.
- **Recuperar widgets:** bandeja → *Recuperar janelas*.
- **Mover widgets:** bandeja → *Editar posição*. Arraste, ou use as setas (Shift = 10). Alt solta o encaixe. Esc cancela.
- **Dock:** painel → *Dock* → *Adicionar aplicativo*; ou arraste arquivos para o dock.
- **Faixa do topo:** encoste o mouse na pílula no alto da tela.
- **Juki:** painel → *Juki* → entre com o mesmo e-mail e senha do site.
- **Sair:** bandeja → *Sair*.

## Dados e backup
Tudo fica em `%LOCALAPPDATA%\LumeDesktop` (banco `lume.db`, `preferencias.json`, pasta `recuperacao`
com as 10 últimas versões do Juki antes de cada gravação). Para backup, saia do app e copie a pasta.

## Remover
1. No painel → Ajustes, desmarque *Iniciar com o Windows*.
2. Bandeja → *Sair*.
3. Apague a pasta do programa. Para apagar também os dados, apague `%LOCALAPPDATA%\LumeDesktop`.

O Lume não altera papel de parede, plano de energia nem arquivos do sistema. A barra de tarefas só é
escondida se você ligar a opção na seção Dock; ela volta ao desligar, ocultar a dock ou sair do Lume.

## Documentos
- `docs/PLANO.md` — inventário, ordem, critérios de teste e Discord
- `docs/PROGRESSO.md` — estado do projeto para continuar em outra sessão
- `docs/ROTEIRO-TESTE.md` — percurso de aceite no seu PC
- `docs/LIMITACOES.md` — o que não faz ou ainda não foi verificado
