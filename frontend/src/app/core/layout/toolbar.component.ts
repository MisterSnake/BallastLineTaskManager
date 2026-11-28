import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthStore } from '../auth/auth-store';

const COMPACT_QUERY = '(max-width: 600px)';

/** The toolbar of every page, and the place where navigation to future features is added. */
@Component({
  selector: 'app-toolbar',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, MatToolbarModule, RouterLink],
  templateUrl: './toolbar.component.html',
  styleUrl: './toolbar.component.scss',
})
export class ToolbarComponent {
  protected readonly auth = inject(AuthStore);

  protected readonly isCompact = toSignal(
    inject(BreakpointObserver)
      .observe(COMPACT_QUERY)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
}
