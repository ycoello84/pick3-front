import { Component, Renderer2, ViewChild, inject, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { AppTopbar } from './app.topbar';
import { AppSidebar } from './app.sidebar';
import { AppFooter } from './app.footer';
import { LayoutService } from '../service/layout.service';
import { SyncStore } from '../../core/state/sync.store';

@Component({
    selector: 'app-layout',
    standalone: true,
    imports: [CommonModule, AppTopbar, AppSidebar, RouterModule, AppFooter, ToastModule],
    template: `<div class="layout-wrapper" [ngClass]="containerClass">
        <app-topbar></app-topbar>
        <app-sidebar></app-sidebar>
        <div class="layout-main-container">
            <div class="layout-main">
                <router-outlet></router-outlet>
            </div>
            <app-footer></app-footer>
        </div>
        <div class="layout-mask animate-fadein"></div>
        <p-toast key="global" position="top-right" [breakpoints]="{ '991px': { width: '90vw' } }"></p-toast>
    </div> `
})
export class AppLayout {
    overlayMenuOpenSubscription: Subscription;

    menuOutsideClickListener: any;

    @ViewChild(AppSidebar) appSidebar!: AppSidebar;

    @ViewChild(AppTopbar) appTopBar!: AppTopbar;

    constructor(
        public layoutService: LayoutService,
        public renderer: Renderer2,
        public router: Router
    ) {
        const messageService = inject(MessageService);
        const sync = inject(SyncStore);

        // Avisos globales de sincronización: llegan en cualquier pantalla.
        effect(() => {
            const status = sync.status();
            // Algún lote de la fuente externa falló: no se debe presentar como un éxito limpio.
            if ((status === 'success' || status === 'no-changes') && sync.isPartial()) {
                messageService.add({
                    key: 'global-sync',
                    severity: 'warn',
                    summary: 'Actualización parcial',
                    detail: `${sync.newDraws()} tiradas nuevas, pero algunos lotes fallaron: los datos pueden estar incompletos. Vuelve a actualizar.`,
                    life: 9000
                });
                return;
            }
            switch (status) {
                case 'starting':
                    messageService.add({
                        key: 'global-sync',
                        severity: 'info',
                        summary: 'Actualizando',
                        detail: 'Puedes seguir usando la aplicación.',
                        life: 3000
                    });
                    break;
                case 'success': {
                    const latest = sync.latest();
                    const parts: string[] = [`${sync.newDraws()} tiradas nuevas`];
                    if (latest) {
                        const shift = latest.shift === 'NOCHE' ? 'Noche' : 'Día';
                        const date = latest.date ? ` (${shift}, ${latest.date})` : ` (${shift})`;
                        parts.push(`Última: ${latest.number}${date}`);
                    }
                    messageService.add({
                        key: 'global-sync',
                        severity: 'success',
                        summary: 'Actualización completada',
                        detail: parts.join('. '),
                        life: 6000
                    });
                    break;
                }
                case 'no-changes':
                    messageService.add({
                        key: 'global-sync',
                        severity: 'info',
                        summary: 'Actualización',
                        detail: 'No se detectaron tiradas nuevas',
                        life: 5000
                    });
                    break;
                case 'error':
                    messageService.add({
                        key: 'global-sync',
                        severity: 'error',
                        summary: 'No se pudo actualizar',
                        detail: sync.errorMessage() ?? '',
                        life: 8000
                    });
                    break;
            }
        });

        this.overlayMenuOpenSubscription = this.layoutService.overlayOpen$.subscribe(() => {
            if (!this.menuOutsideClickListener) {
                this.menuOutsideClickListener = this.renderer.listen('document', 'click', (event) => {
                    if (this.isOutsideClicked(event)) {
                        this.hideMenu();
                    }
                });
            }

            if (this.layoutService.layoutState().staticMenuMobileActive) {
                this.blockBodyScroll();
            }
        });

        this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
            this.hideMenu();
        });
    }

    isOutsideClicked(event: MouseEvent) {
        const sidebarEl = document.querySelector('.layout-sidebar');
        const topbarEl = document.querySelector('.layout-menu-button');
        const eventTarget = event.target as Node;

        return !(sidebarEl?.isSameNode(eventTarget) || sidebarEl?.contains(eventTarget) || topbarEl?.isSameNode(eventTarget) || topbarEl?.contains(eventTarget));
    }

    hideMenu() {
        this.layoutService.layoutState.update((prev) => ({ ...prev, overlayMenuActive: false, staticMenuMobileActive: false, menuHoverActive: false }));
        if (this.menuOutsideClickListener) {
            this.menuOutsideClickListener();
            this.menuOutsideClickListener = null;
        }
        this.unblockBodyScroll();
    }

    blockBodyScroll(): void {
        if (document.body.classList) {
            document.body.classList.add('blocked-scroll');
        } else {
            document.body.className += ' blocked-scroll';
        }
    }

    unblockBodyScroll(): void {
        if (document.body.classList) {
            document.body.classList.remove('blocked-scroll');
        } else {
            document.body.className = document.body.className.replace(new RegExp('(^|\\b)' + 'blocked-scroll'.split(' ').join('|') + '(\\b|$)', 'gi'), ' ');
        }
    }

    get containerClass() {
        return {
            'layout-overlay': this.layoutService.layoutConfig().menuMode === 'overlay',
            'layout-static': this.layoutService.layoutConfig().menuMode === 'static',
            'layout-static-inactive': this.layoutService.layoutState().staticMenuDesktopInactive && this.layoutService.layoutConfig().menuMode === 'static',
            'layout-overlay-active': this.layoutService.layoutState().overlayMenuActive,
            'layout-mobile-active': this.layoutService.layoutState().staticMenuMobileActive
        };
    }

    ngOnDestroy() {
        if (this.overlayMenuOpenSubscription) {
            this.overlayMenuOpenSubscription.unsubscribe();
        }

        if (this.menuOutsideClickListener) {
            this.menuOutsideClickListener();
        }
    }
}
