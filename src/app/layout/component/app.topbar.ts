import { Component, inject, effect } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StyleClassModule } from 'primeng/styleclass';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { SelectButtonModule } from 'primeng/selectbutton';
import { AppConfigurator } from './app.configurator';
import { LayoutService } from '../service/layout.service';
import { GlobalContextStore } from '../../core/state/global-context.store';

@Component({
    selector: 'app-topbar',
    standalone: true,
    imports: [
        RouterModule,
        CommonModule,
        FormsModule,
        StyleClassModule,
        InputTextModule,
        IconFieldModule,
        SelectButtonModule,
        AppConfigurator
    ],
    template: ` <div class="layout-topbar">
        <div class="layout-topbar-logo-container">
            <button class="layout-menu-button layout-topbar-action" (click)="layoutService.onMenuToggle()">
                <i class="pi pi-bars"></i>
            </button>
            <a class="layout-topbar-logo" routerLink="/dashboard">
                <svg viewBox="0 0 54 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="27" cy="20" r="18" fill="var(--primary-color)" />
                    <text x="27" y="25" font-family="Arial" font-size="14" font-weight="bold" fill="#ffffff" text-anchor="middle">P3</text>
                </svg>
                <span>PICK3</span>
            </a>
        </div>

        <div class="layout-topbar-search">
            <p-iconfield>
                <i class="pi pi-search layout-topbar-search-icon"></i>
                <input
                    pInputText
                    type="text"
                    [(ngModel)]="searchQuery"
                    (keydown.enter)="onSearchEnter()"
                    placeholder="Buscar terminal (00-999)..."
                    maxlength="3"
                />
            </p-iconfield>
        </div>

        <div class="layout-topbar-turn">
            <p-selectbutton
                [(ngModel)]="turnFilter"
                [options]="turnOptions"
                optionLabel="label"
                optionValue="value"
                (onChange)="onTurnChange($event)"
            ></p-selectbutton>
        </div>

        <div class="layout-topbar-actions">
            <div class="layout-config-menu">
                <button type="button" class="layout-topbar-action" (click)="toggleDarkMode()">
                    <i [ngClass]="{ 'pi': true, 'pi-moon': layoutService.isDarkTheme(), 'pi-sun': !layoutService.isDarkTheme() }"></i>
                </button>
                <div class="relative">
                    <button
                        class="layout-topbar-action layout-topbar-action-highlight"
                        pStyleClass="@next"
                        enterFromClass="hidden"
                        enterActiveClass="animate-scalein"
                        leaveToClass="hidden"
                        leaveActiveClass="animate-fadeout"
                        [hideOnOutsideClick]="true"
                    >
                        <i class="pi pi-palette"></i>
                    </button>
                    <app-configurator />
                </div>
            </div>

            <button class="layout-topbar-menu-button layout-topbar-action" pStyleClass="@next" enterFromClass="hidden" enterActiveClass="animate-scalein" leaveToClass="hidden" leaveActiveClass="animate-fadeout" [hideOnOutsideClick]="true">
                <i class="pi pi-ellipsis-v"></i>
            </button>

            <div class="layout-topbar-menu hidden lg:block">
                <div class="layout-topbar-menu-content">
                    <button type="button" class="layout-topbar-action">
                        <i class="pi pi-calendar"></i>
                        <span>Calendar</span>
                    </button>
                    <button type="button" class="layout-topbar-action">
                        <i class="pi pi-inbox"></i>
                        <span>Messages</span>
                    </button>
                    <button type="button" class="layout-topbar-action">
                        <i class="pi pi-user"></i>
                        <span>Profile</span>
                    </button>
                </div>
            </div>
        </div>
    </div>`
})
export class AppTopbar {
    items!: MenuItem[];

    readonly layoutService = inject(LayoutService);
    readonly router = inject(Router);
    readonly globalContext = inject(GlobalContextStore);

    searchQuery = '';
    turnFilter: 'all' | 'dia' | 'noche' = 'all';

    readonly turnOptions = [
        { label: 'Todos', value: 'all' },
        { label: 'Día', value: 'dia' },
        { label: 'Noche', value: 'noche' }
    ];

    constructor() {
        effect(() => {
            this.turnFilter = this.globalContext.drawFilter();
        });
    }

    toggleDarkMode() {
        this.layoutService.layoutConfig.update((state) => ({ ...state, darkTheme: !state.darkTheme }));
    }

    onTurnChange(event: any): void {
        this.globalContext.setDrawFilter(event.value);
    }

    onSearchEnter(): void {
        const q = this.searchQuery.trim();
        if (!q) return;
        const num = q.replace(/\D/g, '');
        if (!num) return;
        const terminal = num.slice(-2).padStart(2, '0');
        this.globalContext.setLastSearchNumber(terminal);
        void this.router.navigate(['/explorer', terminal]);
        this.searchQuery = '';
    }
}
