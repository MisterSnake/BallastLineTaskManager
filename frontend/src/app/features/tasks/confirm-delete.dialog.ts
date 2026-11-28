import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { Observable, map } from 'rxjs';

interface DialogData {
  title: string;
}

@Component({
  selector: 'app-confirm-delete',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Delete task?</h2>
    <mat-dialog-content>
      <p>"{{ data.title }}" will be permanently deleted.</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" data-action="cancel" [mat-dialog-close]="false">Cancel</button>
      <button matButton="filled" type="button" data-action="confirm" [mat-dialog-close]="true">Delete</button>
    </mat-dialog-actions>
  `,
  // Long titles without spaces wrap instead of widening the dialog.
  styles: 'p { overflow-wrap: anywhere; }',
})
export class ConfirmDeleteDialog {
  protected readonly data = inject<DialogData>(MAT_DIALOG_DATA);
}

/** Asks whether to delete the task. Emits `true` only when the user confirms. */
export function confirmDelete(dialog: MatDialog, { title }: DialogData): Observable<boolean> {
  return dialog
    .open<ConfirmDeleteDialog, DialogData, boolean>(ConfirmDeleteDialog, { data: { title } })
    .afterClosed()
    .pipe(map((confirmed) => confirmed === true));
}
