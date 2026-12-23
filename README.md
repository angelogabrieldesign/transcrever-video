# Transcrever Vídeo

Uma skill para o Claude Code que transforma um vídeo em texto e legenda **no seu computador**, sem enviar para nenhum serviço de transcrição.

Você dá um arquivo ou link e recebe:

- a fala escrita (`transcricao.txt`);
- a legenda com os tempos (`transcricao.srt`);
- o áudio separado;
- uma folha com os quadros do vídeo, para estudar o roteiro.

## Instalar

Cole no Claude Code:

```text
Instale a skill transcrever-video para mim, em todos os meus projetos. Fonte: https://github.com/angelogabrieldesign/transcrever-video. Copie para ~/.claude/skills/transcrever-video (no Windows, na pasta .claude\skills do meu usuário). Se não houver Git, baixe o .zip no GitHub. Se a pasta já existir, me pergunte antes. Não execute nada agora e termine dizendo como usar.
```

Depois, feche e abra o Claude Code e digite `/transcrever-video` com o caminho do vídeo.

Na primeira vez, ele ajuda a instalar o que falta: Node 18 ou mais novo, FFmpeg, whisper.cpp, yt-dlp (só para links) e um modelo de voz de 500 MB a 1,5 GB.

## Usar sem o Claude

```bash
node transcrever.js "meu video.mp4"
```

As opções estão no [SKILL.md](SKILL.md).

## Bom saber

- Use com vídeos seus, com autorização ou com licença que permita. Baixar de redes sociais pode ir contra as regras delas.
- A transcrição é local. Se você pedir uma análise ao Claude, o texto passa pela IA.
- A máquina erra alguns nomes e termos: confira antes de publicar.
- Testado no Mac. No Windows, ainda não.

## Licença

Uso e adaptação livres nos seus projetos. Não venda nem publique cópias: compartilhe este link. Veja [LICENSE](LICENSE).

---

Desenvolvido por [Ângelo Gabriel Designer](https://instagram.com/angelogabrieldesigner)
