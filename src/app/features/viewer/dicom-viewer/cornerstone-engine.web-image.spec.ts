import { getEnabledElement } from '@cornerstonejs/core';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/services/auth.service';
import { CornerstoneEngine, ViewerShape } from './cornerstone-engine.service';

/** A PNG drawn with a canvas (no file, no network): a gradient from `from` to `to`. */
function png(from: string, to = from): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 48;
  const g = c.getContext('2d')!;
  const gradient = g.createLinearGradient(0, 0, 64, 0);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  g.fillStyle = gradient;
  g.fillRect(0, 0, 64, 48);
  return c.toDataURL('image/png');
}

/** Sum of the colour channels of what the viewport drew (0 = a black viewer). */
async function drawnBrightness(el: HTMLDivElement): Promise<number> {
  const canvas = (
    getEnabledElement(el)!.viewport as unknown as { getCanvas(): HTMLCanvasElement }
  ).getCanvas();
  await new Promise((r) => setTimeout(r, 300));
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d')!;
  ctx.drawImage(canvas, 0, 0);
  const data = ctx.getImageData(0, 0, copy.width, copy.height).data;
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
  return sum;
}

/** The real engine (Cornerstone + WebGL) with a PNG: the same marks API as for a DICOM. */
describe('CornerstoneEngine - PNG / JPEG', () => {
  async function mount(url: string) {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { token: null } }],
    });
    const el = document.createElement('div');
    el.style.width = '400px';
    el.style.height = '300px';
    document.body.appendChild(el);
    const handle = await TestBed.inject(CornerstoneEngine).mount(el, url, 'image');
    return { el, handle };
  }

  const box = {
    annotationUID: 'box-1',
    metadata: { toolName: 'RectangleROI' },
    data: {
      handles: {
        points: [
          [5, 5, 0],
          [30, 5, 0],
          [5, 20, 0],
          [30, 20, 0],
        ],
      },
    },
  } as unknown as ViewerShape;

  for (const [label, from, to] of [
    ['grayscale', '#202020', '#e0e0e0'],
    ['colour', '#ff0000', '#00ff00'],
  ]) {
    it(`draws a ${label} image (not a black viewer) and keeps a mark with the same structure`, async () => {
      const { el, handle } = await mount(png(from, to));
      expect(await drawnBrightness(el)).toBeGreaterThan(0);
      expect(handle.getShapes()).toEqual([]);
      handle.setShapes([box]);
      const back = handle.getShapes();
      expect(back.length).toBe(1);
      expect(back[0].annotationUID).toBe('box-1');
      expect(back[0].metadata.toolName).toBe('RectangleROI');
      handle.destroy();
      el.remove();
    });
  }

  it('the scroll wheel zooms (up = in, down = out, within limits) and does not scroll the page', async () => {
    const { el, handle } = await mount(png('#202020', '#e0e0e0'));
    const zoom = () =>
      (getEnabledElement(el)!.viewport as unknown as { getZoom(): number }).getZoom();
    const wheel = (deltaY: number) => {
      const e = new WheelEvent('wheel', {
        deltaY,
        clientX: el.getBoundingClientRect().left + 100,
        clientY: el.getBoundingClientRect().top + 80,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(e);
      return e;
    };
    const start = zoom();
    expect(wheel(-300).defaultPrevented).toBeTrue();
    const zoomedIn = zoom();
    expect(zoomedIn).toBeGreaterThan(start);
    wheel(600);
    expect(zoom()).toBeLessThan(zoomedIn);
    for (let i = 0; i < 40; i++) wheel(-1000);
    expect(zoom()).toBeLessThanOrEqual(30.001); // MAX_ZOOM
    for (let i = 0; i < 80; i++) wheel(1000);
    expect(zoom()).toBeGreaterThanOrEqual(0.499); // MIN_ZOOM
    handle.destroy();
    // No longer hijacks the wheel once the viewer is gone.
    expect(wheel(-300).defaultPrevented).toBeFalse();
    el.remove();
  });

  it('rejects a file that is not an image', async () => {
    await expectAsync(mount('data:image/png;base64,AAAA')).toBeRejected();
  });
});
