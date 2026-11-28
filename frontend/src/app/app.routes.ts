import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { LoginComponent } from './features/auth/login.component';
import { RegisterComponent } from './features/auth/register.component';
import { HomeComponent } from './features/home/home.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent, canMatch: [guestGuard] },
  { path: 'register', component: RegisterComponent, canMatch: [guestGuard] },
  // Everything else needs a session. New features go in here, so they are protected without further work.
  {
    path: '',
    canMatch: [authGuard],
    children: [{ path: '', component: HomeComponent }],
  },
  { path: '**', redirectTo: '' },
];
