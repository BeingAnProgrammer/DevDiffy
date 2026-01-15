import { Routes } from '@angular/router';

export const routes: Routes = [
    { path: '', redirectTo: 'json-formatter', pathMatch: 'full' },
    {
        path: 'json-formatter',
        loadComponent: () => import('./features/json-formatter/json-formatter.component').then(m => m.JsonFormatterComponent)
    },
    {
        path: 'text-diff',
        loadComponent: () => import('./features/text-diff/text-diff.component').then(m => m.TextDiffComponent)
    }
];
