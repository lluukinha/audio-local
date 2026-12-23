import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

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
        { provide: AudioShareService, useValue: { share: jasmine.createSpy('share') } },
        {
          provide: AudioDeleteService,
          useValue: { confirmAndDelete: jasmine.createSpy('confirmAndDelete').and.resolveTo(true) },
        },
        {
          provide: AudioRenameService,
          useValue: {
            promptAndRename: () => Promise.resolve({ ...ITEM, name: 'Nome novo' }),
          },
        },
        { provide: AudioExportService, useValue: { saveCopy: jasmine.createSpy('saveCopy') } },
        {
          provide: FeedbackService,
          useValue: {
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

  it('mostra o novo nome depois de renomear', async () => {
    const fixture = await setup('existe');
    fixture.debugElement.query(By.css('[data-testid="botao-renomear"]')).nativeElement.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const nome = fixture.debugElement.query(By.css('[data-testid="nome-audio"]'));
    expect(nome.nativeElement.textContent).toContain('Nome novo');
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
