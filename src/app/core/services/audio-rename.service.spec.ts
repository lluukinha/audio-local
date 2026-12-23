import { TestBed } from '@angular/core/testing';

import { MENSAGENS } from '../i18n/mensagens';
import { AudioItem } from '../models/audio-item.model';
import { AudioRenameService } from './audio-rename.service';
import { AudioRepositoryService } from './audio-repository.service';
import { FeedbackService } from './feedback.service';

const ITEM = { id: 'a', name: 'Recado' } as AudioItem;

describe('AudioRenameService', () => {
  const setup = (digitado: string | null) => {
    const prompt = jasmine.createSpy('prompt').and.resolveTo(digitado);
    const renameAudio = jasmine.createSpy('renameAudio').and.resolveTo({ ...ITEM, name: 'Novo' });
    TestBed.configureTestingModule({
      providers: [
        { provide: FeedbackService, useValue: { prompt } },
        { provide: AudioRepositoryService, useValue: { renameAudio } },
      ],
    });
    return { service: TestBed.inject(AudioRenameService), prompt, renameAudio };
  };

  it('grava o novo nome', async () => {
    const { service, renameAudio } = setup('Novo');
    expect((await service.promptAndRename(ITEM))?.name).toBe('Novo');
    expect(renameAudio).toHaveBeenCalledOnceWith('a', 'Novo');
  });

  for (const digitado of [null, 'Recado', ' Recado ']) {
    it(`não grava nada quando o resultado é ${JSON.stringify(digitado)}`, async () => {
      const { service, renameAudio } = setup(digitado);
      expect(await service.promptAndRename(ITEM)).toBeNull();
      expect(renameAudio).not.toHaveBeenCalled();
    });
  }

  it('parte do nome atual e valida o texto digitado', async () => {
    const { service, prompt } = setup(null);
    await service.promptAndRename(ITEM);
    const { value, validate } = prompt.calls.mostRecent().args[0];
    expect(value).toBe('Recado');
    expect(validate('  ')).toBe(MENSAGENS.nomeObrigatorio);
    expect(validate('x'.repeat(101))).toBe(MENSAGENS.nomeMuitoLongo);
    expect(validate('Novo')).toBeNull();
  });
});
