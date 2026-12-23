/// <reference lib="webworker" />
import {
  AutoProcessor,
  AutoTokenizer,
  env,
  LogitsProcessor,
  LogitsProcessorList,
  PreTrainedTokenizer,
  Processor,
  Tensor,
  WhisperForConditionalGeneration,
} from '@huggingface/transformers';

import { dividirEmTrechos, TAXA_AMOSTRAGEM } from './audio-segments';
import { PedidoDeTranscricao, RespostaDaTranscricao } from './transcription-messages';

/**
 * Transcreve com o Whisper Base fora da thread da interface. O modelo e o
 * runtime vêm dos arquivos do próprio app; nada é buscado na rede.
 */
addEventListener('message', async ({ data }: MessageEvent<PedidoDeTranscricao>) => {
  try {
    responder({ tipo: 'concluida', texto: await transcrever(data) });
  } catch (error) {
    responder({ tipo: 'erro', detalhe: error instanceof Error ? error.message : String(error) });
  }
});

function responder(resposta: RespostaDaTranscricao): void {
  postMessage(resposta);
}

/** Token `<|nospeech|>` dos modelos Whisper multilíngues. */
const TOKEN_SEM_FALA = 50362;
/** Nos testes, falas ficaram abaixo de 0,03 e música ou ruído acima de 0,86. */
const LIMITE_SEM_FALA = 0.7;

interface Transcritor {
  modelo: WhisperForConditionalGeneration;
  processador: Processor;
  tokenizador: PreTrainedTokenizer;
}

/** Parte do generation_config.json do Whisper usada aqui. */
interface ConfigDoWhisper {
  decoder_start_token_id: number;
  no_timestamps_token_id: number;
  suppress_tokens: number[];
  begin_suppress_tokens: number[];
  lang_to_id: Record<string, number>;
  task_to_id: { transcribe: number };
}

async function transcrever({ amostras, arquivos }: PedidoDeTranscricao): Promise<string> {
  const trechos = dividirEmTrechos(amostras);
  if (trechos.every((trecho) => trecho.silencioso)) {
    return '';
  }
  const transcritor = await carregar(arquivos);

  let idioma: number | null = null;
  let texto = '';
  for (const trecho of trechos) {
    if (!trecho.silencioso) {
      const audio = amostras.subarray(trecho.inicio, trecho.fim);
      const resultado = await transcreverTrecho(transcritor, audio, idioma);
      idioma ??= resultado.idioma;
      texto = `${texto} ${resultado.texto}`.trim();
    }
    responder({ tipo: 'progresso', fracao: trecho.fim / amostras.length, texto });
  }
  return texto;
}

async function carregar(arquivos: string): Promise<Transcritor> {
  env.allowRemoteModels = false;
  env.allowLocalModels = true;
  // Só o caminho: com a URL completa a biblioteca não procura todos os arquivos locais.
  env.localModelPath = new URL('modelos/', arquivos).pathname;
  // Os arquivos já estão no aparelho: guardá-los em cache só duplicaria o espaço.
  env.useBrowserCache = false;
  env.useWasmCache = false;
  const wasm = env.backends.onnx.wasm;
  if (wasm) {
    wasm.wasmPaths = {
      mjs: `${arquivos}ort/ort-wasm-simd-threaded.mjs`,
      wasm: `${arquivos}ort/ort-wasm-simd-threaded.wasm`,
    };
    // Várias threads exigem isolamento de origem, que o WebView não oferece.
    wasm.numThreads = 1;
  }
  const [modelo, processador, tokenizador] = await Promise.all([
    WhisperForConditionalGeneration.from_pretrained('whisper-base', { device: 'wasm', dtype: 'q8' }),
    AutoProcessor.from_pretrained('whisper-base'),
    AutoTokenizer.from_pretrained('whisper-base'),
  ]);
  return { modelo: modelo as WhisperForConditionalGeneration, processador, tokenizador };
}

async function transcreverTrecho(
  { modelo, processador, tokenizador }: Transcritor,
  audio: Float32Array,
  idioma: number | null,
): Promise<{ idioma: number | null; texto: string }> {
  const config = modelo.generation_config as unknown as ConfigDoWhisper;
  const { input_features } = await processador(audio);
  const inicio = new InicioDoWhisper(config, idioma);
  const processadores = new LogitsProcessorList();
  processadores.push(inicio);
  const saida = (await modelo.generate({
    inputs: input_features,
    decoder_input_ids: [config.decoder_start_token_id],
    logits_processor: processadores,
    // Bloqueados pelo InicioDoWhisper; por padrão impediriam os tokens iniciais.
    suppress_tokens: null,
    begin_suppress_tokens: null,
    // Fala rápida usa uns 6 tokens por segundo: o limite contém repetições sem fim.
    max_new_tokens: Math.min(440, 20 + Math.ceil((audio.length / TAXA_AMOSTRAGEM) * 12)),
  } as unknown as Parameters<typeof modelo.generate>[0])) as Tensor;
  if (inicio.chanceDeNaoSerFala > LIMITE_SEM_FALA) {
    // Em música ou ruído o Whisper inventa frases; melhor não mostrar nada.
    return { idioma: null, texto: '' };
  }
  const tokens = (saida.tolist() as bigint[][])[0];
  return {
    idioma: Number(tokens[1]),
    texto: tokenizador.decode(tokens, { skip_special_tokens: true }).trim(),
  };
}

/**
 * Conduz os primeiros tokens do Whisper: idioma, tarefa e "sem marcação de tempo".
 * O Transformers.js não detecta o idioma e assumiria inglês; aqui o próprio modelo
 * escolhe, limitado aos tokens de idioma, sem precisar processar o áudio duas vezes.
 */
class InicioDoWhisper extends LogitsProcessor {
  /** De 0 a 1, calculada no primeiro passo. */
  chanceDeNaoSerFala = 0;

  constructor(
    private readonly config: ConfigDoWhisper,
    private readonly idioma: number | null,
  ) {
    super();
  }

  override _call(tokens: bigint[][], notas: Tensor): Tensor {
    const valores = notas.data as Float32Array;
    switch (tokens[0].length) {
      case 1:
        this.chanceDeNaoSerFala = probabilidade(valores, TOKEN_SEM_FALA);
        this.permitirSomente(
          valores,
          this.idioma === null ? Object.values(this.config.lang_to_id) : [this.idioma],
        );
        break;
      case 2:
        this.permitirSomente(valores, [this.config.task_to_id.transcribe]);
        break;
      case 3:
        this.permitirSomente(valores, [this.config.no_timestamps_token_id]);
        break;
      case 4:
        this.bloquear(valores, this.config.begin_suppress_tokens);
        this.bloquear(valores, this.config.suppress_tokens);
        break;
      default:
        this.bloquear(valores, this.config.suppress_tokens);
        break;
    }
    return notas;
  }

  private bloquear(valores: Float32Array, tokens: number[]): void {
    for (const token of tokens) {
      valores[token] = -Infinity;
    }
  }

  private permitirSomente(valores: Float32Array, permitidos: number[]): void {
    const originais = permitidos.map((token) => valores[token]);
    valores.fill(-Infinity);
    permitidos.forEach((token, i) => (valores[token] = originais[i]));
  }
}

function probabilidade(notas: Float32Array, token: number): number {
  let maior = -Infinity;
  for (const nota of notas) {
    maior = Math.max(maior, nota);
  }
  let soma = 0;
  for (const nota of notas) {
    soma += Math.exp(nota - maior);
  }
  return Math.exp(notas[token] - maior) / soma;
}
