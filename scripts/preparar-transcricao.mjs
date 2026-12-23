/**
 * Prepara os arquivos da transcrição no aparelho em `src/assets/transcricao/`
 * (fora do git, cerca de 95 MB): o modelo Whisper Base, baixado uma única vez, e
 * o runtime ONNX, copiado do node_modules. O app não usa a rede: tudo vai no pacote.
 *
 * Roda sozinho antes de `npm start` e `npm run build`. Arquivos já corretos são mantidos.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'src', 'assets', 'transcricao');

const MODELO = 'onnx-community/whisper-base';
const REVISAO = '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c';
/** Caminho no repositório do modelo → SHA-256 esperado. */
const ARQUIVOS_DO_MODELO = {
  'config.json': 'f4d0608f7d918166da7edb3e188de5ef1bfe70d9802e785d271fd88111e9cf4b',
  'generation_config.json': '61070cf8de25b1e9256e8e102ded49d8d24a8369ed36ef84fdf21549e68125a0',
  'preprocessor_config.json': 'a6a76d28c93edb273669eb9e0b0636a2bddbb1272c3261e47b7ca6dfdbac1b8d',
  'tokenizer.json': '27fc476bfe7f17299480be2273fc0608e4d5a99aba2ab5dec5374b4482d1a566',
  'tokenizer_config.json': '2e036e4dbacfdeb7242c7d4ec4149f4a16e86026048f94d1637e3a8ee9c6a573',
  'onnx/encoder_model_quantized.onnx':
    '5862993336bf33acd23736071aae2b32261d3b1b2f37780194460d4ef974dd46',
  'onnx/decoder_model_merged_quantized.onnx':
    'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b',
};
const ARQUIVOS_DO_RUNTIME = ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];

async function sha256(caminho) {
  const hash = createHash('sha256');
  for await (const parte of createReadStream(caminho)) {
    hash.update(parte);
  }
  return hash.digest('hex');
}

async function existe(caminho) {
  return stat(caminho).then(
    () => true,
    () => false,
  );
}

async function baixar(arquivo, esperado) {
  const destino = join(DESTINO, 'modelos', 'whisper-base', arquivo);
  if ((await existe(destino)) && (await sha256(destino)) === esperado) {
    return;
  }
  console.log(`Baixando ${arquivo}…`);
  const resposta = await fetch(`https://huggingface.co/${MODELO}/resolve/${REVISAO}/${arquivo}`);
  if (!resposta.ok) {
    throw new Error(`${arquivo}: o servidor respondeu ${resposta.status}`);
  }
  await mkdir(dirname(destino), { recursive: true });
  const parcial = `${destino}.parcial`;
  await writeFile(parcial, resposta.body);
  const obtido = await sha256(parcial);
  if (obtido !== esperado) {
    await rm(parcial, { force: true });
    throw new Error(`${arquivo}: conteúdo diferente do esperado (sha256 ${obtido})`);
  }
  await rename(parcial, destino);
}

async function copiarRuntime() {
  // O runtime precisa ser o da mesma versão usada pelo Transformers.js.
  const requireDoTransformers = createRequire(
    createRequire(import.meta.url).resolve('@huggingface/transformers'),
  );
  const origem = dirname(requireDoTransformers.resolve('onnxruntime-web'));
  const destino = join(DESTINO, 'ort');
  await mkdir(destino, { recursive: true });
  for (const arquivo of ARQUIVOS_DO_RUNTIME) {
    await copyFile(join(origem, arquivo), join(destino, arquivo));
  }
}

try {
  await copiarRuntime();
  for (const [arquivo, esperado] of Object.entries(ARQUIVOS_DO_MODELO)) {
    await baixar(arquivo, esperado);
  }
} catch (erro) {
  console.error(`\nNão foi possível preparar a transcrição: ${erro.message}`);
  console.error('Verifique a internet e rode "npm run transcricao:preparar" de novo.\n');
  process.exit(1);
}
