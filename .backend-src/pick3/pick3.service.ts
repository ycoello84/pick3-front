import {
  Injectable,
  BadRequestException,
  Logger,
  HttpException,
  HttpStatus,
  ConflictException,
} from '@nestjs/common';
import { Subject } from 'rxjs';
import { DataSource, Repository } from 'typeorm';
import { Pick3Draw } from './entities/pick3-draw.entity';
import { Pick3NumberStat } from './entities/pick3-number-stat.entity';
import { CreateDrawDto } from './dto/create-draw.dto';
import { IPickTirada } from './interface/pick-tirada.interface';
import { firstValueFrom } from 'rxjs';
import { HttpService } from '@nestjs/axios';
import { PickEntity } from './entities/pick.entity';
import { PickHistoryEntity } from './entities/pick-history.entity';
import { format } from 'date-fns';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IDaySummaryResponse,
  INumberRankingItem,
  IDecenaRankingItem,
  IUnidadRankingItem,
  IDaySummaryRecentDraw,
} from './interface/day-summary.interface';
import { IDateSummaryResponse } from './interface/date-summary.interface';
import {
  IRecentDaysSummaryResponse,
  IDecenasBehaviorSummary,
  IUnidadesBehaviorSummary,
  IDigitDetailedBehavior,
  IParitySummary,
  IDoublesSummary,
  IDailyBreakdown,
  IDailyBreakdownDraw,
} from './interface/recent-days-summary.interface';
import {
  ISyncOptions,
  ISyncProgressEvent,
  ISyncExecutionResult,
  ISyncStatusResponse,
  IActiveDecisionContext,
  ISyncDrawSnapshot,
  SyncJobState,
} from './interface/sync-status.interface';

@Injectable()
export class Pick3Service {
  private readonly logger = new Logger(Pick3Service.name);

  /** Mutex anti-concurrencia: protege tb_pick3_history de ingestas simultáneas. */
  private currentSyncState: SyncJobState = 'IDLE';
  private lastSyncProgress: ISyncProgressEvent | null = null;
  private lastSyncResult: ISyncExecutionResult | null = null;
  /** Stream reactivo de progreso para clientes SSE. */
  readonly syncProgress$ = new Subject<ISyncProgressEvent>();

  constructor(
    private readonly dataSource: DataSource,
    private httpService: HttpService,
    @InjectRepository(PickEntity)
    private pick3Repository: Repository<PickEntity>,
    @InjectRepository(PickHistoryEntity)
    private historyRepository: Repository<PickHistoryEntity>,
  ) {}

  async recordNewDraw(dto: CreateDrawDto): Promise<Pick3Draw> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const previousDraw = await queryRunner.manager.findOne(Pick3Draw, {
        where: {},
        order: { drawDate: 'DESC', createdAt: 'DESC' },
      });

      const newDraw = queryRunner.manager.create(Pick3Draw, dto);
      const savedDraw = await queryRunner.manager.save(newDraw);

      await this.updateStats(
        queryRunner,
        savedDraw.number,
        previousDraw?.number || null,
      );

