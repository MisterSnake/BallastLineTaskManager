import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErrorBannerComponent } from './core/errors/error-banner.component';
import { ToolbarComponent } from './core/layout/toolbar.component';

@Component({
  imports: [ErrorBannerComponent, RouterOutlet, ToolbarComponent],
  selector: 'app-root',
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class AppComponent {}
