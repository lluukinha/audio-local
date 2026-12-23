import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioExportService } from '../../core/services/audio-export.service';
import { AudioPlayerService } from '../../core/services/audio-player.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { AudioListPage } from './audio-list.page';

function buildItem(overrides: Partial<AudioItem> = {}): AudioItem {
  const id = overrides.id ?? 'item-1';
  return {
    id,
    name: 'Recado da vovó',
    originalFileName: 'recado.mp3',
    storedFileName: `${id}.mp3`,
    relativePath: `audio-library/files/${id}.mp3`,
    mimeType: 'audio/mpeg',
    extension: 'mp3',
    sizeBytes: 2048,
    durationMs: 65000,
    addedAt: '2026-07-18T12:00:00.000Z',
    source: 'file-picker',
    ...overrides,
  };
}

describe('AudioListPage', () => {
  let fixture: ComponentFixture<AudioListPage>;
  let itemsSignal: WritableSignal<AudioItem[]>;
  let playerStub: {
    playingKey: string | null;
    isPlaying: (key: string) => boolean;
    isActive: (key: string) => boolean;
    toggle: jasmine.Spy;
    stop: jasmine.Spy;
  };
  let shareStub: { share: jasmine.Spy };
  let exportStub: { saveCopy: jasmine.Spy };
  let deleteStub: { confirmAndDelete: jasmine.Spy };
  let router: Router;

  beforeEach(async () => {
    itemsSignal = signal<AudioItem[]>([]);
    playerStub = {
      playingKey: null,
      isPlaying(key: string) {
        return this.playingKey === key;
      },
      isActive(key: string) {
        return this.playingKey === key;
      },
      toggle: jasmine.createSpy('toggle').and.resolveTo(),
      stop: jasmine.createSpy('stop'),
    };
    shareStub = { share: jasmine.createSpy('share').and.resolveTo() };
    deleteStub = { confirmAndDelete: jasmine.createSpy('confirmAndDelete').and.resolveTo(true) };
    exportStub = { saveCopy: jasmine.createSpy('saveCopy').and.resolveTo('saved') };

    await TestBed.configureTestingModule({
      imports: [AudioListPage],
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        {
          provide: AudioRepositoryService,
          useValue: { items: itemsSignal, loadError: signal(false), init: () => Promise.resolve() },
        },
        { provide: AudioPlayerService, useValue: playerStub },
        { provide: AudioShareService, useValue: shareStub },
        { provide: AudioDeleteService, useValue: deleteStub },
        { provide: AudioExportService, useValue: exportStub },
        {
          provide: FeedbackService,
          useValue: {
            success: jasmine.createSpy('success').and.resolveTo(),
            error: jasmine.createSpy('error').and.resolveTo(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AudioListPage);
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);

    fixture.componentInstance.ionViewWillEnter();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('mostra o estado vazio quando não há registros', () => {
    const vazio = fixture.debugElement.query(By.css('[data-testid="estado-vazio"]'));
    expect(vazio).not.toBeNull();
    expect(vazio.nativeElement.textContent).toContain(MENSAGENS.nenhumAudioSalvo);
    expect(vazio.nativeElement.textContent).toContain(MENSAGENS.nenhumAudioSalvoDetalhe);
    expect(
      fixture.debugElement.query(By.css('[data-testid="botao-primeiro-audio"]')),
    ).not.toBeNull();
  });

  it('lista os áudios quando há registros', () => {
    itemsSignal.set([buildItem({ id: 'a', name: 'Primeiro' }), buildItem({ id: 'b', name: 'Segundo' })]);
    fixture.detectChanges();

    const cards = fixture.debugElement.queryAll(By.css('[data-testid="item-audio"]'));
    expect(cards.length).toBe(2);
    expect(cards[0].nativeElement.textContent).toContain('Primeiro');
    expect(cards[1].nativeElement.textContent).toContain('Segundo');
    expect(fixture.debugElement.query(By.css('[data-testid="estado-vazio"]'))).toBeNull();
  });

  it('alterna o rótulo entre Reproduzir e Pausar', () => {
    const item = buildItem({ id: 'a' });
    itemsSignal.set([item]);
    fixture.detectChanges();

    const botao = fixture.debugElement.query(By.css('[data-testid="botao-reproduzir"]'));
    expect(botao.nativeElement.textContent).toContain(MENSAGENS.reproduzir);

    playerStub.playingKey = 'a';
    fixture.detectChanges();
    expect(botao.nativeElement.textContent).toContain(MENSAGENS.pausar);
  });

  it('chama o player ao tocar em Reproduzir', () => {
    const item = buildItem({ id: 'a' });
    itemsSignal.set([item]);
    fixture.detectChanges();

    fixture.debugElement
      .query(By.css('[data-testid="botao-reproduzir"]'))
      .nativeElement.click();
    expect(playerStub.toggle).toHaveBeenCalledWith(
      jasmine.objectContaining({ key: 'a', directory: 'data' }),
    );
  });

  it('navega para os detalhes ao tocar no item', () => {
    itemsSignal.set([buildItem({ id: 'abc' })]);
    fixture.detectChanges();

    fixture.debugElement.query(By.css('[data-testid="item-audio"]')).nativeElement.click();
    expect(router.navigate).toHaveBeenCalledWith(['/audios', 'abc']);
  });

  it('os botões de ação não disparam a navegação para os detalhes', () => {
    itemsSignal.set([buildItem({ id: 'abc' })]);
    fixture.detectChanges();

    fixture.debugElement
      .query(By.css('[data-testid="botao-compartilhar"]'))
      .nativeElement.click();
    expect(shareStub.share).toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  for (const confirmado of [true, false]) {
    it(`exclui sem abrir os detalhes (confirmado: ${confirmado})`, async () => {
      deleteStub.confirmAndDelete.and.resolveTo(confirmado);
      const item = buildItem({ id: 'abc' });
      itemsSignal.set([item]);
      fixture.detectChanges();

      fixture.debugElement.query(By.css('[data-testid="botao-excluir"]')).nativeElement.click();
      await fixture.whenStable();

      expect(deleteStub.confirmAndDelete).toHaveBeenCalledOnceWith(item);
      expect(router.navigate).not.toHaveBeenCalled();
      expect(TestBed.inject(FeedbackService).success).toHaveBeenCalledTimes(confirmado ? 1 : 0);
    });
  }

  it('para a reprodução ao sair da tela', () => {
    fixture.componentInstance.ionViewWillLeave();
    expect(playerStub.stop).toHaveBeenCalled();
  });
});
