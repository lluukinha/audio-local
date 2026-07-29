import { Pipe, PipeTransform } from '@angular/core';

/** Formata milissegundos como m:ss (ou h:mm:ss para durações longas). */
@Pipe({ name: 'duracao' })
export class DuracaoPipe implements PipeTransform {
  transform(durationMs: number | null | undefined): string {
    if (durationMs === null || durationMs === undefined || !Number.isFinite(durationMs) || durationMs < 0) {
      return '';
    }
    const totalSeconds = Math.round(durationMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }
}