      await queryRunner.commitTransaction();
      return savedDraw;
    } catch (error: unknown) {
      await queryRunner.rollbackTransaction();
      if (
        error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new BadRequestException(
          'El sorteo para esa fecha y turno ya está registrado.',
        );
      }
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private async updateStats(
    queryRunner: any,
    drawnNumber: string,
    previousNumber: string | null,
  ) {
    await queryRunner.manager
      .createQueryBuilder()
      .update(Pick3NumberStat)
      .set({ drawsSinceLastSeen: () => '"drawsSinceLastSeen" + 1' })
      .where('number != :drawnNumber', { drawnNumber })
      .execute();

    let drawnStat = await queryRunner.manager.findOne(Pick3NumberStat, {
      where: { number: drawnNumber },
    });

    if (!drawnStat) {
      drawnStat = queryRunner.manager.create(Pick3NumberStat, {
        number: drawnNumber,
        drawsSinceLastSeen: 0,
        totalOccurrences: 1,
        precededBy: previousNumber,
      });
    } else {
      drawnStat.drawsSinceLastSeen = 0;
      drawnStat.totalOccurrences += 1;
      drawnStat.precededBy = previousNumber;
    }

    await queryRunner.manager.save(drawnStat);
  }

  async fetchData(year: number): Promise<IPickTirada[]> {
    // Retrocompatible: usa el rango histórico tradicional del año dado.
    // Llena la ventana 01-nov -> 31-dic del año y el flag de cierre.
    const fromDate = new Date(`${year}-11-01T00:00:00`);
    const flag = new Date(`${year + 1}-01-01T00:00:00`);
    const result = await this.fetchDataByDateRange(fromDate, flag);
    return result.draws;
  }

  /**
   * Motor de descarga parametrizable en lotes de 5 días.
   * Devuelve las tiradas únicas ordenadas ASC y un conteo de lotes solicitados/fallidos.
   */
  async fetchDataByDateRange(
    fromDate: Date,
    toDateLimit: Date,
    onBatchProgress?: (
      info: { currentBatch: number; totalBatches: number; fetched: number },
    ) => void,
  ): Promise<{
    draws: IPickTirada[];
    batchesRequested: number;
    batchesFailed: number;
  }> {
    let cursor = new Date(fromDate);
    const limit = new Date(toDateLimit);
    let allData: any[] = [];
    let batchesRequested = 0;
    let batchesFailed = 0;
    let batchesEstimate = Math.max(
      1,
      Math.ceil((limit.getTime() - cursor.getTime()) / (5 * 24 * 3600 * 1000)),
    );

    while (cursor < limit) {
      const windowEnd = new Date(cursor);
      windowEnd.setDate(windowEnd.getDate() + 5);
      const windowEndCapped =
        windowEnd > limit ? new Date(limit) : new Date(windowEnd);

      const formattedStartDate = cursor.toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
      });
      const formattedEndDate = windowEndCapped.toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
      });

      const url = `https://api.bolitacuba.com/api/bolita_cuba/tiradas?os=web&currentPage=1&sort=DESC&find=&draw=&day=&datefrom=${formattedStartDate}&dateto=${formattedEndDate}&limit=12`;

      batchesRequested++;
      try {
        const response = await firstValueFrom(this.httpService.get(url));
        allData = allData.concat(response.data.result);
      } catch (error: unknown) {
        batchesFailed++;
        this.logger.error(
          `Error consultando la fecha ${formattedStartDate} - ${formattedEndDate}:`,
          (error as Error).message,
        );
      }

      onBatchProgress?.({
        currentBatch: batchesRequested,
        totalBatches: batchesEstimate,
        fetched: allData.length,
      });

      // Rate-limit: solo entre llamadas HTTP externas, nunca hacia la BD local.
      await new Promise((resolve) => setTimeout(resolve, 1500));

      cursor = windowEndCapped;
      cursor.setDate(cursor.getDate() + 1);
    }

    allData.sort((a, b) => {
      const timeA = this.getTiradaTimestamp(a);
      const timeB = this.getTiradaTimestamp(b);
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      const isDiaA = (a.draw || '').trim().toLowerCase().startsWith('dia');
      const isDiaB = (b.draw || '').trim().toLowerCase().startsWith('dia');
      if (isDiaA && !isDiaB) return -1;
      if (!isDiaA && isDiaB) return 1;
      return 0;
    });

    const seen = new Set<string>();
    const uniqueData: IPickTirada[] = [];

    for (const item of allData) {
      const dateStr = format(this.parseTiradaDate(item.fecha), 'yyyy-MM-dd');
      const drawNorm = (item.draw || '').trim().toLowerCase();
      const isDia = drawNorm.startsWith('dia') || drawNorm.startsWith('día');
      const normalizedDraw = isDia ? 'dia' : 'noche';
      const key = `${dateStr}_${normalizedDraw}`;

      if (!seen.has(key)) {
        seen.add(key);
        uniqueData.push(item);
      }
    }

    return { draws: uniqueData, batchesRequested, batchesFailed };
  }

  /**
   * Sincronización confiable: devuelve resultados SOLO cuando terminó de verdad.
   * - Mutex anti-concurrencia (lanza 409 si ya hay una ingesta en curso).
   * - Rango incremental inteligente: última tirada - 1 día -> hoy.
   * - addTirada sin retardos artificiales para registros existentes.
   * - Emite progreso por Subject para clientes SSE.
   */
  async syncFromExternalApi(
    options?: ISyncOptions,
  ): Promise<ISyncExecutionResult> {
    if (this.currentSyncState === 'RUNNING') {
      throw new ConflictException(
        'Ya existe una sincronización en curso.',
      );
    }

    const startedAt = new Date();
    const syncId = `${startedAt.getTime()}-${Math.random().toString(36).slice(2, 8)}`;
    this.currentSyncState = 'RUNNING';

    const errors: string[] = [];
    let insertedNew = 0;
    let skippedExisting = 0;

    try {
      let fromDate: Date;
      let toDate: Date;
      const mode: ISyncExecutionResult['mode'] =
        options?.fromDate || options?.toDate ? 'CUSTOM_RANGE' : 'INCREMENTAL';

      if (options?.fromDate) {
        fromDate = this.parseTiradaDate(options.fromDate);
      } else {
        // Incremental: última tirada guardada menos 1 día (cubre el turno
        // Noche pendiente del último día registrado) hasta hoy.
        const latest = await this.pick3Repository.findOne({
          order: { fechaExacta: 'DESC', id: 'DESC' },
        });
        if (latest) {
          fromDate = new Date(
            this.parseTiradaDate(latest.fechaExacta || latest.fecha),
          );
          fromDate.setDate(fromDate.getDate() - 1);
        } else {
          fromDate = new Date(`${new Date().getFullYear()}-01-01T00:00:00`);
        }
      }

      toDate = options?.toDate
        ? this.parseTiradaDate(options.toDate)
        : new Date();
      // toDate inclusive: fin del día local.
      toDate.setHours(23, 59, 59, 999);
      if (fromDate > toDate) {
        fromDate = new Date(toDate);
        fromDate.setDate(fromDate.getDate() - 1);
      }

      const rangeInfo = {
        fromDate: format(fromDate, 'yyyy-MM-dd'),
        toDate: format(toDate, 'yyyy-MM-dd'),
      };

      this.emitProgress({
        state: 'RUNNING',
        percentage: 0,
        message: 'Sincronización iniciada',
        currentBatch: 0,
        totalBatches: 0,
        insertedNew,
        skippedExisting,
      });

      const { draws, batchesRequested, batchesFailed } =
        await this.fetchDataByDateRange(fromDate, toDate, (info) => {
          this.emitProgress({
            state: 'RUNNING',
            percentage: Math.min(
              95,
              Math.round((info.currentBatch / Math.max(1, info.totalBatches)) * 80),
            ),
            message: `Lote ${info.currentBatch}/${info.totalBatches} consultado`,
            currentBatch: info.currentBatch,
            totalBatches: info.totalBatches,
            insertedNew,
            skippedExisting,
          });
        });

      // Inserción ordenada ASC, sin espera alguna para registros existentes.
      for (const tirada of draws) {
        const outcome = await this.addTirada(tirada);
        if (outcome === 'INSERTED') {
          insertedNew++;
        } else {
          skippedExisting++;
        }
      }

      const decisionContext = await this.buildDecisionContext();
      const finishedAt = new Date();
      const state: SyncJobState = batchesFailed > 0 ? 'PARTIAL' : 'COMPLETED';

      const result: ISyncExecutionResult = {
        syncId,
        state,
        mode,
        startedAt: startedAt.toISOString(),
        finishedAt: finishedAt.toISOString(),
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        range: rangeInfo,
        metrics: {
          batchesRequested,
          batchesFailed,
          fetchedFromApi: draws.length,
          uniqueEvaluated: draws.length,
          insertedNew,
          skippedExisting,
        },
        errors,
        decisionContext,
      };

      this.lastSyncResult = result;
      this.emitProgress({
        state,
        percentage: 100,
        message:
          insertedNew > 0
            ? `Sincronización completada: ${insertedNew} sorteos nuevos`
            : 'Sincronización completada: sin sorteos nuevos',
        currentBatch: batchesRequested,
        totalBatches: batchesRequested,
        insertedNew,
        skippedExisting,
        result,
      });

      return result;
    } catch (error: unknown) {
      const finishedAt = new Date();
      this.lastSyncResult = {
        syncId,
        state: 'FAILED',
        mode: options?.fromDate ? 'CUSTOM_RANGE' : 'INCREMENTAL',
        startedAt: startedAt.toISOString(),
        finishedAt: finishedAt.toISOString(),
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        range: { fromDate: '', toDate: '' },
        metrics: {
          batchesRequested: 0,
          batchesFailed: 1,
          fetchedFromApi: 0,
          uniqueEvaluated: 0,
          insertedNew,
          skippedExisting,
        },
        errors: [(error as Error).message ?? 'Error desconocido'],
        decisionContext: await this.buildDecisionContext(),
      };
      this.emitProgress({
        state: 'FAILED',
        percentage: 100,
        message: `Sincronización fallida: ${(error as Error).message}`,
        currentBatch: 0,
        totalBatches: 0,
        insertedNew,
        skippedExisting,
        result: this.lastSyncResult,
      });
      throw error;
    } finally {
      this.currentSyncState = 'IDLE';
    }
  }

  /** Estado para el frontend al cargar la vista (< 20ms). */
  async getSyncStatus(): Promise<ISyncStatusResponse> {
    const decisionContext = await this.buildDecisionContext();
    return {
      state:
        this.currentSyncState === 'RUNNING' ? 'RUNNING' : 'IDLE',
      progress: this.lastSyncProgress,
      lastResult: this.lastSyncResult,
      decisionContext,
    };
  }

  /**
   * Contexto de decisión: las 2 últimas tiradas reales, si son estrictamente
   * consecutivas y cuál es el próximo turno a decidir (D3).
   */
  async buildDecisionContext(): Promise<IActiveDecisionContext> {
    const unique = await this.getSortedUniqueDraws();
    const latest = unique[unique.length - 1] ?? null;
    const penultimate =
      unique.length >= 2 ? unique[unique.length - 2] : null;

    const areStrictlyConsecutive =
      !!penultimate && !!latest
        ? this.areConsecutiveDraws(penultimate, latest)
        : false;

    let expectedNextTurn: IActiveDecisionContext['expectedNextTurn'] = null;
    if (latest) {
      const latestDate = this.parseTiradaDate(latest.fechaExacta || latest.fecha);
      const norm = (latest.draw || '').trim().toLowerCase();
      const isNoche = norm.startsWith('noche');
      const expected = new Date(latestDate);
      if (isNoche) {
        expected.setDate(expected.getDate() + 1);
        expectedNextTurn = { expectedDate: format(expected, 'yyyy-MM-dd'), expectedDraw: 'Dia' };
      } else {
        expectedNextTurn = { expectedDate: format(latestDate, 'yyyy-MM-dd'), expectedDraw: 'Noche' };
      }
    }

    return {
      penultimateDraw: penultimate ? this.toDrawSnapshot(penultimate) : null,
      latestDraw: latest ? this.toDrawSnapshot(latest) : null,
      areStrictlyConsecutive,
      expectedNextTurn,
    };
  }

  private toDrawSnapshot(draw: PickEntity): ISyncDrawSnapshot {
    const digits = this.getDrawDigits(draw);
    const norm = (draw.draw || '').trim().toLowerCase();
    return {
      id: draw.id,
      fecha: this.extractDrawDateString(draw),
      dia: draw.dia,
      draw: norm.startsWith('noche') ? 'Noche' : 'Dia',
      fijo: draw.fijo,
      number2Digits: digits.number2Digits,
      decena: digits.decena,
      unidad: digits.unidad,
    };
  }

  private emitProgress(event: ISyncProgressEvent): void {
    this.lastSyncProgress = event;
    this.syncProgress$.next(event);
  }

  async addTirada(tirada: IPickTirada): Promise<'INSERTED' | 'SKIPPED'> {
    const item = new PickEntity();
    item._id = tirada._id;
    item.tstamp = tirada.tstamp;
    item.dia = tirada.dia;

    // 1. Asegurar que 'fecha' sea un objeto Date válido para format
    const fechaObj = new Date(tirada.fecha);

    // 2. Corregir tokens: 'dd' para día del mes y 'yyyy' para año
    const fechaFormateada = format(fechaObj, 'MM/dd/yyyy hh:mm a');

    item.fecha = new Date(fechaFormateada);
    item.fechaExacta = new Date(fechaFormateada);

    item.fijo = tirada.fijo;
    console.log('FIJO: ', tirada.dia, '-', tirada.fijo);

    const { centena, decena, unidad } = this.extractDigits(tirada.fijo);
    item.centena = parseInt(centena, 10);
    item.decena = parseInt(decena, 10);
    item.unidad = parseInt(unidad, 10);

    item.suma = tirada.suma;
    item.corrido = tirada.corrido;
    item.corrido1 = tirada.corrido1;
    item.corrido2 = tirada.corrido2;
    item.fireball = tirada.fireball ?? '';
    item.draw = tirada.draw;
    item.idPick = tirada.id;

    item.createAt = tirada.createAt ?? fechaFormateada;

    const elementoExistente = await this.pick3Repository.findOne({
      where: { _id: item._id },
    });

    // Seguridad adicional: clave lógica fechaExacta + turno, aunque el _id sea
    // distinto (re-descargas o reintentos). Comparación por rango de fecha.
    const logicalKeyExists = elementoExistente
      ? false
      : await this.pick3Repository
          .find({ where: { fechaExacta: item.fechaExacta } })
          .then((rows) =>
            rows.some(
              (row) =>
                (row.draw || '')
                  .trim()
                  .toLowerCase()
                  .startsWith('dia') ===
                (item.draw || '').trim().toLowerCase().startsWith('dia'),
            ),
          );

    if (!elementoExistente && !logicalKeyExists) {
      await this.pick3Repository.save(item);
      await this.makeHistory(tirada);
      return 'INSERTED';
    }

    return 'SKIPPED';
  }

  private extractDigits(fijo: string | undefined | null): {
    centena: string;
    decena: string;
    unidad: string;
    number2Digits: string;
  } {
    const cleanFijo = (fijo ?? '').trim();
    const padded = cleanFijo.padStart(3, '0');
    const len = padded.length;
    const centena = padded[len - 3];
    const decena = padded[len - 2];
    const unidad = padded[len - 1];
    const number2Digits = `${decena}${unidad}`;
    return { centena, decena, unidad, number2Digits };
  }

  private parseTiradaDate(fecha: string | Date): Date {
    if (fecha instanceof Date) {
      return new Date(fecha.getTime());
    }
    if (typeof fecha === 'string') {
      const matchSlash = fecha.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (matchSlash) {
        const [_, month, day, year] = matchSlash;
        const d = new Date(fecha);
        if (!isNaN(d.getTime())) return d;
        return new Date(Number(year), Number(month) - 1, Number(day), 12, 0, 0);
      }
      const matchDash = fecha.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (matchDash) {
        const [_, year, month, day] = matchDash;
        return new Date(Number(year), Number(month) - 1, Number(day), 12, 0, 0);
      }
    }
    return new Date(fecha);
  }

  private getTiradaTimestamp(item: IPickTirada): number {
    if (item.tstamp) {
      const ts = Number(item.tstamp);
      if (!isNaN(ts) && ts > 0) {
        return ts > 1e11 ? ts : ts * 1000;
      }
    }
    const parsed = this.parseTiradaDate(item.fecha);
    const time = parsed.getTime();
    return isNaN(time) ? 0 : time;
  }

  private async getOrCreateHistoryRecord(
    num2Digits: string,
  ): Promise<PickHistoryEntity> {
    let record = await this.historyRepository.findOne({
      where: { number: num2Digits },
    });

    if (!record) {
      const newEntity = this.historyRepository.create({
        number: num2Digits,
        countNumberNext: {},
        countNumberBefore: {},
        countDecenaNext: {},
        countDecenaBefore: {},
        countUnidadNext: {},
        countUnidadBefore: {},
        lastNumber: null,
        beforeNumber: null,
        lastDate: null,
      });

      try {
        record = await this.historyRepository.save(newEntity);
      } catch (error) {
        record = await this.historyRepository.findOne({
          where: { number: num2Digits },
        });
      }
    }

    if (record) {
      record.countNumberNext = record.countNumberNext || {};
      record.countNumberBefore = record.countNumberBefore || {};
      record.countDecenaNext = record.countDecenaNext || {};
      record.countDecenaBefore = record.countDecenaBefore || {};
      record.countUnidadNext = record.countUnidadNext || {};
      record.countUnidadBefore = record.countUnidadBefore || {};
    }

    return record!;
  }

  async makeHistory(tirada: IPickTirada): Promise<PickHistoryEntity> {
    const {
      decena: decCurrent,
      unidad: uniCurrent,
      number2Digits: numCurrent2Digits,
    } = this.extractDigits(tirada.fijo);

    const historyRecord =
      await this.getOrCreateHistoryRecord(numCurrent2Digits);

    const tiradaFecha = this.parseTiradaDate(tirada.fecha);
    const targetDate = new Date(tiradaFecha);
    let targetDraw = '';

    const drawNormalized = (tirada.draw || '').trim().toUpperCase();
    const isDia = drawNormalized === 'DIA' || drawNormalized === 'DÍA';
    const isNoche = drawNormalized === 'NOCHE';

    if (isDia) {
      // Si el DRAW es 'DIA', se busca como anterior la fecha precedente con DRAW 'NOCHE'
      targetDate.setDate(targetDate.getDate() - 1);
      targetDraw = 'Noche';
    } else if (isNoche) {
      // Si el DRAW es 'NOCHE', se busca en esa misma fecha el DRAW 'DIA'
      targetDraw = 'Dia';
    }

    if (targetDraw) {
      const targetDateStr = format(targetDate, 'yyyy-MM-dd');
      let query = this.pick3Repository
        .createQueryBuilder('pick')
        .where('DATE(pick.fechaExacta) = :targetDate', {
          targetDate: targetDateStr,
        });

      if (targetDraw === 'Dia') {
        query = query.andWhere(
          '(LOWER(pick.draw) = :dia OR LOWER(pick.draw) = :diaAcc)',
          { dia: 'dia', diaAcc: 'día' },
        );
      } else {
        query = query.andWhere('LOWER(pick.draw) = :noche', { noche: 'noche' });
      }

      const tiradaBefore = await query
        .orderBy('pick.fechaExacta', 'DESC')
        .addOrderBy('pick.id', 'DESC')
        .getOne();

      if (tiradaBefore && tiradaBefore.fijo) {
        const {
          decena: decBefore,
          unidad: uniBefore,
          number2Digits: numBefore,
        } = this.extractDigits(tiradaBefore.fijo);

        if (numBefore === numCurrent2Digits) {
          // Si el número anterior y el actual son idénticos (ej. '63' seguido de '63')
          historyRecord.countNumberNext = {
            ...(historyRecord.countNumberNext || {}),
            [numCurrent2Digits]:
              (historyRecord.countNumberNext?.[numCurrent2Digits] || 0) + 1,
          };
          historyRecord.countDecenaNext = {
            ...(historyRecord.countDecenaNext || {}),
            [decCurrent]:
              (historyRecord.countDecenaNext?.[decCurrent] || 0) + 1,
          };
          historyRecord.countUnidadNext = {
            ...(historyRecord.countUnidadNext || {}),
            [uniCurrent]:
              (historyRecord.countUnidadNext?.[uniCurrent] || 0) + 1,
          };
          historyRecord.lastNumber = parseInt(numCurrent2Digits, 10);

          historyRecord.countNumberBefore = {
            ...(historyRecord.countNumberBefore || {}),
            [numBefore]:
              (historyRecord.countNumberBefore?.[numBefore] || 0) + 1,
          };
          historyRecord.countDecenaBefore = {
            ...(historyRecord.countDecenaBefore || {}),
            [decBefore]:
              (historyRecord.countDecenaBefore?.[decBefore] || 0) + 1,
          };
          historyRecord.countUnidadBefore = {
            ...(historyRecord.countUnidadBefore || {}),
            [uniBefore]:
              (historyRecord.countUnidadBefore?.[uniBefore] || 0) + 1,
          };
          historyRecord.beforeNumber = parseInt(numBefore, 10);
        } else {
          // 1. Actualizar el registro del número anterior (Next)
          const historyBeforeRecord =
            await this.getOrCreateHistoryRecord(numBefore);

          historyBeforeRecord.countNumberNext = {
            ...(historyBeforeRecord.countNumberNext || {}),
            [numCurrent2Digits]:
              (historyBeforeRecord.countNumberNext?.[numCurrent2Digits] || 0) +
              1,
          };
          historyBeforeRecord.countDecenaNext = {
            ...(historyBeforeRecord.countDecenaNext || {}),
            [decCurrent]:
              (historyBeforeRecord.countDecenaNext?.[decCurrent] || 0) + 1,
          };
          historyBeforeRecord.countUnidadNext = {
            ...(historyBeforeRecord.countUnidadNext || {}),
            [uniCurrent]:
              (historyBeforeRecord.countUnidadNext?.[uniCurrent] || 0) + 1,
          };
          historyBeforeRecord.lastNumber = parseInt(numCurrent2Digits, 10);

          await this.historyRepository.save(historyBeforeRecord);

          // 2. Actualizar el registro del número actual (Before)
          historyRecord.countNumberBefore = {
            ...(historyRecord.countNumberBefore || {}),
            [numBefore]:
              (historyRecord.countNumberBefore?.[numBefore] || 0) + 1,
          };
          historyRecord.countDecenaBefore = {
            ...(historyRecord.countDecenaBefore || {}),
            [decBefore]:
              (historyRecord.countDecenaBefore?.[decBefore] || 0) + 1,
          };
          historyRecord.countUnidadBefore = {
            ...(historyRecord.countUnidadBefore || {}),
            [uniBefore]:
              (historyRecord.countUnidadBefore?.[uniBefore] || 0) + 1,
          };
          historyRecord.beforeNumber = parseInt(numBefore, 10);
        }
      }
    }

    historyRecord.lastDate = tiradaFecha;
    const savedHistory = await this.historyRepository.save(historyRecord);
    return savedHistory;
  }

  private formatRankings(recordMap: Record<string, number> = {}): {
    totalTransitions: number;
    mostFrequent: { value: string; count: number; percentage: number } | null;
    rankings: Array<{ value: string; count: number; percentage: number }>;
  } {
    const entries = Object.entries(recordMap || {});
    const total = entries.reduce((acc, [, count]) => acc + count, 0);
    const sorted = entries
      .map(([key, count]) => ({
        value: key,
        count,
        percentage: total > 0 ? Number(((count / total) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.value.localeCompare(b.value, undefined, { numeric: true });
      });

    return {
      totalTransitions: total,
      mostFrequent: sorted.length > 0 ? sorted[0] : null,
      rankings: sorted,
    };
  }

  private areConsecutiveDraws(d1: PickEntity, d2: PickEntity): boolean {
    const norm1 = (d1.draw || '').trim().toLowerCase();
    const norm2 = (d2.draw || '').trim().toLowerCase();

    const isDia1 = norm1.startsWith('dia') || norm1.startsWith('día');
    const isNoche1 = norm1.startsWith('noche');

    const isDia2 = norm2.startsWith('dia') || norm2.startsWith('día');
    const isNoche2 = norm2.startsWith('noche');

    const date1 = this.parseTiradaDate(d1.fechaExacta || d1.fecha);
    const date2 = this.parseTiradaDate(d2.fechaExacta || d2.fecha);

    if (isNaN(date1.getTime()) || isNaN(date2.getTime())) {
      return false;
    }

    const d1Mid = new Date(
      date1.getFullYear(),
      date1.getMonth(),
      date1.getDate(),
    );
    const d2Mid = new Date(
      date2.getFullYear(),
      date2.getMonth(),
      date2.getDate(),
    );
    const diffDays = Math.round(
      (d2Mid.getTime() - d1Mid.getTime()) / (1000 * 60 * 60 * 24),
    );

    // Caso 1: d1 es Dia y d2 es Noche del mismo día
    if (isDia1 && isNoche2 && diffDays === 0) {
      return true;
    }

    // Caso 2: d1 es Noche y d2 es Dia del día siguiente
    if (isNoche1 && isDia2 && diffDays === 1) {
      return true;
    }

    return false;
  }

  private getDrawDigits(draw: PickEntity): {
    number2Digits: string;
    decena: number;
    unidad: number;
    centena: number;
  } {
    if (
      draw.decena !== undefined &&
      draw.decena !== null &&
      !isNaN(Number(draw.decena)) &&
      draw.unidad !== undefined &&
      draw.unidad !== null &&
      !isNaN(Number(draw.unidad))
    ) {
      const dec = Number(draw.decena);
      const uni = Number(draw.unidad);
      const cen =
        draw.centena !== undefined &&
        draw.centena !== null &&
        !isNaN(Number(draw.centena))
          ? Number(draw.centena)
          : 0;
      return {
        number2Digits: `${dec}${uni}`,
        decena: dec,
        unidad: uni,
        centena: cen,
      };
    }
    const extracted = this.extractDigits(draw.fijo);
    return {
      number2Digits: extracted.number2Digits,
      decena: parseInt(extracted.decena, 10),
      unidad: parseInt(extracted.unidad, 10),
      centena: parseInt(extracted.centena, 10),
    };
  }

  async getNumberHistorySummary(inputNumber: string): Promise<any> {
    const clean = (inputNumber ?? '').trim();
    if (!clean || !/^\d+$/.test(clean)) {
      throw new BadRequestException(
        'El número proporcionado debe ser numérico.',
      );
    }

    // Normalizar a 2 dígitos (decena + unidad)
    const targetNumber =
      clean.length > 2 ? clean.slice(-2) : clean.padStart(2, '0');
    const dec = parseInt(targetNumber[0], 10);
    const uni = parseInt(targetNumber[1], 10);

    const historyRecord = await this.historyRepository.findOne({
      where: { number: targetNumber },
    });

    // Consultar apariciones en tb_pick
    const [recentPicks, totalPicks] = await this.pick3Repository.findAndCount({
      where: { decena: dec, unidad: uni },
      order: { fechaExacta: 'DESC', id: 'DESC' },
      take: 10,
    });

    const nextNumbers = this.formatRankings(historyRecord?.countNumberNext);
    const nextDecenas = this.formatRankings(historyRecord?.countDecenaNext);
    const nextUnidades = this.formatRankings(historyRecord?.countUnidadNext);

    const beforeNumbers = this.formatRankings(historyRecord?.countNumberBefore);
    const beforeDecenas = this.formatRankings(historyRecord?.countDecenaBefore);
    const beforeUnidades = this.formatRankings(
      historyRecord?.countUnidadBefore,
    );

    if (historyRecord?.beforeNumber != null) {
      historyRecord.beforeNumber =
        historyRecord?.beforeNumber == 0 ? 100 : historyRecord?.beforeNumber;
    }

    return {
      queriedInput: inputNumber,
      number: targetNumber,
      decena: dec,
      unidad: uni,
      totalOccurrences: totalPicks,
      lastDate:
        historyRecord?.lastDate ??
        (recentPicks[0]?.fechaExacta || recentPicks[0]?.fecha || null),
      lastNumber: historyRecord?.lastNumber ?? null,
      beforeNumber: historyRecord?.beforeNumber ?? null,
      nextSummary: {
        totalTransitions: nextNumbers.totalTransitions,
        mostFrequentNumber: nextNumbers.mostFrequent,
        mostFrequentDecena: nextDecenas.mostFrequent,
        mostFrequentUnidad: nextUnidades.mostFrequent,
        topNumbers: nextNumbers.rankings.slice(0, 10),
        topDecenas: nextDecenas.rankings,
        topUnidades: nextUnidades.rankings,
        allCounts: historyRecord?.countNumberNext ?? {},
      },
      beforeSummary: {
        totalTransitions: beforeNumbers.totalTransitions,
        mostFrequentNumber: beforeNumbers.mostFrequent,
        mostFrequentDecena: beforeDecenas.mostFrequent,
        mostFrequentUnidad: beforeUnidades.mostFrequent,
        topNumbers: beforeNumbers.rankings.slice(0, 10),
        topDecenas: beforeDecenas.rankings,
        topUnidades: beforeUnidades.rankings,
        allCounts: historyRecord?.countNumberBefore ?? {},
      },
      recentDraws: recentPicks.map((p) => ({
        id: p.id,
        _id: p._id,
        fecha: p.fechaExacta || p.fecha,
        dia: p.dia,
        draw: p.draw,
        fijo: p.fijo,
        centena: p.centena,
        decena: p.decena,
        unidad: p.unidad,
        corrido: p.corrido,
      })),
    };
  }

  async getConsecutiveNumbersSummary(
    input1?: string,
    input2?: string,
    targetDrawInput?: string,
  ): Promise<any> {
    const clean1 = (input1 ?? '').trim();
    const clean2 = (input2 ?? '').trim();

    if (!clean1 || !clean2) {
      throw new BadRequestException(
        'Se requieren dos números para la consulta (first y second).',
      );
    }

    if (!/^\d+$/.test(clean1) || !/^\d+$/.test(clean2)) {
      throw new BadRequestException(
        'Ambos números proporcionados deben ser numéricos.',
      );
    }

    // Filtro opcional de turno del 3er sorteo (D3): all | dia | noche.
    const targetDrawNorm = (targetDrawInput ?? '').trim().toLowerCase();
    if (targetDrawNorm && !['all', 'dia', 'día', 'noche'].includes(targetDrawNorm)) {
      throw new BadRequestException(
        "targetDraw debe ser 'all', 'dia' o 'noche'.",
      );
    }
    const targetDrawFilter = targetDrawNorm === 'noche' ? 'noche' : targetDrawNorm.startsWith('dia') ? 'dia' : 'all';

    const targetFirstNumber =
      clean1.length > 2 ? clean1.slice(-2) : clean1.padStart(2, '0');
    const targetSecondNumber =
      clean2.length > 2 ? clean2.slice(-2) : clean2.padStart(2, '0');

    const targetFirstDecena = parseInt(targetFirstNumber[0], 10);
    const targetFirstUnidad = parseInt(targetFirstNumber[1], 10);

    const targetSecondDecena = parseInt(targetSecondNumber[0], 10);
    const targetSecondUnidad = parseInt(targetSecondNumber[1], 10);

    const uniqueDraws = await this.getSortedUniqueDraws();

    const numberOccurrences: any[] = [];
    const nextNumbersMap: Record<string, number> = {};
    const nextDecenasMap: Record<string, number> = {};
    const nextUnidadesMap: Record<string, number> = {};

    const decenaOccurrences: any[] = [];
    const decenaNextDecenasMap: Record<string, number> = {};
    const decenaNextUnidadesMap: Record<string, number> = {};
    const decenaNextNumbersMap: Record<string, number> = {};

    const unidadOccurrences: any[] = [];
    const unidadNextUnidadesMap: Record<string, number> = {};
    const unidadNextDecenasMap: Record<string, number> = {};
    const unidadNextNumbersMap: Record<string, number> = {};

    for (let i = 0; i < uniqueDraws.length - 1; i++) {
      const draw1 = uniqueDraws[i];
      const draw2 = uniqueDraws[i + 1];

      if (!this.areConsecutiveDraws(draw1, draw2)) {
        continue;
      }

      let draw3: PickEntity | null = null;
      if (i + 2 < uniqueDraws.length) {
        const candidate3 = uniqueDraws[i + 2];
        if (this.areConsecutiveDraws(draw2, candidate3)) {
          // Filtro de turno del 3er sorteo, cuando está activo.
          const norm3 = (candidate3.draw || '').trim().toLowerCase();
          const isNoche3 = norm3.startsWith('noche');
          const matchesTurn =
            targetDrawFilter === 'all' ||
            (targetDrawFilter === 'noche' && isNoche3) ||
            (targetDrawFilter === 'dia' && !isNoche3);
          if (matchesTurn) {
            draw3 = candidate3;
          }
        }
      }

      const d1Digits = this.getDrawDigits(draw1);
      const d2Digits = this.getDrawDigits(draw2);
      const d3Digits = draw3 ? this.getDrawDigits(draw3) : null;

      const baseOccurrence = {
        firstDraw: {
          id: draw1.id,
          fecha: draw1.fechaExacta || draw1.fecha,
          dia: draw1.dia,
          draw: draw1.draw,
          fijo: draw1.fijo,
          number2Digits: d1Digits.number2Digits,
          centena: d1Digits.centena,
          decena: d1Digits.decena,
          unidad: d1Digits.unidad,
        },
        secondDraw: {
          id: draw2.id,
          fecha: draw2.fechaExacta || draw2.fecha,
          dia: draw2.dia,
          draw: draw2.draw,
          fijo: draw2.fijo,
          number2Digits: d2Digits.number2Digits,
          centena: d2Digits.centena,
          decena: d2Digits.decena,
          unidad: d2Digits.unidad,
        },
        nextDraw:
          draw3 && d3Digits
            ? {
                id: draw3.id,
                fecha: draw3.fechaExacta || draw3.fecha,
                dia: draw3.dia,
                draw: draw3.draw,
                fijo: draw3.fijo,
                number2Digits: d3Digits.number2Digits,
                centena: d3Digits.centena,
                decena: d3Digits.decena,
                unidad: d3Digits.unidad,
              }
            : null,
      };

      // 1. Números exactos consecutivos (ej. 98 -> 68)
      if (
        d1Digits.number2Digits === targetFirstNumber &&
        d2Digits.number2Digits === targetSecondNumber
      ) {
        numberOccurrences.push(baseOccurrence);
        if (d3Digits) {
          nextNumbersMap[d3Digits.number2Digits] =
            (nextNumbersMap[d3Digits.number2Digits] || 0) + 1;
          nextDecenasMap[d3Digits.decena.toString()] =
            (nextDecenasMap[d3Digits.decena.toString()] || 0) + 1;
          nextUnidadesMap[d3Digits.unidad.toString()] =
            (nextUnidadesMap[d3Digits.unidad.toString()] || 0) + 1;
        }
      }

      // 2. Decenas consecutivas (ej. 9 -> 6)
      if (
        d1Digits.decena === targetFirstDecena &&
        d2Digits.decena === targetSecondDecena
      ) {
        decenaOccurrences.push(baseOccurrence);
        if (d3Digits) {
          decenaNextDecenasMap[d3Digits.decena.toString()] =
            (decenaNextDecenasMap[d3Digits.decena.toString()] || 0) + 1;
          decenaNextUnidadesMap[d3Digits.unidad.toString()] =
            (decenaNextUnidadesMap[d3Digits.unidad.toString()] || 0) + 1;
          decenaNextNumbersMap[d3Digits.number2Digits] =
            (decenaNextNumbersMap[d3Digits.number2Digits] || 0) + 1;
        }
      }

      // 3. Unidades consecutivas (ej. 8 -> 8)
      if (
        d1Digits.unidad === targetFirstUnidad &&
        d2Digits.unidad === targetSecondUnidad
      ) {
        unidadOccurrences.push(baseOccurrence);
        if (d3Digits) {
          unidadNextUnidadesMap[d3Digits.unidad.toString()] =
            (unidadNextUnidadesMap[d3Digits.unidad.toString()] || 0) + 1;
          unidadNextDecenasMap[d3Digits.decena.toString()] =
            (unidadNextDecenasMap[d3Digits.decena.toString()] || 0) + 1;
          unidadNextNumbersMap[d3Digits.number2Digits] =
            (unidadNextNumbersMap[d3Digits.number2Digits] || 0) + 1;
        }
      }
    }

    const nextNumbersRank = this.formatRankings(nextNumbersMap);
    const nextDecenasRank = this.formatRankings(nextDecenasMap);
    const nextUnidadesRank = this.formatRankings(nextUnidadesMap);

    const decenaNextDecenasRank = this.formatRankings(decenaNextDecenasMap);
    const decenaNextUnidadesRank = this.formatRankings(decenaNextUnidadesMap);
    const decenaNextNumbersRank = this.formatRankings(decenaNextNumbersMap);

    const unidadNextUnidadesRank = this.formatRankings(unidadNextUnidadesMap);
    const unidadNextDecenasRank = this.formatRankings(unidadNextDecenasMap);
    const unidadNextNumbersRank = this.formatRankings(unidadNextNumbersMap);

    const decisionInsights = this.buildDecisionInsights(
      decenaNextDecenasRank,
      unidadNextUnidadesRank,
      nextNumbersRank,
      numberOccurrences,
    );

    return {
      query: {
        firstInput: input1,
        secondInput: input2,
        firstNumber: targetFirstNumber,
        secondNumber: targetSecondNumber,
        firstDecena: targetFirstDecena,
        firstUnidad: targetFirstUnidad,
        secondDecena: targetSecondDecena,
        secondUnidad: targetSecondUnidad,
        targetDraw: targetDrawFilter,
      },
      sampleConfidence: {
        number: this.classifySampleConfidence(nextNumbersRank.totalTransitions),
        decena: this.classifySampleConfidence(decenaNextDecenasRank.totalTransitions),
        unidad: this.classifySampleConfidence(unidadNextUnidadesRank.totalTransitions),
      },
      decisionInsights,
      numberSummary: {
        sequence: `${targetFirstNumber} -> ${targetSecondNumber}`,
        totalOccurrences: numberOccurrences.length,
        totalWithNextDraw: nextNumbersRank.totalTransitions,
        mostFrequentNextNumber: nextNumbersRank.mostFrequent,
        mostFrequentNextDecena: nextDecenasRank.mostFrequent,
        mostFrequentNextUnidad: nextUnidadesRank.mostFrequent,
        topNumbers: nextNumbersRank.rankings.slice(0, 10),
        allDecenas: nextDecenasRank.rankings,
        allUnidades: nextUnidadesRank.rankings,
        occurrences: numberOccurrences.slice().reverse(),
      },
      decenaSummary: {
        sequence: `${targetFirstDecena} -> ${targetSecondDecena}`,
        totalOccurrences: decenaOccurrences.length,
        totalWithNextDraw: decenaNextDecenasRank.totalTransitions,
        mostFrequentNextDecena: decenaNextDecenasRank.mostFrequent,
        mostFrequentNextUnidad: decenaNextUnidadesRank.mostFrequent,
        mostFrequentNextNumber: decenaNextNumbersRank.mostFrequent,
        topDecenas: decenaNextDecenasRank.rankings,
        topUnidades: decenaNextUnidadesRank.rankings,
        topNumbers: decenaNextNumbersRank.rankings.slice(0, 10),
        recentOccurrences: decenaOccurrences.slice(-10).reverse(),
      },
      unidadSummary: {
        sequence: `${targetFirstUnidad} -> ${targetSecondUnidad}`,
        totalOccurrences: unidadOccurrences.length,
        totalWithNextDraw: unidadNextUnidadesRank.totalTransitions,
        mostFrequentNextUnidad: unidadNextUnidadesRank.mostFrequent,
        mostFrequentNextDecena: unidadNextDecenasRank.mostFrequent,
        mostFrequentNextNumber: unidadNextNumbersRank.mostFrequent,
        topUnidades: unidadNextUnidadesRank.rankings,
        topDecenas: unidadNextDecenasRank.rankings,
        topNumbers: unidadNextNumbersRank.rankings.slice(0, 10),
        recentOccurrences: unidadOccurrences.slice(-10).reverse(),
      },
    };
  }

  /**
   * Semáforo de confianza estadística según el tamaño muestral
   * de transiciones observadas (totalWithNextDraw).
   */
  private classifySampleConfidence(n: number): 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE' {
    if (n >= 25) return 'HIGH';
    if (n >= 10) return 'MEDIUM';
    if (n >= 1) return 'LOW';
    return 'NONE';
  }

  /**
   * Motor de candidatos por convergencia: cruza Top 4 decenas con Top 4 unidades
   * y pondera Score(DU) = 0.45*P(Dec) + 0.45*P(Uni) + 0.10*P(exacto).
   */
  private buildDecisionInsights(
    decenaRank: { totalTransitions: number; rankings: Array<{ value: string; count: number; percentage: number }> },
    unidadRank: { totalTransitions: number; rankings: Array<{ value: string; count: number; percentage: number }> },
    exactRank: { totalTransitions: number; rankings: Array<{ value: string; count: number; percentage: number }> },
    occurrences: any[],
  ) {
    const topDecenas = decenaRank.rankings.slice(0, 4);
    const topUnidades = unidadRank.rankings.slice(0, 4);
    const exactTop = new Map(
      exactRank.rankings.map((r) => [r.value, r.percentage]),
    );

    const candidates: any[] = [];
    for (const dec of topDecenas) {
      for (const uni of topUnidades) {
        const combo = `${dec.value}${uni.value}`;
        const exactPct = exactTop.get(combo) ?? 0;
        const score =
          0.45 * dec.percentage + 0.45 * uni.percentage + 0.1 * exactPct;
        candidates.push({
          terminal: combo,
          decena: dec.value,
          unidad: uni.value,
          decenaPercentage: dec.percentage,
          unidadPercentage: uni.percentage,
          exactPercentage: exactPct,
          score: Number(score.toFixed(2)),
          isTripleMatch:
            exactPct > 0 &&
            dec.value === topDecenas[0]?.value &&
            uni.value === topUnidades[0]?.value,
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    const firstOccurrence = occurrences[0] ?? null;
    return {
      candidates: candidates.slice(0, 10),
      isActiveInLatestDraw: !!firstOccurrence && firstOccurrence.nextDraw === null,
    };
  }

  private async getSortedUniqueDraws(): Promise<PickEntity[]> {
    const allPicks = await this.pick3Repository.find({
      order: { fechaExacta: 'ASC', id: 'ASC' },
    });

    // Ordenar cronológicamente ascendente de forma estricta
    allPicks.sort((a, b) => {
      const dateA = this.parseTiradaDate(a.fechaExacta || a.fecha).getTime();
      const dateB = this.parseTiradaDate(b.fechaExacta || b.fecha).getTime();
      if (dateA !== dateB) return dateA - dateB;

      const normA = (a.draw || '').trim().toLowerCase();
      const normB = (b.draw || '').trim().toLowerCase();
      const isDiaA = normA.startsWith('dia') || normA.startsWith('día');
      const isDiaB = normB.startsWith('dia') || normB.startsWith('día');

      if (isDiaA && !isDiaB) return -1;
      if (!isDiaA && isDiaB) return 1;

      return (a.id ?? 0) - (b.id ?? 0);
    });

    // Deduplicar por fecha y turno (draw) normalizado
    const seen = new Set<string>();
    const uniqueDraws: PickEntity[] = [];
    for (const pick of allPicks) {
      const dateStr = this.extractDrawDateString(pick);
      const norm = (pick.draw || '').trim().toLowerCase();
      const isDia = norm.startsWith('dia') || norm.startsWith('día');
      const normalizedDraw = isDia ? 'dia' : 'noche';
      const key = `${dateStr}_${normalizedDraw}`;

      if (!seen.has(key)) {
        seen.add(key);
        uniqueDraws.push(pick);
      }
    }

    return uniqueDraws;
  }

  private normalizeDayOfWeek(input?: string): {
    canonicalDay: string;
    normalizedName: string;
    dayOfWeek: number;
  } {
    const raw = (input ?? '').trim();
    if (!raw) {
      throw new BadRequestException(
        'Debe proporcionar un día de la semana (ej. Lunes, Martes, Miércoles, etc.).',
      );
    }

    const clean = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    switch (clean) {
      case 'lunes':
      case 'lun':
      case 'monday':
      case 'mon':
      case '1':
        return { canonicalDay: 'Lunes', normalizedName: 'lunes', dayOfWeek: 1 };
      case 'martes':
      case 'mar':
      case 'tuesday':
      case 'tue':
      case '2':
        return {
          canonicalDay: 'Martes',
          normalizedName: 'martes',
          dayOfWeek: 2,
        };
      case 'miercoles':
      case 'mie':
      case 'wednesday':
      case 'wed':
      case '3':
        return {
          canonicalDay: 'Miércoles',
          normalizedName: 'miercoles',
          dayOfWeek: 3,
        };
      case 'jueves':
      case 'jue':
      case 'thursday':
      case 'thu':
      case '4':
        return {
          canonicalDay: 'Jueves',
          normalizedName: 'jueves',
          dayOfWeek: 4,
        };
      case 'viernes':
      case 'vie':
      case 'friday':
      case 'fri':
      case '5':
        return {
          canonicalDay: 'Viernes',
          normalizedName: 'viernes',
          dayOfWeek: 5,
        };
      case 'sabado':
      case 'sab':
      case 'saturday':
      case 'sat':
      case '6':
        return {
          canonicalDay: 'Sábado',
          normalizedName: 'sabado',
          dayOfWeek: 6,
        };
      case 'domingo':
      case 'dom':
      case 'sunday':
      case 'sun':
      case '0':
      case '7':
        return {
          canonicalDay: 'Domingo',
          normalizedName: 'domingo',
          dayOfWeek: 0,
        };
      default:
        throw new BadRequestException(
          `Día de la semana no válido: "${raw}". Valores permitidos: Lunes, Martes, Miércoles, Jueves, Viernes, Sábado, Domingo (o 0-6 / 1-7).`,
        );
    }
  }

  private matchesDayOfWeek(
    pick: PickEntity,
    target: { canonicalDay: string; normalizedName: string; dayOfWeek: number },
  ): boolean {
    if (
      pick.dia &&
      typeof pick.dia === 'string' &&
      pick.dia.trim().length > 0
    ) {
      const cleanDia = pick.dia
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
      try {
        const parsed = this.normalizeDayOfWeek(cleanDia);
        return parsed.canonicalDay === target.canonicalDay;
      } catch {
        // En caso de que pick.dia contenga un valor no reconocido, se evalúa la fecha
      }
    }

    const drawDate = this.parseTiradaDate(pick.fechaExacta || pick.fecha);
    if (!isNaN(drawDate.getTime())) {
      const isUtcMidnight =
        drawDate.getUTCHours() === 0 &&
        drawDate.getUTCMinutes() === 0 &&
        drawDate.getUTCSeconds() === 0;
      const dayIndex = isUtcMidnight ? drawDate.getUTCDay() : drawDate.getDay();
      return dayIndex === target.dayOfWeek;
    }

    return false;
  }

  private matchesDrawTurn(pick: PickEntity, drawFilter?: string): boolean {
    if (!drawFilter || drawFilter.trim().toLowerCase() === 'all') {
      return true;
    }
    const filterNorm = drawFilter
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
    const isFilterDia = filterNorm.startsWith('dia');
    const isFilterNoche = filterNorm.startsWith('noche');

    const pickDrawNorm = (pick.draw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
    const isPickDia = pickDrawNorm.startsWith('dia');
    const isPickNoche = pickDrawNorm.startsWith('noche');

    if (isFilterDia && isPickDia) return true;
    if (isFilterNoche && isPickNoche) return true;

    return false;
  }

  async getDaySummary(
    dayInput?: string,
    drawFilter?: string,
  ): Promise<IDaySummaryResponse> {
    const targetDayInfo = this.normalizeDayOfWeek(dayInput);
    const uniqueDraws = await this.getSortedUniqueDraws();

    const matchingDraws = uniqueDraws.filter(
      (p) =>
        this.matchesDayOfWeek(p, targetDayInfo) &&
        this.matchesDrawTurn(p, drawFilter),
    );

    const numbersMap: Record<string, number> = {};
    const decenasMap: Record<string, number> = {};
    const unidadesMap: Record<string, number> = {};

    for (const pick of matchingDraws) {
      const digits = this.getDrawDigits(pick);
      numbersMap[digits.number2Digits] =
        (numbersMap[digits.number2Digits] || 0) + 1;
      decenasMap[digits.decena.toString()] =
        (decenasMap[digits.decena.toString()] || 0) + 1;
      unidadesMap[digits.unidad.toString()] =
        (unidadesMap[digits.unidad.toString()] || 0) + 1;
    }

    const numbersRank = this.formatRankings(numbersMap);
    const decenasRank = this.formatRankings(decenasMap);
    const unidadesRank = this.formatRankings(unidadesMap);

    const topNumbers = numbersRank.rankings.slice(0, 10).map((r) => ({
      number: r.value,
      value: r.value,
      decena: parseInt(r.value[0], 10),
      unidad: parseInt(r.value[1], 10),
      count: r.count,
      percentage: r.percentage,
    }));

    const topDecenas = decenasRank.rankings.slice(0, 5).map((r) => ({
      decena: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const topUnidades = unidadesRank.rankings.slice(0, 5).map((r) => ({
      unidad: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const allDecenas = decenasRank.rankings.map((r) => ({
      decena: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const allUnidades = unidadesRank.rankings.map((r) => ({
      unidad: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const recentDraws = matchingDraws
      .slice(-10)
      .reverse()
      .map((p) => {
        const digits = this.getDrawDigits(p);
        return {
          id: p.id,
          _id: p._id,
          fecha: p.fechaExacta || p.fecha,
          dia: p.dia,
          draw: p.draw,
          fijo: p.fijo,
          number2Digits: digits.number2Digits,
          centena: digits.centena,
          decena: digits.decena,
          unidad: digits.unidad,
        };
      });

    return {
      day: targetDayInfo.canonicalDay,
      dayOfWeek: targetDayInfo.dayOfWeek,
      drawFilter: drawFilter ? drawFilter.trim().toUpperCase() : 'ALL',
      totalDraws: matchingDraws.length,
      mostFrequentNumber: topNumbers[0] ?? null,
      mostFrequentDecena: topDecenas[0] ?? null,
      mostFrequentUnidad: topUnidades[0] ?? null,
      topNumbers,
      topDecenas,
      topUnidades,
      allDecenas,
      allUnidades,
      recentDraws,
    };
  }

  private normalizeMonth(
    input?: string | number,
  ): { month: number; monthName: string } | null {
    if (input === undefined || input === null) return null;
    const raw = String(input).trim();
    if (!raw) return null;

    const num = Number(raw);
    if (!isNaN(num) && Number.isInteger(num)) {
      if (num >= 1 && num <= 12) {
        const monthNames = [
          'Enero',
          'Febrero',
          'Marzo',
          'Abril',
          'Mayo',
          'Junio',
          'Julio',
          'Agosto',
          'Septiembre',
          'Octubre',
          'Noviembre',
          'Diciembre',
        ];
        return { month: num, monthName: monthNames[num - 1] };
      }
      throw new BadRequestException(
        `Mes numérico no válido: "${raw}". Debe estar comprendido entre 1 y 12.`,
      );
    }

    const clean = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    switch (clean) {
      case 'enero':
      case 'ene':
      case 'january':
      case 'jan':
        return { month: 1, monthName: 'Enero' };
      case 'febrero':
      case 'feb':
      case 'february':
        return { month: 2, monthName: 'Febrero' };
      case 'marzo':
      case 'mar':
      case 'march':
        return { month: 3, monthName: 'Marzo' };
      case 'abril':
      case 'abr':
      case 'april':
      case 'apr':
        return { month: 4, monthName: 'Abril' };
      case 'mayo':
      case 'may':
        return { month: 5, monthName: 'Mayo' };
      case 'junio':
      case 'jun':
      case 'june':
        return { month: 6, monthName: 'Junio' };
      case 'julio':
      case 'jul':
      case 'july':
        return { month: 7, monthName: 'Julio' };
      case 'agosto':
      case 'ago':
      case 'august':
      case 'aug':
        return { month: 8, monthName: 'Agosto' };
      case 'septiembre':
      case 'setiembre':
      case 'sep':
      case 'sept':
      case 'september':
        return { month: 9, monthName: 'Septiembre' };
      case 'octubre':
      case 'oct':
      case 'october':
        return { month: 10, monthName: 'Octubre' };
      case 'noviembre':
      case 'nov':
      case 'november':
        return { month: 11, monthName: 'Noviembre' };
      case 'diciembre':
      case 'dic':
      case 'dec':
      case 'december':
        return { month: 12, monthName: 'Diciembre' };
      default:
        throw new BadRequestException(
          `Mes no válido: "${raw}". Valores permitidos: 1 a 12 o nombres de meses (ej. Enero, Febrero).`,
        );
    }
  }

  private normalizeDayOfMonth(input?: string | number): number | null {
    if (input === undefined || input === null) return null;
    const raw = String(input).trim();
    if (!raw) return null;

    const num = Number(raw);
    if (!isNaN(num) && Number.isInteger(num)) {
      if (num >= 1 && num <= 31) {
        return num;
      }
      throw new BadRequestException(
        `Día del mes no válido: "${raw}". Debe estar comprendido entre 1 y 31.`,
      );
    }

    throw new BadRequestException(
      `Día del mes no válido: "${raw}". Debe ser un número entero entre 1 y 31.`,
    );
  }

  private extractDrawMonthAndDay(
    pick: PickEntity,
  ): { month: number; day: number; year: number } | null {
    const raw = (pick.fechaExacta || pick.fecha) as unknown as string | Date;
    if (!raw) return null;

    if (typeof raw === 'string') {
      const matchDash = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (matchDash) {
        return {
          year: Number(matchDash[1]),
          month: Number(matchDash[2]),
          day: Number(matchDash[3]),
        };
      }
      const matchSlash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (matchSlash) {
        return {
          year: Number(matchSlash[3]),
          month: Number(matchSlash[1]),
          day: Number(matchSlash[2]),
        };
      }
    }

    const parsed = this.parseTiradaDate(raw);
    if (isNaN(parsed.getTime())) return null;

    const isUtcMidnight =
      parsed.getUTCHours() === 0 &&
      parsed.getUTCMinutes() === 0 &&
      parsed.getUTCSeconds() === 0;

    if (isUtcMidnight) {
      return {
        year: parsed.getUTCFullYear(),
        month: parsed.getUTCMonth() + 1,
        day: parsed.getUTCDate(),
      };
    }

    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
    };
  }

  private extractDrawDateString(pick: PickEntity): string {
    const dateInfo = this.extractDrawMonthAndDay(pick);
    if (dateInfo) {
      const year = dateInfo.year;
      const month = String(dateInfo.month).padStart(2, '0');
      const day = String(dateInfo.day).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
    const raw = (pick.fechaExacta || pick.fecha) as unknown as string | Date;
    const parsed = this.parseTiradaDate(raw);
    if (!isNaN(parsed.getTime())) {
      return format(parsed, 'yyyy-MM-dd');
    }
    return '';
  }

  async getDateSummary(
    mesInput?: string | number,
    diaInput?: string | number,
    drawFilter?: string,
  ): Promise<IDateSummaryResponse> {
    const monthInfo = this.normalizeMonth(mesInput);
    const dayOfMonth = this.normalizeDayOfMonth(diaInput);

    if (!monthInfo && dayOfMonth === null) {
      throw new BadRequestException(
        'Debe proporcionar al menos el parámetro mes (1-12 o nombre del mes) o el día del mes (1-31).',
      );
    }

    // Validar combinación mes y día si ambos están presentes
    if (monthInfo && dayOfMonth !== null) {
      const daysInMonth: Record<number, number> = {
        1: 31,
        2: 29, // Consideramos hasta 29 por años bisiestos
        3: 31,
        4: 30,
        5: 31,
        6: 30,
        7: 31,
        8: 31,
        9: 30,
        10: 31,
        11: 30,
        12: 31,
      };
      const maxDay = daysInMonth[monthInfo.month] || 31;
      if (dayOfMonth > maxDay) {
        throw new BadRequestException(
          `Fecha no válida: ${monthInfo.monthName} no tiene día ${dayOfMonth}.`,
        );
      }
    }

    let queryType: 'MONTH_AND_DAY' | 'MONTH_ONLY' | 'DAY_ONLY';
    if (monthInfo && dayOfMonth !== null) {
      queryType = 'MONTH_AND_DAY';
    } else if (monthInfo) {
      queryType = 'MONTH_ONLY';
    } else {
      queryType = 'DAY_ONLY';
    }

    const uniqueDraws = await this.getSortedUniqueDraws();

    const matchingDraws = uniqueDraws.filter((pick) => {
      if (!this.matchesDrawTurn(pick, drawFilter)) {
        return false;
      }
      const dateInfo = this.extractDrawMonthAndDay(pick);
      if (!dateInfo) {
        return false;
      }

      if (monthInfo && dateInfo.month !== monthInfo.month) {
        return false;
      }
      if (dayOfMonth !== null && dateInfo.day !== dayOfMonth) {
        return false;
      }

      return true;
    });

    const numbersMap: Record<string, number> = {};
    const decenasMap: Record<string, number> = {};
    const unidadesMap: Record<string, number> = {};

    for (const pick of matchingDraws) {
      const digits = this.getDrawDigits(pick);
      numbersMap[digits.number2Digits] =
        (numbersMap[digits.number2Digits] || 0) + 1;
      decenasMap[digits.decena.toString()] =
        (decenasMap[digits.decena.toString()] || 0) + 1;
      unidadesMap[digits.unidad.toString()] =
        (unidadesMap[digits.unidad.toString()] || 0) + 1;
    }

    const numbersRank = this.formatRankings(numbersMap);
    const decenasRank = this.formatRankings(decenasMap);
    const unidadesRank = this.formatRankings(unidadesMap);

    const topNumbers = numbersRank.rankings.slice(0, 10).map((r) => ({
      number: r.value,
      value: r.value,
      decena: parseInt(r.value[0], 10),
      unidad: parseInt(r.value[1], 10),
      count: r.count,
      percentage: r.percentage,
    }));

    const topDecenas = decenasRank.rankings.slice(0, 5).map((r) => ({
      decena: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const topUnidades = unidadesRank.rankings.slice(0, 5).map((r) => ({
      unidad: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const allDecenas = decenasRank.rankings.map((r) => ({
      decena: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const allUnidades = unidadesRank.rankings.map((r) => ({
      unidad: parseInt(r.value, 10),
      value: r.value,
      count: r.count,
      percentage: r.percentage,
    }));

    const recentDraws = matchingDraws
      .slice(-10)
      .reverse()
      .map((p) => {
        const digits = this.getDrawDigits(p);
        return {
          id: p.id,
          _id: p._id,
          fecha: p.fechaExacta || p.fecha,
          dia: p.dia,
          draw: p.draw,
          fijo: p.fijo,
          number2Digits: digits.number2Digits,
          centena: digits.centena,
          decena: digits.decena,
          unidad: digits.unidad,
        };
      });

    return {
      month: monthInfo ? monthInfo.month : null,
      monthName: monthInfo ? monthInfo.monthName : null,
      day: dayOfMonth,
      queryType,
      drawFilter: drawFilter ? drawFilter.trim().toUpperCase() : 'ALL',
      totalDraws: matchingDraws.length,
      mostFrequentNumber: topNumbers[0] ?? null,
      mostFrequentDecena: topDecenas[0] ?? null,
      mostFrequentUnidad: topUnidades[0] ?? null,
      topNumbers,
      topDecenas,
      topUnidades,
      allDecenas,
      allUnidades,
      recentDraws,
    };
  }

  private normalizeRecentDays(input?: string | number): number {
    if (input === undefined || input === null) {
      return 7;
    }
    const raw = String(input).trim();
    if (!raw) {
      return 7;
    }
    const num = Number(raw);
    if (isNaN(num) || !Number.isInteger(num)) {
      throw new BadRequestException(
        `La cantidad de días debe ser un número entero entre 7 y 365. Recibido: "${raw}".`,
      );
    }
    if (num < 7 || num > 365) {
      throw new BadRequestException(
        `La cantidad de días debe estar comprendida entre 7 y 365 (por defecto 7). Recibido: ${num}.`,
      );
    }
    return num;
  }

  async getRecentDaysSummary(
    daysInput?: string | number,
    drawFilter?: string,
  ): Promise<IRecentDaysSummaryResponse> {
    const days = this.normalizeRecentDays(daysInput);
    const uniqueDraws = await this.getSortedUniqueDraws();

    if (uniqueDraws.length === 0) {
      return {
        daysRequested: days,
        daysFound: 0,
        startDate: null,
        endDate: null,
        drawFilter: drawFilter ? drawFilter.trim().toUpperCase() : 'ALL',
        totalDraws: 0,
        decenas: this.createEmptyDecenasSummary(),
        unidades: this.createEmptyUnidadesSummary(),
        doubles: { total: 0, percentage: 0, occurrences: [] },
        topNumbers: [],
        mostFrequentNumber: null,
        dailyBreakdown: [],
        recentDraws: [],
      };
    }

    // Extraer fechas únicas de tiradas cronológicas
    const dateDrawMap = new Map<string, PickEntity[]>();
    for (const pick of uniqueDraws) {
      const dateStr = this.extractDrawDateString(pick);
      if (!dateDrawMap.has(dateStr)) {
        dateDrawMap.set(dateStr, []);
      }
      dateDrawMap.get(dateStr)!.push(pick);
    }

    const allDates = Array.from(dateDrawMap.keys());
    const targetDates = allDates.slice(-days);
    const targetDatesSet = new Set(targetDates);
    const startDateStr = targetDates[0] ?? null;
    const endDateStr = targetDates[targetDates.length - 1] ?? null;

    // Filtrar tiradas que caigan dentro del rango de días y cumplan con el filtro de turno
    const periodPicks = uniqueDraws.filter(
      (p) =>
        targetDatesSet.has(this.extractDrawDateString(p)) &&
        this.matchesDrawTurn(p, drawFilter),
    );

    const totalDraws = periodPicks.length;
    const expectedAverage = totalDraws / 10;

    const decenasCount: Record<number, number> = {};
    const unidadesCount: Record<number, number> = {};
    const decenasPairs: Record<number, Record<number, number>> = {};
    const unidadesPairs: Record<number, Record<number, number>> = {};
    const decenasLastSeen: Record<
      number,
      { index: number; date: string; draw: string } | null
    > = {};
    const unidadesLastSeen: Record<
      number,
      { index: number; date: string; draw: string } | null
    > = {};
    const numbersMap: Record<string, number> = {};
    const doublesMap: Record<string, number> = {};
    let decenasEven = 0;
    let decenasOdd = 0;
    let unidadesEven = 0;
    let unidadesOdd = 0;

    for (let i = 0; i <= 9; i++) {
      decenasCount[i] = 0;
      unidadesCount[i] = 0;
      decenasPairs[i] = {};
      unidadesPairs[i] = {};
      decenasLastSeen[i] = null;
      unidadesLastSeen[i] = null;
    }

    for (let i = 0; i < totalDraws; i++) {
      const pick = periodPicks[i];
      const digits = this.getDrawDigits(pick);
      const dec = digits.decena;
      const uni = digits.unidad;
      const num2 = digits.number2Digits;
      const dateStr = this.extractDrawDateString(pick);
      const drawTurn = (pick.draw || '').trim().toUpperCase();

      // Decenas
      decenasCount[dec] = (decenasCount[dec] || 0) + 1;
      decenasLastSeen[dec] = { index: i, date: dateStr, draw: drawTurn };
      decenasPairs[dec][uni] = (decenasPairs[dec][uni] || 0) + 1;
      if (dec % 2 === 0) decenasEven++;
      else decenasOdd++;

      // Unidades
      unidadesCount[uni] = (unidadesCount[uni] || 0) + 1;
      unidadesLastSeen[uni] = { index: i, date: dateStr, draw: drawTurn };
      unidadesPairs[uni][dec] = (unidadesPairs[uni][dec] || 0) + 1;
      if (uni % 2 === 0) unidadesEven++;
      else unidadesOdd++;

      // Números (2 dígitos)
      numbersMap[num2] = (numbersMap[num2] || 0) + 1;

      // Dobles (decena === unidad)
      if (dec === uni) {
        doublesMap[num2] = (doublesMap[num2] || 0) + 1;
      }
    }

    // Construir ranking y detalle de comportamiento de decenas
    const allDecenasRanked: IDecenaRankingItem[] = [];
    const decenasDigitsDetail: IDigitDetailedBehavior[] = [];

    for (let d = 0; d <= 9; d++) {
      const count = decenasCount[d] || 0;
      const percentage =
        totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(2)) : 0;
      allDecenasRanked.push({
        decena: d,
        value: d.toString(),
        count,
        percentage,
      });

      const lastSeen = decenasLastSeen[d];
      const drawsSinceLastSeen = lastSeen
        ? totalDraws - 1 - lastSeen.index
        : totalDraws;

      let status: 'HOT' | 'WARM' | 'COLD';
      if (
        count === 0 ||
        (expectedAverage > 0 && count < expectedAverage * 0.6)
      ) {
        status = 'COLD';
      } else if (expectedAverage > 0 && count > expectedAverage * 1.3) {
        status = 'HOT';
      } else {
        status = 'WARM';
      }

      const pairEntries = Object.entries(decenasPairs[d] || {});
      const totalPairs = pairEntries.reduce((acc, [, c]) => acc + c, 0);
      const sortedPairs = pairEntries
        .map(([uStr, c]) => ({
          digit: Number(uStr),
          count: c,
          percentage:
            totalPairs > 0 ? Number(((c / totalPairs) * 100).toFixed(2)) : 0,
        }))
        .sort((a, b) => b.count - a.count || a.digit - b.digit);

      decenasDigitsDetail.push({
        digit: d,
        count,
        percentage,
        drawsSinceLastSeen,
        lastSeenDate: lastSeen ? lastSeen.date : null,
        lastSeenDraw: lastSeen ? lastSeen.draw : null,
        status,
        pairs: sortedPairs,
      });
    }

    allDecenasRanked.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.decena - b.decena;
    });

    const topDecenas = allDecenasRanked.slice(0, 5);
    const mostFrequentDecena = allDecenasRanked[0] ?? null;
    const leastFrequentDecena =
      allDecenasRanked[allDecenasRanked.length - 1] ?? null;

    // Construir ranking y detalle de comportamiento de unidades
    const allUnidadesRanked: IUnidadRankingItem[] = [];
    const unidadesDigitsDetail: IDigitDetailedBehavior[] = [];

    for (let u = 0; u <= 9; u++) {
      const count = unidadesCount[u] || 0;
      const percentage =
        totalDraws > 0 ? Number(((count / totalDraws) * 100).toFixed(2)) : 0;
      allUnidadesRanked.push({
        unidad: u,
        value: u.toString(),
        count,
        percentage,
      });

      const lastSeen = unidadesLastSeen[u];
      const drawsSinceLastSeen = lastSeen
        ? totalDraws - 1 - lastSeen.index
        : totalDraws;

      let status: 'HOT' | 'WARM' | 'COLD';
      if (
        count === 0 ||
        (expectedAverage > 0 && count < expectedAverage * 0.6)
      ) {
        status = 'COLD';
      } else if (expectedAverage > 0 && count > expectedAverage * 1.3) {
        status = 'HOT';
      } else {
        status = 'WARM';
      }

      const pairEntries = Object.entries(unidadesPairs[u] || {});
      const totalPairs = pairEntries.reduce((acc, [, c]) => acc + c, 0);
      const sortedPairs = pairEntries
        .map(([dStr, c]) => ({
          digit: Number(dStr),
          count: c,
          percentage:
            totalPairs > 0 ? Number(((c / totalPairs) * 100).toFixed(2)) : 0,
        }))
        .sort((a, b) => b.count - a.count || a.digit - b.digit);

      unidadesDigitsDetail.push({
        digit: u,
        count,
        percentage,
        drawsSinceLastSeen,
        lastSeenDate: lastSeen ? lastSeen.date : null,
        lastSeenDraw: lastSeen ? lastSeen.draw : null,
        status,
        pairs: sortedPairs,
      });
    }

    allUnidadesRanked.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.unidad - b.unidad;
    });

    const topUnidades = allUnidadesRanked.slice(0, 5);
    const mostFrequentUnidad = allUnidadesRanked[0] ?? null;
    const leastFrequentUnidad =
      allUnidadesRanked[allUnidadesRanked.length - 1] ?? null;

    // Paridad
    const decenasParity: IParitySummary = {
      even: decenasEven,
      odd: decenasOdd,
      evenPercentage:
        totalDraws > 0
          ? Number(((decenasEven / totalDraws) * 100).toFixed(2))
          : 0,
      oddPercentage:
        totalDraws > 0
          ? Number(((decenasOdd / totalDraws) * 100).toFixed(2))
          : 0,
    };

    const unidadesParity: IParitySummary = {
      even: unidadesEven,
      odd: unidadesOdd,
      evenPercentage:
        totalDraws > 0
          ? Number(((unidadesEven / totalDraws) * 100).toFixed(2))
          : 0,
      oddPercentage:
        totalDraws > 0
          ? Number(((unidadesOdd / totalDraws) * 100).toFixed(2))
          : 0,
    };

    // Dobles
    const totalDoubles = Object.values(doublesMap).reduce((a, b) => a + b, 0);
    const doublesOccurrences = Object.entries(doublesMap)
      .map(([num, count]) => ({
        number: num,
        digit: parseInt(num[0], 10),
        count,
      }))
      .sort((a, b) => b.count - a.count || a.digit - b.digit);

    const doublesSummary: IDoublesSummary = {
      total: totalDoubles,
      percentage:
        totalDraws > 0
          ? Number(((totalDoubles / totalDraws) * 100).toFixed(2))
          : 0,
      occurrences: doublesOccurrences,
    };

    // Top Números
    const numbersRank = this.formatRankings(numbersMap);
    const topNumbers: INumberRankingItem[] = numbersRank.rankings
      .slice(0, 10)
      .map((r) => ({
        number: r.value,
        value: r.value,
        decena: parseInt(r.value[0], 10),
        unidad: parseInt(r.value[1], 10),
        count: r.count,
        percentage: r.percentage,
      }));
    const mostFrequentNumber = topNumbers[0] ?? null;

    // Desglose diario
    const dailyMap = new Map<string, IDailyBreakdownDraw[]>();
    for (const pick of periodPicks) {
      const dateStr = this.extractDrawDateString(pick);
      const digits = this.getDrawDigits(pick);
      if (!dailyMap.has(dateStr)) {
        dailyMap.set(dateStr, []);
      }
      dailyMap.get(dateStr)!.push({
        id: pick.id,
        draw: pick.draw,
        fijo: pick.fijo,
        number2Digits: digits.number2Digits,
        centena: digits.centena,
        decena: digits.decena,
        unidad: digits.unidad,
      });
    }

    const dailyBreakdown: IDailyBreakdown[] = Array.from(dailyMap.entries())
      .map(([date, draws]) => ({
        date,
        totalDraws: draws.length,
        draws,
      }))
      .reverse();

    // Tiradas recientes
    const recentDraws: IDaySummaryRecentDraw[] = periodPicks
      .slice(-10)
      .reverse()
      .map((p) => {
        const digits = this.getDrawDigits(p);
        return {
          id: p.id,
          _id: p._id,
          fecha: p.fechaExacta || p.fecha,
          dia: p.dia,
          draw: p.draw,
          fijo: p.fijo,
          number2Digits: digits.number2Digits,
          centena: digits.centena,
          decena: digits.decena,
          unidad: digits.unidad,
        };
      });

    return {
      daysRequested: days,
      daysFound: targetDates.length,
      startDate: startDateStr,
      endDate: endDateStr,
      drawFilter: drawFilter ? drawFilter.trim().toUpperCase() : 'ALL',
      totalDraws,
      decenas: {
        total: totalDraws,
        mostFrequent: mostFrequentDecena,
        leastFrequent: leastFrequentDecena,
        topDecenas,
        allDecenas: allDecenasRanked,
        digitsDetail: decenasDigitsDetail,
        parity: decenasParity,
      },
      unidades: {
        total: totalDraws,
        mostFrequent: mostFrequentUnidad,
        leastFrequent: leastFrequentUnidad,
        topUnidades,
        allUnidades: allUnidadesRanked,
        digitsDetail: unidadesDigitsDetail,
        parity: unidadesParity,
      },
      doubles: doublesSummary,
      topNumbers,
      mostFrequentNumber,
      dailyBreakdown,
      recentDraws,
    };
  }

  private createEmptyDecenasSummary(): IDecenasBehaviorSummary {
    const allDecenas: IDecenaRankingItem[] = [];
    const digitsDetail: IDigitDetailedBehavior[] = [];
    for (let d = 0; d <= 9; d++) {
      allDecenas.push({
        decena: d,
        value: d.toString(),
        count: 0,
        percentage: 0,
      });
      digitsDetail.push({
        digit: d,
        count: 0,
        percentage: 0,
        drawsSinceLastSeen: 0,
        lastSeenDate: null,
        lastSeenDraw: null,
        status: 'COLD',
        pairs: [],
      });
    }
    return {
      total: 0,
      mostFrequent: null,
      leastFrequent: null,
      topDecenas: [],
      allDecenas,
      digitsDetail,
      parity: { even: 0, odd: 0, evenPercentage: 0, oddPercentage: 0 },
    };
  }

  private createEmptyUnidadesSummary(): IUnidadesBehaviorSummary {
    const allUnidades: IUnidadRankingItem[] = [];
    const digitsDetail: IDigitDetailedBehavior[] = [];
    for (let u = 0; u <= 9; u++) {
      allUnidades.push({
        unidad: u,
        value: u.toString(),
        count: 0,
        percentage: 0,
      });
      digitsDetail.push({
        digit: u,
        count: 0,
        percentage: 0,
        drawsSinceLastSeen: 0,
        lastSeenDate: null,
        lastSeenDraw: null,
        status: 'COLD',
        pairs: [],
      });
    }
    return {
      total: 0,
      mostFrequent: null,
      leastFrequent: null,
      topUnidades: [],
      allUnidades,
      digitsDetail,
      parity: { even: 0, odd: 0, evenPercentage: 0, oddPercentage: 0 },
    };
  }
}
