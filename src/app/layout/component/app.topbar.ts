import { Component, inject, effect, signal, computed, OnDestroy } from '@angular/core';
import { MenuItem } from 'primeng/api';
import { Router, RouterModule } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { StyleClassModule } from 'primeng/styleclass';
import { InputTextModule } from 'primeng/inputtext';
import { IconFieldModule } from 'primeng/iconfield';
import { SelectButtonModule } from 'primeng/selectbutton';
import { ButtonModule } from 'primeng/button';
import { ProgressBarModule } from 'primeng/progressbar';
import { AppConfigurator } from './app.configurator';
import { LayoutService } from '../service/layout.service';
import { GlobalContextStore } from '../../core/state/global-context.store';
import { SyncStore } from '../../core/state/sync.store';

@Component({
    selector: 'app-topbar',
    standalone: true,
    imports: [RouterModule, CommonModule, FormsModule, StyleClassModule, InputTextModule, IconFieldModule, SelectButtonModule, ButtonModule, ProgressBarModule, AppConfigurator],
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
                <input pInputText type="text" [(ngModel)]="searchQuery" (keydown.enter)="onSearchEnter()" placeholder="Buscar terminal (00-999)..." maxlength="3" />
            </p-iconfield>
        </div>

        <div class="layout-topbar-turn">
            <p-selectbutton [(ngModel)]="turnFilter" [options]="turnOptions" optionLabel="label" optionValue="value" (onChange)="onTurnChange($event)"></p-selectbutton>
        </div>

        <div class="layout-topbar-actions">
            <p-button
                [label]="syncButtonLabel()"
                [icon]="sync.isBusy() ? 'pi pi-refresh pi-spin' : 'pi pi-refresh'"
                [disabled]="sync.isBusy()"
                [rounded]="true"
                size="small"
                ariaLabel="Actualizar tiradas"
                [title]="syncButtonTitle()"
                styleClass="topbar-sync"
                (onClick)="sync.start()"
            ></p-button>
            @if (sync.isBusy()) {
                <p-progressbar [mode]="sync.progress() ? 'determinate' : 'indeterminate'" [value]="sync.progress()?.percentage ?? 0" [showValue]="false" class="topbar-sync-progress" />
            }
            <span class="sr-only" aria-live="polite">{{ syncAnnouncement() }}</span>
            <div class="layout-config-menu">
                <button type="button" class="layout-topbar-action" (click)="toggleDarkMode()">
                    <i [ngClass]="{ pi: true, 'pi-moon': layoutService.isDarkTheme(), 'pi-sun': !layoutService.isDarkTheme() }"></i>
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
export class AppTopbar implements OnDestroy {
    items!: MenuItem[];

    readonly layoutService = inject(LayoutService);
    readonly router = inject(Router);
    readonly globalContext = inject(GlobalContextStore);
    readonly sync = inject(SyncStore);

    searchQuery = '';
    turnFilter: 'all' | 'dia' | 'noche' = 'all';

    /** Se incrementa cada segundo solo mientras la sincronización está activa. */
    private readonly tick = signal(0);
    private timer: ReturnType<typeof setInterval> | null = null;

    readonly syncButtonLabel = computed(() => {
        if (!this.sync.isBusy()) return 'Actualizar';
        this.tick(); // el label avanza cada segundo solo durante la actualización
        const pct = this.sync.progress()?.percentage;
        return pct !== undefined ? `Actualizando… ${pct}%` : `Actualizando… ${this.sync.elapsed()}`;
    });

    readonly syncButtonTitle = computed(() => {
        switch (this.sync.status()) {
            case 'idle':
                return 'Descargar las últimas tiradas desde la fuente externa';
            case 'success':
                return `Actualizado: ${this.sync.newDraws()} tiradas nuevas`;
            case 'no-changes':
                return 'No se detectaron tiradas nuevas';
            case 'error':
                return this.sync.errorMessage() ?? 'No se pudo actualizar';
            default:
                return 'Actualización en curso';
        }
    });

    readonly syncAnnouncement = computed(() => {
        switch (this.sync.status()) {
            case 'starting':
                return 'Actualización iniciada. Puedes seguir usando la aplicación.';
            case 'running':
                return 'Actualizando tiradas. Puedes seguir usando la aplicación.';
            case 'success':
                return `Actualización completada: ${this.sync.newDraws()} tiradas nuevas.`;
            case 'no-changes':
                return 'No se detectaron tiradas nuevas.';
            case 'error':
                return this.sync.errorMessage() ?? 'No se pudo actualizar.';
            default:
                return '';
        }
    });

    readonly turnOptions = [
        { label: 'Todos', value: 'all' },
        { label: 'Día', value: 'dia' },
        { label: 'Noche', value: 'noche' }
    ];

    constructor() {
        effect(() => {
            this.turnFilter = this.globalContext.drawFilter();
        });
        // El contador solo corre mientras hay sincronización activa:
        // con la aplicación en reposo no se hace ningún trabajo por segundo.
        effect(() => {
            if (this.sync.isBusy()) {
                this.startTimer();
            } else {
                this.stopTimer();
            }
        });
    }

    private startTimer(): void {
        if (this.timer) return;
        this.timer = setInterval(() => {
            this.tick.update((v) => v + 1);
            // Renueva SyncStore.elapsed para que /operations también avance.
            // Solo existe durante la sincronización, nunca en reposo.
            this.sync.notifyClockTick();
        }, 1000);
    }

    private stopTimer(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    ngOnDestroy(): void {
        this.stopTimer();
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
