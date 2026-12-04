import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { ConfirmationService } from '../services/confirmation.service';
import { ErrorDialogService } from './error-dialog.service';

describe('ErrorDialogService', () => {
  let service: ErrorDialogService;
  let open: { message: string; title?: string; close: () => void }[];

  beforeEach(() => {
    open = [];
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfirmationService,
          useValue: {
            alert: (message: string, _v: string, title?: string) => {
              const closed = new Subject<boolean>();
              open.push({ message, title, close: () => closed.complete() });
              return closed;
            },
          },
        },
      ],
    });
    service = TestBed.inject(ErrorDialogService);
  });

  it('opens an error dialog with the message and title', () => {
    service.show('Case not found.', 'Not found');
    expect(open.length).toBe(1);
    expect(open[0]).toEqual(
      jasmine.objectContaining({ message: 'Case not found.', title: 'Not found' }),
    );
  });

  it('shows one dialog at a time and the next one after it closes', () => {
    service.show('First');
    service.show('Second');
    expect(open.map((d) => d.message)).toEqual(['First']);
    open[0].close();
    expect(open.map((d) => d.message)).toEqual(['First', 'Second']);
  });

  it('does not repeat a message that is showing or waiting', () => {
    service.show('Same');
    service.show('Same');
    service.show('Other');
    service.show('Other');
    expect(open.map((d) => d.message)).toEqual(['Same']);
    open[0].close();
    open[1].close();
    expect(open.map((d) => d.message)).toEqual(['Same', 'Other']);
  });

  it('can show the same message again once it was dismissed', () => {
    service.show('Again');
    open[0].close();
    service.show('Again');
    expect(open.length).toBe(2);
  });
});
