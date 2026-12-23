#!/usr/bin/env node
// transcrever-video: baixa um vídeo (Instagram, YouTube, TikTok… ou arquivo local),
// extrai o áudio, transcreve com o whisper (local, grátis) e gera uma folha de quadros.
// Uso: node transcrever.js <url-ou-arquivo> [--saida <pasta>] [--modelo <ggml-*.bin>] [--idioma pt] [--quadros 24]
// Saída: <pasta>/<id>/ com video.*, audio.wav, transcricao.txt/.srt/.json, quadros.jpg e info.json
// Roda no Mac e no Windows (precisa de ffmpeg e whisper-cli; yt-dlp só para link, no PATH).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const args = process.argv.slice(2);
if (!args.length || args.includes('-h') || args.includes('--help')) {
  console.log('Uso: node transcrever.js <url-ou-arquivo> [--saida pasta] [--modelo ggml.bin] [--idioma pt] [--quadros 24]');
  process.exit(args.length ? 0 : 1);
}
const opt = (nome, padrao) => { const i = args.indexOf('--' + nome); return i >= 0 ? args[i + 1] : padrao; };
const alvo = args[0];
const HOME = os.homedir();
const saidaBase = opt('saida', path.join(HOME, 'Downloads', 'transcricoes'));
const idioma = opt('idioma', 'pt');
const nQuadros = Number(opt('quadros', '24'));

function tem(cmd) {
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], { encoding: 'utf8' });
  return r.status === 0;
}
for (const c of ['ffmpeg', 'whisper-cli']) {
  if (!tem(c)) {
    console.error(`Falta "${c}". Mac: brew install ${c === 'whisper-cli' ? 'whisper-cpp' : c} · Windows: winget/scoop (ver SKILL.md).`);
    process.exit(1);
  }
}
function acharModelo() {
  const pedido = opt('modelo', process.env.WHISPER_MODEL);
  const candidatos = [
    pedido,
    path.join(__dirname, 'modelos', 'ggml-medium.bin'),
    path.join(__dirname, 'modelos', 'ggml-small.bin'),
  ].filter(Boolean);
  const achado = candidatos.find((c) => fs.existsSync(c) && fs.statSync(c).size > 10e6);
  if (!achado) {
    console.error('Modelo do whisper não encontrado. Baixe o ggml-medium.bin (huggingface.co/ggerganov/whisper.cpp) para ' + path.join(__dirname, 'modelos'));
    process.exit(1);
  }
  return achado;
}
const modelo = acharModelo();

// 1) id e pasta própria (download é dado não confiável: pasta nova, só dele)
const local = fs.existsSync(alvo);
if (!local && !tem('yt-dlp')) {
  console.error('Falta "yt-dlp", necessário para baixar um link. Instale-o ou use um arquivo de vídeo já baixado.');
  process.exit(1);
}
let id;
if (local) id = path.basename(alvo, path.extname(alvo));
else {
  const m = alvo.match(/(?:reel|p|shorts|video)\/([A-Za-z0-9_-]+)/) || alvo.match(/[?&]v=([A-Za-z0-9_-]+)/);
  id = m ? m[1] : 'video-' + Date.now();
}
let pasta = path.join(saidaBase, id);
let copia = 2;
while (fs.existsSync(pasta) && fs.readdirSync(pasta).length > 0) {
  pasta = path.join(saidaBase, `${id}-${copia}`);
  copia += 1;
}
fs.mkdirSync(pasta, { recursive: true });
console.log('pasta:', pasta);

// 2) baixar
let video;
if (local) {
  video = path.join(pasta, 'video' + path.extname(alvo));
  fs.copyFileSync(alvo, video);
} else {
  const ytArgs = ['--no-playlist', '-f', 'bv*+ba/b', '--merge-output-format', 'mp4', '-o', path.join(pasta, 'video.%(ext)s'),
    '--write-info-json', '--no-write-comments', '--', alvo];
  const r = spawnSync('yt-dlp', ytArgs, { stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('Falha ao baixar. O vídeo pode ser privado ou exigir login. Baixe o arquivo pelo próprio site e rode de novo com o caminho dele.');
    process.exit(1);
  }
  video = fs.readdirSync(pasta).map((f) => path.join(pasta, f)).find((f) => /^video\.(mp4|mkv|webm|mov)$/.test(path.basename(f)));
  const infoJson = fs.readdirSync(pasta).find((f) => f.endsWith('.info.json'));
  if (infoJson) {
    const info = JSON.parse(fs.readFileSync(path.join(pasta, infoJson), 'utf8'));
    const resumo = { url: alvo, titulo: info.title, autor: info.uploader || info.channel, perfil: info.uploader_id || info.channel_id,
      data: info.upload_date, duracao_s: info.duration, largura: info.width, altura: info.height,
      curtidas: info.like_count, comentarios: info.comment_count, visualizacoes: info.view_count, legenda: info.description };
    fs.writeFileSync(path.join(pasta, 'info.json'), JSON.stringify(resumo, null, 2));
    fs.unlinkSync(path.join(pasta, infoJson));
  }
}
if (!video) { console.error('Vídeo não encontrado depois do download.'); process.exit(1); }

// 3) áudio 16 kHz mono (o que o whisper pede)
const wav = path.join(pasta, 'audio.wav');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vn', '-ac', '1', '-ar', '16000', wav]);
// e uma cópia leve para ouvir
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vn', '-c:a', 'libmp3lame', '-q:a', '4', path.join(pasta, 'audio.mp3')]);

// 4) transcrever (txt + srt + json com tempos)
const base = path.join(pasta, 'transcricao');
const w = spawnSync('whisper-cli', ['-m', modelo, '-l', idioma, '-f', wav, '-otxt', '-osrt', '-oj', '-of', base], { encoding: 'utf8' });
if (w.status !== 0) { console.error(w.stderr); process.exit(1); }

// 5) folha de quadros (para ler cenas, texto na tela e ritmo)
let dur = 0;
try {
  dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', video], { encoding: 'utf8' }).trim());
} catch (e) { /* sem ffprobe: pula a folha */ }
if (dur > 0) {
  const fps = (nQuadros / dur).toFixed(4);
  const cols = 6;
  const rows = Math.ceil(nQuadros / cols);
  const saidaQ = path.join(pasta, 'quadros.jpg');
  const comTempo = `fps=${fps},scale=320:-1,drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=${cols}x${rows}`;
  const semTempo = `fps=${fps},scale=320:-1,tile=${cols}x${rows}`;
  try {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vf', comTempo, '-frames:v', '1', saidaQ], { stdio: 'pipe' });
  } catch (e) {
    // ffmpeg sem o filtro drawtext (sem freetype): folha sem o tempo escrito; os tempos vão para quadros.txt
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-vf', semTempo, '-frames:v', '1', saidaQ]);
  }
  const tempos = Array.from({ length: nQuadros }, (_, i) => `quadro ${i + 1} (linha ${Math.floor(i / cols) + 1}, coluna ${(i % cols) + 1}): ${((i + 0.5) * dur / nQuadros).toFixed(1)} s`);
  fs.writeFileSync(path.join(pasta, 'quadros.txt'), `duração ${dur.toFixed(1)} s · ${cols} colunas\n` + tempos.join('\n') + '\n');
}

console.log('\nPronto:');
for (const f of fs.readdirSync(pasta)) console.log(' -', path.join(pasta, f));
const txt = base + '.txt';
if (fs.existsSync(txt)) console.log('\n--- transcrição ---\n' + fs.readFileSync(txt, 'utf8'));
