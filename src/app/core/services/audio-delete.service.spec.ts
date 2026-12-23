import { TestBed } from '@angular/core/testing';

import { AudioItem } from '../models/audio-item.model';
import { AudioDeleteService } from './audio-delete.service';
import { AudioPlayerService } from './audio-player.service';
import { AudioRepositoryService } from './audio-repository.service';
import { FeedbackService } from './feedback.service';

const ITEM = { id: 'a', name: 'Recado' } as AudioItem;

describe('AudioDeleteService', () => {
  const setup = (confirmado: boolean, ativo: boolean) => {
    const confirm = jasmine.createSpy('confirm').and.resolveTo(confirmado);
    const deleteAudio = jasmine.createSpy('deleteAudio').and.resolveTo();
    const stop = jasmine.createSpy('stop');
    TestBed.configureTestingModule({
      providers: [
        { provide: FeedbackService, useValue: { confirm } },
        { provide: AudioRepositoryService, useValue: { deleteAudio } },
        { provide: AudioPlayerService, useValue: { isActive: () => ativo, stop } },
      ],
    });
    return { service: TestBed.inject(AudioDeleteService), confirm, deleteAudio, stop };
  };

  it('não exclui nem interrompe a reprodução quando o usuário cancela', async () => {
    const { service, deleteAudio, stop } = setup(false, true);
    expect(await service.confirmAndDelete(ITEM)).toBeFalse();
    expect(deleteAudio).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
  });

  it('para o áudio ativo antes de excluir e mostra o nome na confirmação', async () => {
    const { service, confirm, deleteAudio, stop } = setup(true, true);
    expect(await service.confirmAndDelete(ITEM)).toBeTrue();
    expect(confirm.calls.mostRecent().args[0].message).toContain('Recado');
    expect(stop).toHaveBeenCalledBefore(deleteAudio);
    expect(deleteAudio).toHaveBeenCalledOnceWith('a');
  });

  it('não interrompe outro áudio em reprodução', async () => {
    const { service, stop } = setup(true, false);
    await service.confirmAndDelete(ITEM);
    expect(stop).not.toHaveBeenCalled();
  });
});
