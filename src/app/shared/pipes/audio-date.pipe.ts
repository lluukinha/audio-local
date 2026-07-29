import { Pipe, PipeTransform } from '@angular/core';

/**
 * Converte uma data ISO 8601 (armazenada em UTC) para o fuso horário local,
 * no formato brasileiro dd/MM/yyyy, HH:mm.
 */
@Pipe({ name: 'audioDate' })
export class AudioDatePipe implements PipeTransform {
  transform(isoUtc: string | null | undefined): string {
    if (!isoUtc) {
      return '';
    }
    const timestamp = Date.parse(isoUtc);
    if (Number.isNaN(timestamp)) {
      return '';
    }
    const local = new Date(timestamp);
    const dd = String(local.getDate()).padStart(2, '0');
    const mm = String(local.getMonth() + 1).padStart(2, '0');
    const yyyy = String(local.getFullYear()).padStart(4, '0');
    const hh = String(local.getHours()).padStart(2, '0');
    const min = String(local.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yyyy}, ${hh}:${min}`;
  }
}
