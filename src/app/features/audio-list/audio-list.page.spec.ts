import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';

import { MENSAGENS } from '../../core/i18n/mensagens';
import { AudioItem } from '../../core/models/audio-item.model';
import { AudioDeleteService } from '../../core/services/audio-delete.service';
import { AudioPlayerService, PlayerState } from '../../core/services/audio-player.service';
import { AudioRenameService } from '../../core/services/audio-rename.service';
import { AudioRepositoryService } from '../../core/services/audio-repository.service';
import { AudioShareService } from '../../core/services/audio-share.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { LayoutService } from '../../core/services/layout.service';
import { Lado, PreferencesService } from '../../core/services/preferences.service';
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
    state: WritableSignal<PlayerState>;
    playingKey: string | null;
    isPlaying: (key: string) => boolean;
    isActive: (key: string) => boolean;
    toggle: jasmine.Spy;
    stop: jasmine.Spy;
  };
  let shareStub: { share: jasmine.Spy };
  let renameStub: { promptAndRename: jasmine.Spy };
  let deleteStub: { confirmAndDelete: jasmine.Spy };
  let router: Router;
  const dividido = signal(false);
  const selecionadoId = signal<string | null>(null);
  const reproduzirAoTocar = signal(true);
  const ladoDaLista = signal<Lado>('esquerda');

  beforeEach(async () => {
    itemsSignal = signal<AudioItem[]>([]);
    dividido.set(false);
    selecionadoId.set(null);
    reproduzirAoTocar.set(true);
    ladoDaLista.set('esquerda');
    playerStub = {
      state: signal<PlayerState>({ status: 'idle', key: null, positionMs: 0, durationMs: null }),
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
    renameStub = { promptAndRename: jasmine.createSpy('promptAndRename').and.resolveTo(null) };
    deleteStub = { confirmAndDelete: jasmine.createSpy('confirmAndDelete').and.resolveTo(true) };

    await TestBed.configureTestingModule({
      imports: [AudioListPage],
      providers: [
        provideIonicAngular(),
        provideRouter([]),
        {
          provide: AudioRepositoryService,
          useValue: {
            items: itemsSignal,
            loadError: signal(false),
            init: () => Promise.resolve(),
            findById: (id: string) => Promise.resolve(itemsSignal().find((item) => item.id === id)),
          },
        },
        {
          provide: LayoutService,
          useValue: { dividido, selecionadoId, selecionar: (id: string) => selecionadoId.set(id) },
        },
        { provide: PreferencesService, useValue: { reproduzirAoTocar, ladoDaLista } },
        { provide: AudioPlayerService, useValue: playerStub },
        { provide: AudioShareService, useValue: shareStub },
        { provide: AudioRenameService, useValue: renameStub },
        { provide: AudioDeleteService, useValue: deleteStub },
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

  it('filtra pelo nome e limpa a busca', () => {
    itemsSignal.set([
      buildItem({ id: 'a', name: 'Vovó' }),
      buildItem({ id: 'b', name: 'Reunião' }),
    ]);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const linhas = () =>
      Array.from(raiz.querySelectorAll('[data-testid="item-audio"] .nome'), (e) => e.textContent);
    const buscar = (texto: string) => {
      const campo = raiz.querySelector<HTMLInputElement>('[data-testid="campo-busca"]')!;
      campo.value = texto;
      campo.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    buscar('vovo');
    expect(linhas()).toEqual(['Vovó']);

    buscar('xyz');
    expect(raiz.querySelector('[data-testid="sem-resultados"]')).not.toBeNull();

    raiz.querySelector<HTMLElement>('[data-testid="botao-limpar-busca"]')!.click();
    fixture.detectChanges();
    expect(linhas()).toEqual(['Vovó', 'Reunião']);
  });

  it('alterna o rótulo entre Reproduzir e Pausar', () => {
    const item = buildItem({ id: 'a' });
    itemsSignal.set([item]);
    fixture.detectChanges();

    const botao = fixture.debugElement.query(By.css('[data-testid="linha-audio"]'));
    expect(botao.nativeElement.getAttribute('aria-label')).toBe(`${MENSAGENS.reproduzir} ${item.name}`);

    playerStub.playingKey = 'a';
    fixture.detectChanges();
    expect(botao.nativeElement.getAttribute('aria-label')).toBe(`${MENSAGENS.pausar} ${item.name}`);
  });

  it('mostra a duração e, durante a reprodução, também a posição', () => {
    itemsSignal.set([buildItem({ id: 'a', durationMs: 65000 })]);
    fixture.detectChanges();
    const tempo = fixture.debugElement.query(By.css('[data-testid="tempo"]')).nativeElement;
    expect(tempo.textContent.trim()).toBe('1:05');

    playerStub.playingKey = 'a';
    playerStub.state.set({ status: 'playing', key: 'a', positionMs: 12000, durationMs: 65000 });
    fixture.detectChanges();
    expect(tempo.textContent.replace(/\s+/g, ' ').trim()).toBe('0:12 / 1:05');
  });

  it('tocar na linha reproduz, sem um botão separado', () => {
    const item = buildItem({ id: 'a' });
    itemsSignal.set([item]);
    fixture.detectChanges();

    fixture.debugElement
      .query(By.css('[data-testid="linha-audio"]'))
      .nativeElement.click();
    expect(playerStub.toggle).toHaveBeenCalledWith(
      jasmine.objectContaining({ key: 'a', directory: 'data' }),
    );
    expect(fixture.debugElement.query(By.css('[data-testid="botao-reproduzir"]'))).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  describe('sem reproduzir ao tocar', () => {
    const elemento = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`)!;

    beforeEach(() => {
      reproduzirAoTocar.set(false);
      itemsSignal.set([buildItem({ id: 'a', name: 'Recado' })]);
      fixture.detectChanges();
    });

    it('tocar na linha abre os detalhes sem reproduzir', () => {
      const linha = elemento('linha-audio');
      expect(linha.getAttribute('aria-label')).toContain(MENSAGENS.verDetalhes);
      linha.click();
      expect(router.navigate).toHaveBeenCalledOnceWith(['/audios', 'a']);
      expect(playerStub.toggle).not.toHaveBeenCalled();
    });

    it('com a tela dividida, tocar na linha mostra os detalhes ao lado sem reproduzir', () => {
      dividido.set(true);
      fixture.detectChanges();
      elemento('linha-audio').click();
      expect(selecionadoId()).toBe('a');
      expect(router.navigate).not.toHaveBeenCalled();
      expect(playerStub.toggle).not.toHaveBeenCalled();
    });

    it('o botão antes do menu reproduz e pausa sem sair da lista', () => {
      const botao = elemento('botao-reproduzir');
      expect(botao.nextElementSibling).toBe(elemento('botao-opcoes'));
      expect(botao.getAttribute('aria-label')).toBe(`${MENSAGENS.reproduzir} Recado`);
      botao.click();
      expect(playerStub.toggle).toHaveBeenCalledOnceWith(jasmine.objectContaining({ key: 'a' }));
      expect(router.navigate).not.toHaveBeenCalled();

      playerStub.playingKey = 'a';
      fixture.detectChanges();
      expect(botao.getAttribute('aria-label')).toBe(`${MENSAGENS.pausar} Recado`);
    });
  });

  function escolherNoMenu(opcao: Parameters<AudioListPage['escolher']>[0], item: AudioItem): void {
    const page = fixture.componentInstance;
    page.abrirMenu(item, new MouseEvent('click'));
    page.escolher(opcao);
    page.menuFechado();
  }

  it('o botão de opções abre o menu sem iniciar a reprodução', () => {
    const item = buildItem();
    itemsSignal.set([item]);
    fixture.detectChanges();
    fixture.debugElement.query(By.css('[data-testid="botao-opcoes"]')).nativeElement.click();
    expect(fixture.componentInstance.menuItem()).toEqual(item);
    expect(playerStub.toggle).not.toHaveBeenCalled();
  });

  it('cada opção do menu aciona a ação correspondente', () => {
    const item = buildItem({ id: 'abc' });
    escolherNoMenu('detalhes', item);
    expect(router.navigate).toHaveBeenCalledOnceWith(['/audios', 'abc']);
    escolherNoMenu('renomear', item);
    expect(renameStub.promptAndRename).toHaveBeenCalledOnceWith(item);
    escolherNoMenu('compartilhar', item);
    expect(shareStub.share).toHaveBeenCalledOnceWith(item);
    escolherNoMenu('excluir', item);
    expect(deleteStub.confirmAndDelete).toHaveBeenCalledOnceWith(item);
  });

  it('fechar o menu sem escolher não faz nada', () => {
    fixture.componentInstance.abrirMenu(buildItem(), new MouseEvent('click'));
    fixture.componentInstance.menuFechado();
    expect(fixture.componentInstance.menuItem()).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(deleteStub.confirmAndDelete).not.toHaveBeenCalled();
  });

  for (const confirmado of [true, false]) {
    it(`só avisa que excluiu após a confirmação (confirmado: ${confirmado})`, async () => {
      deleteStub.confirmAndDelete.and.resolveTo(confirmado);
      await fixture.componentInstance.excluir(buildItem());
      expect(TestBed.inject(FeedbackService).success).toHaveBeenCalledTimes(confirmado ? 1 : 0);
    });
  }

  it('mostra o áudio ativo na barra inferior e mantém a reprodução ao abrir seus detalhes', () => {
    itemsSignal.set([buildItem({ id: 'a', name: 'Tocando' })]);
    playerStub.playingKey = 'a';
    playerStub.state.set({ status: 'playing', key: 'a', positionMs: 0, durationMs: null });
    fixture.detectChanges();

    const barra = fixture.debugElement.query(By.css('[data-testid="tocador-detalhes"]'));
    expect(barra.nativeElement.textContent).toContain('Tocando');
    barra.nativeElement.click();
    expect(router.navigate).toHaveBeenCalledOnceWith(['/audios', 'a']);
    fixture.componentInstance.ionViewWillLeave();
    expect(playerStub.stop).not.toHaveBeenCalled();
  });

  describe('com a tela dividida', () => {
    const painel = () =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="painel-detalhes"]');
    const atualizar = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    beforeEach(async () => {
      dividido.set(true);
      itemsSignal.set([buildItem({ id: 'a', name: 'Primeiro' }), buildItem({ id: 'b', name: 'Segundo' })]);
      await atualizar();
    });

    it('pede para escolher um áudio enquanto nenhum foi tocado', () => {
      expect(painel()?.textContent).toContain(MENSAGENS.escolhaUmAudio);
    });

    it('tocar na linha reproduz e mostra os detalhes ao lado, sem trocar de tela', async () => {
      fixture.nativeElement.querySelectorAll('[data-testid="linha-audio"]')[1].click();
      await atualizar();
      expect(playerStub.toggle).toHaveBeenCalledOnceWith(jasmine.objectContaining({ key: 'b' }));
      expect(painel()?.querySelector('[data-testid="nome-audio"]')?.textContent).toBe('Segundo');
      expect(painel()?.querySelector('[data-testid="botao-voltar"]')).toBeNull();
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('"Ver detalhes" troca o painel sem reproduzir', async () => {
      escolherNoMenu('detalhes', itemsSignal()[0]);
      await atualizar();
      expect(painel()?.querySelector('[data-testid="nome-audio"]')?.textContent).toBe('Primeiro');
      expect(playerStub.toggle).not.toHaveBeenCalled();
      expect(router.navigate).not.toHaveBeenCalled();
    });

    it('a barra inferior só aparece para um áudio que não está no painel', async () => {
      const barra = () => fixture.nativeElement.querySelector('[data-testid="tocador"]');
      playerStub.state.set({ status: 'playing', key: 'a', positionMs: 0, durationMs: null });
      selecionadoId.set('a');
      await atualizar();
      expect(barra()).toBeNull();
      selecionadoId.set('b');
      await atualizar();
      expect(barra()).not.toBeNull();
    });

    it('a lista fica do lado escolhido nas configurações', () => {
      const lista = fixture.nativeElement.querySelector('.painel') as HTMLElement;
      const esquerda = (el: Element) => el.getBoundingClientRect().left;
      expect(esquerda(lista)).toBeLessThan(esquerda(painel()!));
      ladoDaLista.set('direita');
      fixture.detectChanges();
      expect(esquerda(lista)).toBeGreaterThan(esquerda(painel()!));
    });

    it('volta ao aviso quando o áudio mostrado é excluído', async () => {
      selecionadoId.set('a');
      await atualizar();
      itemsSignal.update((itens) => itens.slice(1));
      await atualizar();
      expect(painel()?.textContent).toContain(MENSAGENS.escolhaUmAudio);
    });

    it('fechar o aparelho volta a mostrar só a lista', async () => {
      dividido.set(false);
      await atualizar();
      expect(painel()).toBeNull();
    });
  });

  it('para a reprodução ao sair da tela', () => {
    fixture.componentInstance.ionViewWillLeave();
    expect(playerStub.stop).toHaveBeenCalled();
  });
});
