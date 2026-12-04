import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DicomViewerComponent } from './dicom-viewer.component';
import {
  CornerstoneEngine,
  ViewerAnnotationEvent,
  ViewerHandle,
  ViewerShape,
} from './cornerstone-engine.service';

/** The viewer with a fake engine: marks are drawn by calling `draw()`. */
describe('DicomViewerComponent - marks without a comment', () => {
  let shapes: ViewerShape[];
  let emit: (e: ViewerAnnotationEvent) => void;
  let fixture: ComponentFixture<DicomViewerComponent>;
  let emitted: { id: string; comment: string }[][];

  const shape = (uid: string) =>
    ({
      annotationUID: uid,
      metadata: { toolName: 'RectangleROI' },
      data: {},
    }) as unknown as ViewerShape;

  function draw(uid: string) {
    shapes.push(shape(uid));
    emit({ type: 'completed', uid });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    shapes = [];
    emitted = [];
    const handle: ViewerHandle = {
      setEditable: () => undefined,
      setPrimaryTool: () => undefined,
      toggleInvert: () => false,
      reset: () => undefined,
      getShapes: () => [...shapes],
      setShapes: (s) => (shapes = [...s]),
      removeShape: (uid) => {
        shapes = shapes.filter((s) => s.annotationUID !== uid);
        emit({ type: 'removed', uid });
      },
      labelShape: () => undefined,
      selectShape: () => undefined,
      shapeAnchor: () => [10, 10],
      onShapeEvent: (cb) => {
        emit = cb;
        return () => undefined;
      },
      resize: () => undefined,
      onRender: () => () => undefined,
      destroy: () => undefined,
    };
    TestBed.configureTestingModule({
      providers: [{ provide: CornerstoneEngine, useValue: { mount: async () => handle } }],
    });
    fixture = TestBed.createComponent(DicomViewerComponent);
    fixture.componentRef.setInput('dicomUrl', 'x');
    fixture.componentRef.setInput('canAnnotate', true);
    fixture.componentInstance.annotationsChange.subscribe((l) => (emitted = [...emitted, l]));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  const click = (label: string) =>
    [...fixture.nativeElement.querySelectorAll('button')]
      .find((b: HTMLButtonElement) => b.textContent?.trim() === label)
      ?.click();

  it('drops a mark whose comment popover is dismissed', () => {
    draw('a');
    click('Discard mark');
    fixture.detectChanges();
    expect(shapes.length).toBe(0);
  });

  it('drops an uncommented mark when the next mark is drawn or another tool is picked', () => {
    draw('a');
    draw('b');
    expect(shapes.map((s) => s.annotationUID)).toEqual(['b']);
    click('Oval');
    fixture.detectChanges();
    expect(shapes.length).toBe(0);
    expect(emitted.flat().length).toBe(0);
  });

  it('keeps and reports a mark once it has a comment', () => {
    draw('a');
    const ta: HTMLTextAreaElement = fixture.nativeElement.querySelector('textarea');
    ta.value = 'nodule';
    ta.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    click('Done');
    fixture.detectChanges();
    click('Brightness');
    fixture.detectChanges();
    expect(shapes.length).toBe(1);
    expect(emitted.at(-1)?.map((a) => a.comment)).toEqual(['nodule']);
  });

  it('keeps the selected tool after a mark is drawn', () => {
    click('Box');
    fixture.detectChanges();
    draw('a');
    const active = [...fixture.nativeElement.querySelectorAll('button[aria-pressed="true"]')];
    expect(active.map((b: HTMLElement) => b.textContent?.trim())).toContain('Box');
  });
});
