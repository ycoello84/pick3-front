import { Routes } from '@angular/router';
import { AppLayout } from './app/layout/component/app.layout';
import { DashboardComponent } from './app/features/dashboard-recent/dashboard.component';
import { NumberExplorerComponent } from './app/features/number-explorer/number-explorer.component';
import { ConsecutiveLabComponent } from './app/features/consecutive-lab/consecutive-lab.component';
import { WeekdayAnalyticsComponent } from './app/features/weekday-analytics/weekday-analytics.component';
import { CalendarEfemeridesComponent } from './app/features/calendar-efemerides/calendar-efemerides.component';
import { DrawsOperationsComponent } from './app/features/draws-operations/draws-operations.component';
import { Landing } from './app/pages/landing/landing';
import { Notfound } from './app/pages/notfound/notfound';
import { Documentation } from './app/pages/documentation/documentation';

export const appRoutes: Routes = [
    {
        path: '',
        component: AppLayout,
        children: [
            { path: '', redirectTo: '/dashboard', pathMatch: 'full' },
            { path: 'dashboard', component: DashboardComponent },
            { path: 'explorer', component: NumberExplorerComponent },
            { path: 'explorer/:number', component: NumberExplorerComponent },
            { path: 'consecutive', component: ConsecutiveLabComponent },
            { path: 'temporal/weekday', component: WeekdayAnalyticsComponent },
            { path: 'temporal/calendar', component: CalendarEfemeridesComponent },
            { path: 'operations', component: DrawsOperationsComponent },
            { path: 'uikit', loadChildren: () => import('./app/pages/uikit/uikit.routes') },
            { path: 'documentation', component: Documentation },
            { path: 'pages', loadChildren: () => import('./app/pages/pages.routes') }
        ]
    },
    { path: 'landing', component: Landing },
    { path: 'notfound', component: Notfound },
    { path: 'auth', loadChildren: () => import('./app/pages/auth/auth.routes') },
    { path: '**', redirectTo: '/notfound' }
];
