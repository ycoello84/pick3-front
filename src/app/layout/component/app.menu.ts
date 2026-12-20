import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MenuItem } from 'primeng/api';
import { AppMenuitem } from './app.menuitem';

@Component({
    selector: 'app-menu',
    standalone: true,
    imports: [CommonModule, AppMenuitem, RouterModule],
    template: `<ul class="layout-menu">
        <ng-container *ngFor="let item of model; let i = index">
            <li app-menuitem *ngIf="!item.separator" [item]="item" [index]="i" [root]="true"></li>
            <li *ngIf="item.separator" class="menu-separator"></li>
        </ng-container>
    </ul> `
})
export class AppMenu {
    model: MenuItem[] = [];

    ngOnInit() {
        this.model = [
            {
                label: 'INTELIGENCIA RECIENTE',
                items: [
                    { label: 'Dashboard Térmico', icon: 'pi pi-fw pi-chart-bar', routerLink: ['/dashboard'] }
                ]
            },
            {
                label: 'EXPLORACIÓN PREDICTIVA',
                items: [
                    { label: 'Perfil de Número (00-99)', icon: 'pi pi-fw pi-compass', routerLink: ['/explorer'] },
                    { label: 'Laboratorio de Consecutivos', icon: 'pi pi-fw pi-arrow-right-arrow-left', routerLink: ['/consecutive'] }
                ]
            },
            {
                label: 'PATRONES TEMPORALES',
                items: [
                    { label: 'Comportamiento por Día', icon: 'pi pi-fw pi-calendar', routerLink: ['/temporal/weekday'] },
                    { label: 'Efemérides (Mes / Día)', icon: 'pi pi-fw pi-calendar-clock', routerLink: ['/temporal/calendar'] }
                ]
            },
            {
                label: 'OPERACIONES',
                items: [
                    { label: 'Registro y Sincronización', icon: 'pi pi-fw pi-database', routerLink: ['/operations'] }
                ]
            },
            { separator: true },
            {
                label: 'Sistema',
                items: [
                    { label: 'Landing', icon: 'pi pi-fw pi-globe', routerLink: ['/landing'] },
                    { label: 'Not Found', icon: 'pi pi-fw pi-exclamation-circle', routerLink: ['/notfound'] },
                    { label: 'Documentación', icon: 'pi pi-fw pi-book', routerLink: ['/documentation'] }
                ]
            }
        ];
    }
}
