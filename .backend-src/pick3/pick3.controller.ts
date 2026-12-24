import { Controller, Post, Body, Get, Param, Query, Sse } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Pick3Service } from './pick3.service';
import { CreateDrawDto } from './dto/create-draw.dto';
import { ISyncProgressEvent } from './interface/sync-status.interface';

@Controller('pick3')
export class Pick3Controller {
    constructor(private readonly pick3Service: Pick3Service) {}

    @Post('draw')
    async createDraw(@Body() dto: CreateDrawDto) {
        return await this.pick3Service.recordNewDraw(dto);
    }

    /**
     * Sincronización confiable: hace await real y devuelve el resultado
     * SOLO cuando el proceso terminó (antes respondía 'OK TODO...' al instante).
     */
    @Get('get-from-api')
    async getApiValues(@Query('from') from?: string, @Query('to') to?: string, @Query('year') year?: string) {
        return await this.pick3Service.syncFromExternalApi({
            fromDate: from,
            toDate: to,
            year: year ? Number(year) : undefined
        });
    }

    @Post('sync')
    async sync(@Body() body?: { fromDate?: string; toDate?: string }) {
        return await this.pick3Service.syncFromExternalApi({
            fromDate: body?.fromDate,
            toDate: body?.toDate
        });
    }

    /** Estado actual sin coste: < 20ms, ideal al cargar la vista. */
    @Get('sync/status')
    async getSyncStatus() {
        return await this.pick3Service.getSyncStatus();
    }

    /** Server-Sent Events: progreso en vivo para rangos largos. */
    @Sse('sync/stream')
    syncStream(): Observable<ISyncProgressEvent> {
        return this.pick3Service.syncProgress$.pipe(map((event) => ({ type: event.state, data: event }) as any));
    }

    @Get('history/:number')
    async getNumberHistorySummary(@Param('number') number: string) {
        return await this.pick3Service.getNumberHistorySummary(number);
    }

    @Get('consecutive/:first/:second')
    async getConsecutiveSummary(@Param('first') first: string, @Param('second') second: string, @Query('targetDraw') targetDraw?: string) {
        return await this.pick3Service.getConsecutiveNumbersSummary(first, second, targetDraw);
    }

    @Get('consecutive')
    async getConsecutiveSummaryByQuery(@Query('first') first?: string, @Query('second') second?: string, @Query('targetDraw') targetDraw?: string) {
        return await this.pick3Service.getConsecutiveNumbersSummary(first, second, targetDraw);
    }

    @Get('day/:day')
    async getDaySummary(@Param('day') day: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDaySummary(day, draw);
    }

    @Get('day')
    async getDaySummaryByQuery(@Query('day') day?: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDaySummary(day, draw);
    }

    @Get('summary/day/:day')
    async getDaySummaryByPath(@Param('day') day: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDaySummary(day, draw);
    }

    @Get('summary/day')
    async getDaySummaryBySummaryQuery(@Query('day') day?: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDaySummary(day, draw);
    }

    @Get('date-summary')
    async getDateSummary(@Query('mes') mes?: string, @Query('dia') dia?: string, @Query('month') month?: string, @Query('day') day?: string, @Query('draw') draw?: string) {
        const selectedMonth = mes ?? month;
        const selectedDay = dia ?? day;
        return await this.pick3Service.getDateSummary(selectedMonth, selectedDay, draw);
    }

    @Get('summary/date')
    async getDateSummaryAlias(@Query('mes') mes?: string, @Query('dia') dia?: string, @Query('month') month?: string, @Query('day') day?: string, @Query('draw') draw?: string) {
        const selectedMonth = mes ?? month;
        const selectedDay = dia ?? day;
        return await this.pick3Service.getDateSummary(selectedMonth, selectedDay, draw);
    }

    @Get('date/:mes/:dia')
    async getDateSummaryByRoute(@Param('mes') mes: string, @Param('dia') dia: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDateSummary(mes, dia, draw);
    }

    @Get('month/:mes')
    async getMonthSummaryByRoute(@Param('mes') mes: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDateSummary(mes, undefined, draw);
    }

    @Get('day-of-month/:dia')
    async getDayOfMonthSummaryByRoute(@Param('dia') dia: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getDateSummary(undefined, dia, draw);
    }

    @Get('recent-days')
    async getRecentDaysSummary(@Query('days') days?: string, @Query('dias') dias?: string, @Query('draw') draw?: string) {
        const selectedDays = days ?? dias;
        return await this.pick3Service.getRecentDaysSummary(selectedDays, draw);
    }

    @Get('recent-days/:days')
    async getRecentDaysSummaryByRoute(@Param('days') days: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getRecentDaysSummary(days, draw);
    }

    @Get('summary/recent-days')
    async getSummaryRecentDays(@Query('days') days?: string, @Query('dias') dias?: string, @Query('draw') draw?: string) {
        const selectedDays = days ?? dias;
        return await this.pick3Service.getRecentDaysSummary(selectedDays, draw);
    }

    @Get('summary/recent-days/:days')
    async getSummaryRecentDaysByRoute(@Param('days') days: string, @Query('draw') draw?: string) {
        return await this.pick3Service.getRecentDaysSummary(days, draw);
    }

    @Get('summary/recent')
    async getSummaryRecentAlias(@Query('days') days?: string, @Query('dias') dias?: string, @Query('draw') draw?: string) {
        const selectedDays = days ?? dias;
        return await this.pick3Service.getRecentDaysSummary(selectedDays, draw);
    }
}
