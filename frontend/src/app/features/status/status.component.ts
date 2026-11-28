import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { HealthService, HealthState } from './health.service';

interface Availability {
  backend: 'Available' | 'Unreachable';
  database: 'Available' | 'Unavailable' | 'Unknown';
}

const AVAILABILITY: Record<Exclude<HealthState, 'loading'>, Availability> = {
  healthy: { backend: 'Available', database: 'Available' },
  // The backend answered with its health report, so only its database is down.
  unhealthy: { backend: 'Available', database: 'Unavailable' },
  unreachable: { backend: 'Unreachable', database: 'Unknown' },
};

@Component({
  selector: 'app-status',
  imports: [MatCardModule, MatProgressBarModule],
  styleUrl: './status.component.scss',
  template: `
    <mat-card appearance="outlined" class="health" role="region" aria-labelledby="health-heading">
      <h2 id="health-heading">System status</h2>

      <div role="status">
        @if (availability(); as availability) {
          <dl class="health__list">
            <div class="health__item">
              <dt>Backend</dt>
              <dd data-testid="backend" [attr.data-state]="availability.backend">{{ availability.backend }}</dd>
            </div>
            <div class="health__item">
              <dt>Database</dt>
              <dd data-testid="database" [attr.data-state]="availability.database">{{ availability.database }}</dd>
            </div>
          </dl>
        } @else {
          <p class="health__loading">Checking system status…</p>
          <mat-progress-bar mode="indeterminate" aria-hidden="true" />
        }
      </div>
    </mat-card>
  `,
})
export class StatusComponent {
  private readonly health = inject(HealthService).checkHealth();

  protected readonly availability = computed(() => {
    const state = this.health();
    return state === 'loading' ? null : AVAILABILITY[state];
  });
}
