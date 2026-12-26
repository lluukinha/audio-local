import { TestBed } from '@angular/core/testing';

import { MENSAGENS } from '../i18n/mensagens';
import { AudioError } from '../errors/audio-error';
import { AudioItem } from '../models/audio-item.model';
import { AudioShareService } from './audio-share.service';
import { FilesystemService } from './filesystem.service';

describe('AudioShareService no navegador', () => {
  const item = {
    name: 'Recado: vovó',
    relativePath: 'audio-library/files/a.mp3',
    mimeType: 'audio/mpeg',
    extension: 'mp3',
  } as AudioItem;

  function criar(existe: boolean): AudioShareService {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: FilesystemService,
          useValue: {
            exists: () => Promise.resolve(existe),
            readFileAsBase64: () => Promise.resolve('AAAA'),
          },
        },
      ],
    });
    return TestBed.inject(AudioShareService);
  }

  it('baixa o arquivo com o nome do áudio', async () => {
    let link!: HTMLAnchorElement;
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      link = this;
    });
    await criar(true).share(item);
    expect(link.download).toBe('Recado vovó.mp3');
    expect(link.href).toBe('data:audio/mpeg;base64,AAAA');
  });

  it('avisa quando o arquivo não existe', async () => {
    await expectAsync(criar(false).share(item)).toBeRejectedWithError(
      AudioError,
      MENSAGENS.arquivoOriginalNaoEncontrado,
    );
  });
});
