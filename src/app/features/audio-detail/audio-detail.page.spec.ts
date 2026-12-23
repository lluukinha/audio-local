import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { NavController, provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioExportService } from '../../core/services/audio-export.service';
import { AudioError } from '../../core/errors/audio-error';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRenameService } from '../../core/services/audio-rename.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { LayoutService } from '../../core/services/layout.service';
import {
  TranscricaoEmAndamento,
  TranscriptionService,
} from '../../core/services/transcription.service';
import { AudioCropService, OpcoesDeCorte } from '../../shared/audio-crop/audio-crop.service';
import { AudioDetailPage } from './audio-detail.page';

const ITEM: AudioItem = {
  id: 'existe',
  name: 'Recado da vovó',
  originalFileName: 'recado.mp3',
  storedFileName: 'existe.mp3',
  relativePath: 'audio-library/files/existe.mp3',
  mimeType: 'audio/mpeg',
  extension: 'mp3',
  sizeBytes: 2048,
  durationMs: 90000,
  addedAt: '2026-07-18T12:00:00.000Z',
  source: 'external-share',
};

describe('AudioDetailPage', () => {
  const itens = signal<AudioItem[]>([]);
  const andamento = signal<TranscricaoEmAndamento | null>(null);
  const transcrever = jasmine.createSpy('transcrever');
  const cancelar = jasmine.createSpy('cancelar');
  const choose = jasmine.createSpy('choose');
  const saveAudio = jasmine.createSpy('saveAudio');
  const replaceAudioFile = jasmine.createSpy('replaceAudioFile');
  const cortar = jasmine.createSpy('cortar');
  const dividido = signal(false);
  const selecionar = jasmine.createSpy('selecionar');
  let fechou: boolean;

  beforeEach(() => {
    dividido.set(false);
    selecionar.calls.reset();
    itens.set([ITEM]);
    andamento.set(null);
    transcrever.calls.reset();
    transcrever.and.resolveTo(null);
    [choose, saveAudio, replaceAudioFile, cortar].forEach((spy) => spy.calls.reset());
    saveAudio.and.resolveTo({ ...ITEM, id: 'copia' });
    replaceAudioFile.and.resolveTo(ITEM);
    cortar.and.resolveTo({
      relativePath: 'incoming/trecho.m4a',
      mimeType: 'audio/mp4',
      extension: 'm4a',
      sizeBytes: 40,
      durationMs: 3000,
    });
  });

  async function setup(routeId: string): Promise<ComponentFixture<AudioDetailPage>> {
    await TestBed.configureTestingModule({
      imports: [AudioDetailPage],
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: routeId }) } },
        },
        {
          provide: AudioRepositoryService,
          useValue: {
            items: itens,
            saveAudio,
            replaceAudioFile,
            deleteTempFile: () => Promise.resolve(),
            findById: (id: string) => Promise.resolve(id === ITEM.id ? ITEM : undefined),
          },
        },
        {
          provide: AudioPlayerService,
          useValue: {
            toggle: jasmine.createSpy('toggle').and.resolveTo(),
            stop: jasmine.createSpy('stop'),
            isPlaying: () => false,
            state: signal({ status: 'idle', key: null, positionMs: 0, durationMs: null }),
          },
        },
        { provide: LayoutService, useValue: { dividido, selecionar } },
        { provide: AudioShareService, useValue: { share: jasmine.createSpy('share') } },
        {
          provide: AudioDeleteService,
          useValue: { confirmAndDelete: jasmine.createSpy('confirmAndDelete').and.resolveTo(true) },
        },
        {
          provide: AudioRenameService,
          useValue: {
            promptAndRename: () => {
              const renomeado = { ...ITEM, name: 'Nome novo' };
              itens.set([renomeado]);
              return Promise.resolve(renomeado);
            },
          },
        },
        { provide: TranscriptionService, useValue: { andamento, transcrever, cancelar } },
        {
          provide: AudioCropService,
          useValue: {
            cortar,
            abrir: async (opcoes: OpcoesDeCorte) => {
              fechou = await opcoes.confirmar({ startMs: 1000, endMs: 4000 });
            },
          },
        },
        { provide: AudioExportService, useValue: { saveCopy: jasmine.createSpy('saveCopy') } },
        {
          provide: FeedbackService,
          useValue: {
            choose,
            success: jasmine.createSpy('success').and.resolveTo(),
            error: jasmine.createSpy('error').and.resolveTo(),
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AudioDetailPage);
    fixture.componentInstance.ionViewWillEnter();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  it('exibe os dados do áudio quando o ID existe', async () => {
    const fixture = await setup('existe');

    const nome = fixture.debugElement.query(By.css('[data-testid="nome-audio"]'));
    expect(nome.nativeElement.textContent).toContain('Recado da vovó');

    const conteudo = fixture.nativeElement.textContent as string;
    expect(conteudo).toContain('recado.mp3');
    expect(conteudo).toContain(MENSAGENS.origemCompartilhamento);
    expect(fixture.debugElement.query(By.css('[data-testid="nao-encontrado"]'))).toBeNull();
  });

  it('trata ID inexistente sem quebrar a aplicação', async () => {
    const fixture = await setup('nao-existe');

    const aviso = fixture.debugElement.query(By.css('[data-testid="nao-encontrado"]'));
    expect(aviso).not.toBeNull();
    expect(aviso.nativeElement.textContent).toContain(MENSAGENS.audioNaoEncontrado);

    const router = TestBed.inject(Router);
    const navSpy = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    fixture.debugElement.query(By.css('[data-testid="botao-voltar-lista"]')).nativeElement.click();
    expect(navSpy).toHaveBeenCalledWith('/audios');
  });

  it('ao abrir o aparelho, passa para a tela dividida sem parar a reprodução', async () => {
    const fixture = await setup('existe');
    const irPara = spyOn(TestBed.inject(NavController), 'navigateRoot').and.resolveTo(true);
    dividido.set(true);
    fixture.detectChanges();
    expect(selecionar).toHaveBeenCalledOnceWith('existe');
    expect(irPara).toHaveBeenCalledOnceWith('/audios', { animated: false });
    fixture.componentInstance.ionViewWillLeave();
    expect(TestBed.inject(AudioPlayerService).stop).not.toHaveBeenCalled();
  });

  it('para a reprodução ao sair em telas comuns', async () => {
    const fixture = await setup('existe');
    fixture.componentInstance.ionViewWillLeave();
    expect(TestBed.inject(AudioPlayerService).stop).toHaveBeenCalled();
  });

  it('mostra o novo nome depois de renomear', async () => {
    const fixture = await setup('existe');
    fixture.debugElement.query(By.css('[data-testid="botao-renomear"]')).nativeElement.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const nome = fixture.debugElement.query(By.css('[data-testid="nome-audio"]'));
    expect(nome.nativeElement.textContent).toContain('Nome novo');
  });

  function elemento(fixture: ComponentFixture<AudioDetailPage>, id: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${id}"]`);
  }

  it('transcreve, mostra o progresso com opção de cancelar e exibe o texto', async () => {
    const fixture = await setup('existe');
    elemento(fixture, 'botao-transcrever')?.click();
    expect(transcrever).toHaveBeenCalledOnceWith(ITEM);

    andamento.set({ id: ITEM.id, fracao: 0.42, texto: 'Oi' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('42%');
    expect(elemento(fixture, 'transcricao-parcial')?.textContent).toBe('Oi');
    expect(elemento(fixture, 'botao-transcrever')).toBeNull();
    elemento(fixture, 'botao-cancelar-transcricao')?.click();
    expect(cancelar).toHaveBeenCalled();

    andamento.set(null);
    itens.set([{ ...ITEM, transcription: 'Oi, vó.' }]);
    fixture.detectChanges();
    expect(elemento(fixture, 'transcricao')?.textContent).toBe('Oi, vó.');
  });

  it('não mostra o progresso da transcrição de outro áudio', async () => {
    const fixture = await setup('existe');
    andamento.set({ id: 'outro', fracao: 0.5, texto: 'Texto alheio' });
    fixture.detectChanges();
    expect(elemento(fixture, 'transcricao-parcial')).toBeNull();
  });

  it('avisa quando a transcrição falha', async () => {
    const fixture = await setup('existe');
    transcrever.and.rejectWith(new AudioError('TRANSCRIPTION_EMPTY'));
    await fixture.componentInstance.transcrever();
    expect(TestBed.inject(FeedbackService).error).toHaveBeenCalledWith(MENSAGENS.transcricaoVazia);
  });

  it('copia o texto transcrito e avisa se não conseguir', async () => {
    const fixture = await setup('existe');
    const feedback = TestBed.inject(FeedbackService);
    const copiar = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    await fixture.componentInstance.copiarTranscricao('Oi');
    expect(copiar).toHaveBeenCalledOnceWith('Oi');
    expect(feedback.success).toHaveBeenCalledWith(MENSAGENS.textoCopiado);

    copiar.and.rejectWith(new Error('negado'));
    await fixture.componentInstance.copiarTranscricao('Oi');
    expect(feedback.error).toHaveBeenCalledWith(MENSAGENS.copiarFalhou);
  });

  const TRECHO = {
    tempRelativePath: 'incoming/trecho.m4a',
    originalFileName: 'recado.m4a',
    mimeType: 'audio/mp4',
    extension: 'm4a',
    sizeBytes: 40,
    durationMs: 3000,
    source: ITEM.source,
  };

  it('salva o corte como novo áudio e abre os detalhes dele', async () => {
    const fixture = await setup('existe');
    const navSpy = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    choose.and.resolveTo('copia');
    await fixture.componentInstance.cortar();
    expect(saveAudio).toHaveBeenCalledOnceWith({
      name: `Recado da vovó ${MENSAGENS.sufixoDeCorte}`,
      attached: TRECHO,
    });
    expect(replaceAudioFile).not.toHaveBeenCalled();
    expect(navSpy).toHaveBeenCalledWith(['/audios', 'copia']);
  });

  it('respeita o limite do nome ao salvar o corte de um áudio com nome longo', async () => {
    itens.set([{ ...ITEM, name: 'x'.repeat(100) }]);
    const fixture = await setup('existe');
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    choose.and.resolveTo('copia');
    await fixture.componentInstance.cortar();
    const { name } = saveAudio.calls.mostRecent().args[0];
    expect(name.length).toBe(100);
    expect(name).toMatch(/^x+ \(/);
  });

  it('substitui o original e avisa que a transcrição será removida', async () => {
    itens.set([{ ...ITEM, transcription: 'Oi' }]);
    const fixture = await setup('existe');
    choose.and.resolveTo('substituir');
    await fixture.componentInstance.cortar();
    expect(choose.calls.mostRecent().args[0].message).toContain(MENSAGENS.salvarCorteTranscricao);
    expect(replaceAudioFile).toHaveBeenCalledOnceWith(ITEM.id, TRECHO);
    expect(saveAudio).not.toHaveBeenCalled();
    expect(fechou).toBeTrue();
  });

  it('não corta nada e mantém o painel aberto se o usuário cancelar a escolha', async () => {
    const fixture = await setup('existe');
    choose.and.resolveTo(null);
    await fixture.componentInstance.cortar();
    expect(cortar).not.toHaveBeenCalled();
    expect(fechou).toBeFalse();
  });

  it('volta para a lista depois de excluir', async () => {
    const fixture = await setup('existe');
    const navSpy = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    fixture.debugElement.query(By.css('[data-testid="botao-excluir"]')).nativeElement.click();
    await fixture.whenStable();
    expect(navSpy).toHaveBeenCalledWith('/audios', { replaceUrl: true });
  });

  it('permanece na tela e avisa quando a exclusão falha', async () => {
    const fixture = await setup('existe');
    const navSpy = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    (TestBed.inject(AudioDeleteService).confirmAndDelete as jasmine.Spy).and.rejectWith(
      new AudioError('DELETE_FAILED'),
    );
    await fixture.componentInstance.excluir();
    expect(navSpy).not.toHaveBeenCalled();
    expect(TestBed.inject(FeedbackService).error).toHaveBeenCalledWith(MENSAGENS.excluirFalhou);
  });

  it('para a reprodução ao sair da tela', async () => {
    const fixture = await setup('existe');
    fixture.componentInstance.ionViewWillLeave();
    expect(TestBed.inject(AudioPlayerService).stop).toHaveBeenCalled();
  });
});
