import { VIEWER_TOOLS } from './viewer-tools';

describe('viewer tool registry (toolbar wording)', () => {
  const byId = (id: string) => VIEWER_TOOLS.find((t) => t.id === id)!;

  it('names what the tools do: brightness (not window / level) and move image (not pan)', () => {
    expect(byId('windowLevel').label).toBe('Brightness');
    expect(byId('pan').label).toBe('Move image');
  });

  it('zoom has no toolbar button (scroll / pinch), the others do', () => {
    expect(byId('zoom').button).toBe(false);
    expect(VIEWER_TOOLS.filter((t) => t.id !== 'zoom').every((t) => t.button !== false)).toBeTrue();
  });

  it('every tool explains itself in a hint', () => {
    for (const t of VIEWER_TOOLS) expect(t.hint.length).toBeGreaterThan(10);
  });
});
