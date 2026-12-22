import { Component, inject, effect, computed, signal, OnDestroy } from '@angular/core';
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
import { SyncStore, syncClockTick } from '../../core/state/sync.store';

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
        ButtonModule,
        ProgressBarModule,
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
            <p-button
                [label]="sync.isBusy() ? 'Actualizando… ' + elapsed() : 'Actualizar'"
                icon="pi pi-refresh"
                [class.pi-spin]="sync.isBusy()"
                [disabled]="sync.isBusy()"
                [rounded]="true"
                size="small"
                ariaLabel="Actualizar tiradas"
                styleClass="topbar-sync"
                (onClick)="sync.start()"
            ></p-button>
            @if (sync.isBusy()) {
                <p-progressbar mode="indeterminate" class="topbar-sync-progress" />
            }
            <span class="sr-only" aria-live="polite">{{ syncAnnouncement() }}</span>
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
export class AppTopbar implements OnDestroy {
    items!: MenuItem[];

    readonly layoutService = inject(LayoutService);
    readonly router = inject(Router);
    readonly globalContext = inject(GlobalContextStore);
    readonly sync = inject(SyncStore);

    searchQuery = '';
    turnFilter: 'all' | 'dia' | 'noche' = 'all';

    private readonly tick = signal(0);
    private timer: ReturnType<typeof setInterval> | null = null;

    readonly elapsed = computed(() => {
        this.tick(); // reacciona al avance del contador
        const startedAt = this.sync.startedAt();
        if (!startedAt) return '0:00';
        const total = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        const m = Math.floor(total / 60);
        const s = String(total % 60).padStart(2, '0');
        return `${m}:${s}`;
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
        // Contador de tiempo transcurrido mientras la sincronización está activa.
        // Mantiene vivo también el contador compartido (SyncStore.elapsed) para /operations.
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
            syncClockTick.update((v) => v + 1);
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
