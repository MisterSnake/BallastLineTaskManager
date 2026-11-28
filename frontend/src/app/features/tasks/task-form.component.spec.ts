import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerInput } from '@angular/material/datepicker';
import { By } from '@angular/platform-browser';
import { fromIsoDate, localToday, toIsoDate } from './task-date';
import { TaskFormComponent } from './task-form.component';
import { Task, TaskInput } from './task.model';
import { aTask } from './testing';

describe('TaskFormComponent', () => {
  let fixture: ComponentFixture<TaskFormComponent>;
  let element: HTMLElement;
  let saved: TaskInput[];
  let cancelled: number;

  beforeEach(() => TestBed.configureTestingModule({ providers: [provideNativeDateAdapter()] }));

  async function render(task?: Task): Promise<void> {
    fixture = TestBed.createComponent(TaskFormComponent);
    fixture.componentRef.setInput('task', task);
    element = fixture.nativeElement as HTMLElement;
    saved = [];
    cancelled = 0;
    fixture.componentInstance.save.subscribe((input) => saved.push(input));
    fixture.componentInstance.cancelled.subscribe(() => cancelled++);
    await fixture.whenStable();
  }

  const control = <T extends HTMLElement = HTMLInputElement>(name: string) =>
    element.querySelector<T>(`[formControlName="${name}"]`)!;
  const fieldError = (name: string) =>
    control(name).closest('mat-form-field')!.querySelector('mat-error')?.textContent?.trim();
  const invalidFields = () =>
    ['title', 'description', 'status', 'dueDate'].filter((name) => fieldError(name) !== undefined);
  const submitButton = () => element.querySelector<HTMLButtonElement>('button[type="submit"]')!;

  // The date input takes text in the format of the locale.
  const typed = (isoDate: string) => {
    const [year, month, day] = isoDate.split('-').map(Number);
    return `${month}/${day}/${year}`;
  };

  async function fill(values: Partial<Record<'title' | 'description' | 'dueDate', string>>): Promise<void> {
    for (const [name, value] of Object.entries(values)) {
      control(name).value = value;
      control(name).dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
  }

  async function submit(): Promise<void> {
    submitButton().click();
    await fixture.whenStable();
  }

  const daysFromToday = (days: number) => {
    const date = fromIsoDate(localToday());
    date.setDate(date.getDate() + days);
    return toIsoDate(date);
  };

  const valid = () => ({ title: 'Buy milk', description: 'Two liters', dueDate: typed(daysFromToday(1)) });

  it('creates a task with status "Todo" by default', async () => {
    await render();
    await fill(valid());

    await submit();

    expect(saved).toEqual([
      { title: 'Buy milk', description: 'Two liters', status: 'Todo', dueDate: daysFromToday(1) },
    ]);
  });

  it('sends a trimmed title, and no description when it is blank', async () => {
    await render();
    await fill({ ...valid(), title: '  Buy milk  ', description: '   ' });

    await submit();

    expect(saved[0].title).toBe('Buy milk');
    expect(saved[0].description).toBeNull();
  });

  it('marks the title and due date as required on an empty form, and saves nothing', async () => {
    await render();

    await submit();

    expect(saved).toEqual([]);
    expect(invalidFields()).toEqual(['title', 'dueDate']);
    expect(fieldError('title')).toBe('Title is required');
    expect(fieldError('dueDate')).toBe('Due date is required');
  });

  // The same rules as the backend.
  it.each([
    ['a blank title', 'title', { title: '   ' }, 'Title is required'],
    ['a title of 201 characters', 'title', { title: 'a'.repeat(201) }, 'Title must be at most 200 characters'],
    [
      'a description of 2001 characters',
      'description',
      { description: 'a'.repeat(2001) },
      'Description must be at most 2000 characters',
    ],
    ['a missing due date', 'dueDate', { dueDate: '' }, 'Due date is required'],
    ['text that is not a date', 'dueDate', { dueDate: 'soon' }, 'Enter a valid date'],
  ])('rejects %s next to its field without saving', async (_, field, overrides, message) => {
    await render();
    await fill({ ...valid(), ...overrides });

    await submit();

    expect(saved).toEqual([]);
    expect(invalidFields()).toEqual([field]);
    expect(fieldError(field)).toBe(message);
  });

  it('accepts the longest title and description', async () => {
    await render();
    await fill({ ...valid(), title: `  ${'a'.repeat(200)}  `, description: 'a'.repeat(2000) });

    await submit();

    expect(saved).toHaveLength(1);
  });

  it('does not offer or accept dates before today', async () => {
    await render();
    const picker = fixture.debugElement
      .query(By.directive(MatDatepickerInput))
      .injector.get(MatDatepickerInput<Date>);

    expect(toIsoDate(picker.min!)).toBe(localToday());

    await fill({ ...valid(), dueDate: typed(daysFromToday(-1)) });
    await submit();

    expect(saved).toEqual([]);
    expect(fieldError('dueDate')).toBe('Due date cannot be in the past');
  });

  it('accepts today', async () => {
    await render();
    await fill({ ...valid(), dueDate: typed(localToday()) });

    await submit();

    expect(saved[0].dueDate).toBe(localToday());
  });

  describe('when editing', () => {
    const overdue = aTask({
      title: 'Late',
      description: 'Still to do',
      status: 'InProgress',
      dueDate: '2000-06-15',
    });

    it('starts with the values of the task', async () => {
      await render(overdue);

      expect(control('title').value).toBe('Late');
      expect(control<HTMLTextAreaElement>('description').value).toBe('Still to do');
      expect(control<HTMLElement>('status').textContent).toContain('In progress');
      expect(control('dueDate').value).toBe('6/15/2000');
    });

    it('accepts the stored past due date', async () => {
      await render(overdue);

      await submit();

      expect(saved).toEqual([
        { title: 'Late', description: 'Still to do', status: 'InProgress', dueDate: '2000-06-15' },
      ]);
    });

    it.each(['2000-06-16', '2000-06-14', daysFromToday(-1)])(
      'rejects changing it to another past date, %s',
      async (date) => {
        await render(overdue);
        await fill({ dueDate: typed(date) });

        await submit();

        expect(saved).toEqual([]);
        expect(fieldError('dueDate')).toBe('Due date cannot be in the past');
      },
    );

    it('accepts the stored date again after another one was entered', async () => {
      await render(overdue);
      await fill({ dueDate: typed('2000-06-16') });
      await fill({ dueDate: typed('2000-06-15') });

      await submit();

      expect(saved).toHaveLength(1);
    });

    // The picker itself must not offer the past days between the stored date and today.
    it('offers no past date other than the stored one', async () => {
      await render(overdue);
      const picker = fixture.debugElement
        .query(By.directive(MatDatepickerInput))
        .injector.get(MatDatepickerInput<Date>);
      const offered = (isoDate: string) => picker.dateFilter!(fromIsoDate(isoDate));

      expect(offered('2000-06-15')).toBe(true);
      expect(offered('2000-06-16')).toBe(false);
      expect(offered(daysFromToday(-1))).toBe(false);
      expect(offered(localToday())).toBe(true);
    });
  });

  it('shows backend errors next to their fields and keeps the values', async () => {
    await render();
    await fill(valid());

    fixture.componentRef.setInput('serverErrors', {
      title: ['Title was refused.'],
      description: ['Description was refused.'],
      status: ['Status was refused.'],
      dueDate: ['Date was refused.'],
    });
    await fixture.whenStable();

    expect(['title', 'description', 'status', 'dueDate'].map(fieldError)).toEqual([
      'Title was refused.',
      'Description was refused.',
      'Status was refused.',
      'Date was refused.',
    ]);
    expect(control('title').value).toBe('Buy milk');
    expect(control('dueDate').value).toBe(valid().dueDate);

    await fill({ title: 'Another title' });

    expect(fieldError('title')).toBeUndefined();
  });

  it('disables the submit button and shows progress while saving', async () => {
    await render();
    expect(submitButton().disabled).toBe(false);

    fixture.componentRef.setInput('saving', true);
    await fixture.whenStable();

    expect(submitButton().disabled).toBe(true);
    expect(element.querySelector('mat-progress-bar')).not.toBeNull();
  });

  it('reports a cancel without saving', async () => {
    await render();
    await fill(valid());

    element.querySelector<HTMLButtonElement>('button[data-action="cancel"]')!.click();

    expect(cancelled).toBe(1);
    expect(saved).toEqual([]);
  });
});
