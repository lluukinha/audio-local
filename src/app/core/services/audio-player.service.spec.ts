import { TestBed } from '@angular/core/testing';

import { AudioError } from '../errors/audio-error';
import { FakeFilesystemService } from '../../testing/fake-filesystem.service';
import { AudioPlayerService, PlaybackSource } from './audio-player.service';
import { FilesystemService } from './filesystem.service';

class FakeAudioElement {
  static instances: FakeAudioElement[] = [];

  src = '';
  preload = '';
  currentTime = 0;
  duration = Number.NaN;
  paused = true;
  error: MediaError | null = null;
  playCalls = 0;
  released = false;

  onended: (() => void) | null = null;
  ontimeupdate: (() => void) | null = null;
  onloadedmetadata: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor() {
    FakeAudioElement.instances.push(this);
  }

  play(): Promise<void> {
    this.paused = false;
    this.playCalls++;
    return Promise.resolve();
  }

  pause(): void {
    this.paused = true;
  }

  load(): void {
    this.released = true;
  }

  removeAttribute(_name: string): void {
    this.src = '';
  }
}

describe('AudioPlayerService', () => {
  let fake: FakeFilesystemService;
  let player: AudioPlayerService;
  let originalAudio: typeof Audio;

  const fonteA: PlaybackSource = {
    key: 'a',
    relativePath: 'audio-library/files/a.mp3',
    directory: 'data',
    mimeType: 'audio/mpeg',
  };
  const fonteB: PlaybackSource = {
    key: 'b',
    relativePath: 'audio-library/files/b.mp3',
    directory: 'data',
    mimeType: 'audio/mpeg',
  };

  beforeEach(() => {
    originalAudio = window.Audio;
    FakeAudioElement.instances = [];
    (window as unknown as { Audio: unknown }).Audio = FakeAudioElement;

    fake = new FakeFilesystemService();
    fake.seed('data', fonteA.relativePath, 'aaaa');
    fake.seed('data', fonteB.relativePath, 'bbbb');

    TestBed.configureTestingModule({
      providers: [{ provide: FilesystemService, useValue: fake }],
    });
    player = TestBed.inject(AudioPlayerService);
  });

  afterEach(() => {
    (window as unknown as { Audio: unknown }).Audio = originalAudio;
  });

  it('começa em estado idle', () => {
    expect(player.state()).toEqual({ status: 'idle', key: null, positionMs: 0, durationMs: null });
  });

  it('reproduz uma fonte e expõe o estado playing', async () => {
    await player.toggle(fonteA);
    expect(player.state().status).toBe('playing');
    expect(player.state().key).toBe('a');
    expect(player.isPlaying('a')).toBeTrue();
    expect(FakeAudioElement.instances.length).toBe(1);
  });

  it('alterna para pausado e retoma a mesma fonte', async () => {
    await player.toggle(fonteA);
    await player.toggle(fonteA);
    expect(player.state().status).toBe('paused');
    expect(FakeAudioElement.instances[0].paused).toBeTrue();

    await player.toggle(fonteA);
    expect(player.state().status).toBe('playing');
    // A mesma instância é reutilizada ao retomar (não recarrega o arquivo).
    expect(FakeAudioElement.instances.length).toBe(1);
  });

  it('garante uma única reprodução ativa: iniciar outra fonte para a anterior', async () => {
    await player.toggle(fonteA);
    const primeira = FakeAudioElement.instances[0];

    await player.toggle(fonteB);
    expect(player.state().key).toBe('b');
    expect(player.state().status).toBe('playing');
    expect(primeira.paused).toBeTrue();
    expect(primeira.src).toBe('');
    expect(FakeAudioElement.instances.length).toBe(2);
  });

  it('expõe a duração quando os metadados carregam', async () => {
    await player.toggle(fonteA);
    const audio = FakeAudioElement.instances[0];
    audio.duration = 2.5;
    audio.onloadedmetadata?.();
    expect(player.state().durationMs).toBe(2500);
  });

  it('volta a idle quando a reprodução termina', async () => {
    await player.toggle(fonteA);
    FakeAudioElement.instances[0].onended?.();
    expect(player.state().status).toBe('idle');
    expect(player.state().key).toBeNull();
  });

  it('libera recursos no stop', async () => {
    await player.toggle(fonteA);
    player.stop();
    expect(player.state().status).toBe('idle');
    expect(FakeAudioElement.instances[0].paused).toBeTrue();
  });

  it('rejeita com FILE_NOT_FOUND quando o arquivo não existe', async () => {
    const fantasma: PlaybackSource = { ...fonteA, key: 'x', relativePath: 'audio-library/files/x.mp3' };
    try {
      await player.toggle(fantasma);
      fail('deveria rejeitar');
    } catch (error) {
      expect((error as AudioError).code).toBe('FILE_NOT_FOUND');
    }
    expect(player.state().status).toBe('idle');
  });

  it('toca só o trecho pedido e termina no fim dele', async () => {
    jasmine.clock().install();
    try {
      await player.toggle({ ...fonteA, trecho: { startMs: 2000, endMs: 5000 } });
      const audio = FakeAudioElement.instances[0];
      expect(audio.currentTime).toBe(2);

      audio.currentTime = 4.9;
      jasmine.clock().tick(31);
      expect(player.isPlaying('a')).toBeTrue();
      expect(player.state().positionMs).toBe(4900);

      audio.currentTime = 5.01;
      jasmine.clock().tick(31);
      expect(player.state().status).toBe('idle');
      expect(audio.paused).toBeTrue();
    } finally {
      jasmine.clock().uninstall();
    }
  });
});
