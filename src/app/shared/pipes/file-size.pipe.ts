import { Pipe, PipeTransform } from '@angular/core';

/** Formata bytes em unidades legíveis, com vírgula decimal (pt-BR). */
@Pipe({ name: 'tamanhoArquivo' })
export class TamanhoArquivoPipe implements PipeTransform {
  transform(sizeBytes: number | null | undefined): string {
    if (sizeBytes === null || sizeBytes === undefined || !Number.isFinite(sizeBytes) || sizeBytes < 0) {
      return '';
    }
    if (sizeBytes < 1024) {
      return `${sizeBytes} B`;
    }
    const units = ['KB', 'MB', 'GB'];
    let value = sizeBytes;
    let unit = 'B';
    for (const next of units) {
      if (value < 1024) {
        break;
      }
      value = value / 1024;
      unit = next;
    }
    const formatted = value >= 100 ? value.toFixed(0) : value.toFixed(1);
    return `${formatted.replace('.', ',')} ${unit}`;
  }
}
