import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { LoginComponent } from './features/auth/login.component';
import { RegisterComponent } from './features/auth/register.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent, canMatch: [guestGuard] },
  { path: 'register', component: RegisterComponent, canMatch: [guestGuard] },
  // Everything else needs a session. New features go in here, so they are protected without further work.
  {
    path: '',
    canMatch: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tasks' },
      {
        path: 'status',
        loadComponent: () => import('./features/status/status.component').then((m) => m.StatusComponent),
      },
      {
        path: 'tasks',
        loadComponent: () => import('./features/tasks/task-list.component').then((m) => m.TaskListComponent),
      },
      // Before `tasks/:id`, which would otherwise take "new" for an id.
      {
        path: 'tasks/new',
        loadComponent: () => import('./features/tasks/task-edit.component').then((m) => m.TaskEditComponent),
      },
      {
        path: 'tasks/:id',
        loadComponent: () => import('./features/tasks/task-edit.component').then((m) => m.TaskEditComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
