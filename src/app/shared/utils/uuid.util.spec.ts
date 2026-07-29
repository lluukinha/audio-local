import { createUuid } from './uuid.util';

describe('createUuid', () => {
  const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('gera um UUID v4 válido', () => {
    expect(createUuid()).toMatch(UUID_V4);
  });

  it('gera valores distintos', () => {
    const values = new Set(Array.from({ length: 100 }, () => createUuid()));
    expect(values.size).toBe(100);
  });
});
