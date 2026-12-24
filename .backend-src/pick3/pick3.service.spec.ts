import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Pick3Service } from './pick3.service';
import { DataSource, Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HttpService } from '@nestjs/axios';
import { PickEntity } from './entities/pick.entity';
import { PickHistoryEntity } from './entities/pick-history.entity';
import { IPickTirada } from './interface/pick-tirada.interface';
import { of } from 'rxjs';

/** Cadena QueryBuilder minima para makeHistory/getOrCreateHistoryRecord. */
function makeQueryBuilderMock(
  repo: Partial<Record<keyof Repository<PickEntity>, jest.Mock>>,
  getOneResult: any = null,
) {
  const qb: any = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(getOneResult),
    getMany: jest.fn().mockResolvedValue([]),
    getCount: jest.fn().mockResolvedValue(0),
  };
  repo.createQueryBuilder = jest.fn().mockReturnValue(qb);
  return qb;
}

describe('Pick3Service - makeHistory', () => {
  let service: Pick3Service;
  let pickRepository: Partial<Record<keyof Repository<PickEntity>, jest.Mock>>;
  let historyRepository: Partial<
    Record<keyof Repository<PickHistoryEntity>, jest.Mock>
  >;
  let historyDatabase: Map<string, PickHistoryEntity>;

  beforeEach(async () => {
    historyDatabase = new Map<string, PickHistoryEntity>();

    historyRepository = {
      findOne: jest.fn().mockImplementation(({ where }) => {
        const found = historyDatabase.get(where.number);
        return Promise.resolve(found ? { ...found } : null);
      }),
      create: jest.fn().mockImplementation((entity) => ({
        ...entity,
      })),
      save: jest.fn().mockImplementation((entity) => {
        historyDatabase.set(entity.number, { ...entity });
        return Promise.resolve({ ...entity });
      }),
    };

    pickRepository = {
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      save: jest.fn(),
      createQueryBuilder: jest.fn(),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Pick3Service,
        {
          provide: DataSource,
          useValue: {
            createQueryRunner: jest.fn(),
          },
        },
        {
          provide: HttpService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PickEntity),
          useValue: pickRepository,
        },
        {
          provide: getRepositoryToken(PickHistoryEntity),
          useValue: historyRepository,
        },
      ],
    }).compile();

    service = module.get<Pick3Service>(Pick3Service);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('makeHistory con el ejemplo de la especificación (Lunes 163 DIA y Lunes 697 NOCHE)', () => {
    it('debe actualizar correctamente countNumberNext/Before, countDecena, countUnidad, lastNumber, beforeNumber y lastDate', async () => {
      // 1. Simular tirada anterior en pickRepository: Lunes 163 DIA
      const mockTiradaBefore: Partial<PickEntity> = {
        id: 1,
        _id: 'tirada-1',
        dia: 'Lunes',
        fechaExacta: new Date('2026-10-12T12:00:00'),
        fijo: '163',
        centena: 1,
        decena: 6,
        unidad: 3,
        draw: 'Dia',
      };

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockTiradaBefore),
      };
      (pickRepository.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );

      // 2. Tirada actual: Lunes 697 NOCHE
      const tiradaNoche: IPickTirada = {
        _id: 'tirada-2',
        tstamp: 1791856277,
        dia: 'Lunes',
        fecha: '10/12/2026 09:35 pm',
        fijo: '697',
        suma: '039',
        corrido: '441',
        corrido1: '24',
        corrido2: '41',
        fireball: '0',
        draw: 'NOCHE',
        id: '15964',
        createAt: '',
        updateAt: '',
        rating: [],
        comments: [],
      };

      // Ejecutar makeHistory para la tirada de la NOCHE
      const resultCurrent = await service.makeHistory(tiradaNoche);

      // Verificaciones en la consulta a la BD para la tirada anterior:
      // Debe buscar en la misma fecha (2026-10-12) con DRAW DIA
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'DATE(pick.fechaExacta) = :targetDate',
        { targetDate: '2026-10-12' },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        '(LOWER(pick.draw) = :dia OR LOWER(pick.draw) = :diaAcc)',
        { dia: 'dia', diaAcc: 'día' },
      );

      // Verificaciones en el registro del número anterior ('63'):
      const record63 = historyDatabase.get('63');
      expect(record63).toBeDefined();
      expect(record63?.number).toBe('63');
      expect(record63?.countNumberNext).toEqual({ '97': 1 });
      expect(record63?.countDecenaNext).toEqual({ '9': 1 });
      expect(record63?.countUnidadNext).toEqual({ '7': 1 });
      expect(record63?.lastNumber).toBe(97);

      // Verificaciones en el registro del número actual ('97'):
      expect(resultCurrent).toBeDefined();
      expect(resultCurrent.number).toBe('97');
      expect(resultCurrent.countNumberBefore).toEqual({ '63': 1 });
      expect(resultCurrent.countDecenaBefore).toEqual({ '6': 1 });
      expect(resultCurrent.countUnidadBefore).toEqual({ '3': 1 });
      expect(resultCurrent.beforeNumber).toBe(63);
      expect(resultCurrent.lastDate).toBeInstanceOf(Date);
    });
  });

  describe('makeHistory con DRAW DIA (debe buscar el día anterior con DRAW NOCHE)', () => {
    it('debe restar un día a la fecha y buscar DRAW Noche', async () => {
      const mockTiradaBeforeNoche: Partial<PickEntity> = {
        id: 2,
        _id: 'tirada-noche-ayer',
        dia: 'Domingo',
        fechaExacta: new Date('2026-10-11T21:00:00'),
        fijo: '542',
        centena: 5,
        decena: 4,
        unidad: 2,
        draw: 'Noche',
      };

      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockTiradaBeforeNoche),
      };
      (pickRepository.createQueryBuilder as jest.Mock).mockReturnValue(
        mockQueryBuilder,
      );

      const tiradaDia: IPickTirada = {
        _id: 'tirada-3',
        tstamp: 1791826586,
        dia: 'Lunes',
        fecha: '10/12/2026 01:20 pm',
        fijo: '163',
        suma: '692',
        corrido: '184',
        corrido1: '11',
        corrido2: '84',
        fireball: '9',
        draw: 'DIA',
        id: '15963',
        createAt: '',
        updateAt: '',
        rating: [],
        comments: [],
      };

      const result = await service.makeHistory(tiradaDia);

      // Para tirada DIA del 12/10, debe buscar el 11/10 con DRAW Noche
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        'DATE(pick.fechaExacta) = :targetDate',
        { targetDate: '2026-10-11' },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'LOWER(pick.draw) = :noche',
        { noche: 'noche' },
      );

      // Anterior '42':
      const record42 = historyDatabase.get('42');
      expect(record42?.countNumberNext).toEqual({ '63': 1 });
      expect(record42?.countDecenaNext).toEqual({ '6': 1 });
      expect(record42?.countUnidadNext).toEqual({ '3': 1 });
      expect(record42?.lastNumber).toBe(63);

      // Actual '63':
      expect(result.countNumberBefore).toEqual({ '42': 1 });
      expect(result.countDecenaBefore).toEqual({ '4': 1 });
      expect(result.countUnidadBefore).toEqual({ '2': 1 });
      expect(result.beforeNumber).toBe(42);
    });
  });

  describe('acumulación incremental de frecuencias', () => {
    it('debe incrementar en +1 los contadores si ya existían valores previos', async () => {
      // Estado previo en base de datos:
      // '63' ya tenía un next '97': 2
      // '97' ya tenía un before '63': 2
      historyDatabase.set('63', {
        number: '63',
        countNumberNext: { '97': 2 },
        countNumberBefore: {},
        countDecenaNext: { '9': 2 },
        countDecenaBefore: {},
        countUnidadNext: { '7': 2 },
        countUnidadBefore: {},
        lastNumber: 97,
        beforeNumber: null,
        lastDate: new Date('2026-09-01'),
      });

      historyDatabase.set('97', {
        number: '97',
        countNumberNext: {},
        countNumberBefore: { '63': 2 },
        countDecenaNext: {},
        countDecenaBefore: { '6': 2 },
        countUnidadNext: {},
        countUnidadBefore: { '3': 2 },
        lastNumber: null,
        beforeNumber: 63,
        lastDate: new Date('2026-09-01'),
      });

      const mockTiradaBefore: Partial<PickEntity> = {
        id: 10,
        _id: 't-before',
        fechaExacta: new Date('2026-10-12T12:00:00'),
        fijo: '163',
        draw: 'Dia',
      };
      (pickRepository.createQueryBuilder as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockTiradaBefore),
      });

      const tiradaNoche: IPickTirada = {
        _id: 't-current',
        tstamp: 123,
        dia: 'Lunes',
        fecha: '10/12/2026 09:35 pm',
        fijo: '697',
        suma: '',
        corrido: '',
        corrido1: '',
        corrido2: '',
        fireball: '',
        draw: 'Noche',
        id: '1',
        createAt: '',
        updateAt: '',
        rating: [],
        comments: [],
      };

      const result = await service.makeHistory(tiradaNoche);

      const record63 = historyDatabase.get('63');
      expect(record63?.countNumberNext['97']).toBe(3);
      expect(record63?.countDecenaNext['9']).toBe(3);
      expect(record63?.countUnidadNext['7']).toBe(3);

      expect(result.countNumberBefore['63']).toBe(3);
      expect(result.countDecenaBefore['6']).toBe(3);
      expect(result.countUnidadBefore['3']).toBe(3);
    });
  });

  describe('números consecutivos idénticos (ej. 63 seguido de 63)', () => {
    it('debe actualizar los contadores Next y Before en la misma entidad sin conflicto', async () => {
      const mockTiradaBefore: Partial<PickEntity> = {
        id: 10,
        _id: 't-before',
        fechaExacta: new Date('2026-10-12T12:00:00'),
        fijo: '263',
        draw: 'Dia',
      };
      (pickRepository.createQueryBuilder as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockTiradaBefore),
      });

      const tiradaNoche: IPickTirada = {
        _id: 't-current',
        tstamp: 123,
        dia: 'Lunes',
        fecha: '10/12/2026 09:35 pm',
        fijo: '163', // también termina en '63'
        suma: '',
        corrido: '',
        corrido1: '',
        corrido2: '',
        fireball: '',
        draw: 'Noche',
        id: '1',
        createAt: '',
        updateAt: '',
        rating: [],
        comments: [],
      };

      const result = await service.makeHistory(tiradaNoche);

      expect(result.number).toBe('63');
      expect(result.countNumberNext['63']).toBe(1);
      expect(result.countDecenaNext['6']).toBe(1);
      expect(result.countUnidadNext['3']).toBe(1);
      expect(result.lastNumber).toBe(63);

      expect(result.countNumberBefore['63']).toBe(1);
      expect(result.countDecenaBefore['6']).toBe(1);
      expect(result.countUnidadBefore['3']).toBe(1);
      expect(result.beforeNumber).toBe(63);
    });
  });

  describe('cuando no existe tirada anterior en la base de datos', () => {
    it('debe guardar el registro actual con su lastDate sin fallar', async () => {
      (pickRepository.createQueryBuilder as jest.Mock).mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        addOrderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      });

      const tiradaNoche: IPickTirada = {
        _id: 't-first',
        tstamp: 123,
        dia: 'Lunes',
        fecha: '10/12/2026 09:35 pm',
        fijo: '697',
        suma: '',
        corrido: '',
        corrido1: '',
        corrido2: '',
        fireball: '',
        draw: 'Noche',
        id: '1',
        createAt: '',
        updateAt: '',
        rating: [],
        comments: [],
      };

      const result = await service.makeHistory(tiradaNoche);

      expect(result.number).toBe('97');
      expect(result.lastDate).toBeInstanceOf(Date);
      expect(result.beforeNumber).toBeNull();
    });
  });

  describe('fetchData ordenamiento ascendente y deduplicación', () => {
    let setTimeoutSpy: jest.SpyInstance;

    beforeEach(() => {
      setTimeoutSpy = jest
        .spyOn(global, 'setTimeout')
        .mockImplementation((cb: any) => {
          cb();
          return 0 as any;
        });
    });

    afterEach(() => {
      setTimeoutSpy.mockRestore();
    });

    it('debe devolver todos los elementos ordenados por fecha/timestamp de forma ascendente', async () => {
      const httpService = (service as any).httpService;
      const mockResultPage1 = [
        {
          _id: 't-2',
          tstamp: 1325450000,
          dia: 'Domingo',
          fecha: '01/01/2012 09:35 pm',
          fijo: '999',
          draw: 'Noche',
        },
        {
          _id: 't-1',
          tstamp: 1325420000,
          dia: 'Domingo',
          fecha: '01/01/2012 01:20 pm',
          fijo: '111',
          draw: 'Dia',
        },
      ];

      jest.spyOn(httpService, 'get').mockReturnValue(
        of({
          data: { result: mockResultPage1 },
        }) as any,
      );

      const result = await service.fetchData(2026);

      expect(result.length).toBeGreaterThan(0);
      for (let i = 0; i < result.length - 1; i++) {
        const timeCurrent = (service as any).getTiradaTimestamp(result[i]);
        const timeNext = (service as any).getTiradaTimestamp(result[i + 1]);
        expect(timeCurrent).toBeLessThanOrEqual(timeNext);
      }
    });

    it('debe eliminar duplicados de la misma fecha con el mismo draw (máximo 1 Dia y 1 Noche por fecha)', async () => {
      const httpService = (service as any).httpService;
      const mockResultWithDuplicates = [
        {
          _id: 't-1-dup1',
          tstamp: 1325420000,
          dia: 'Domingo',
          fecha: '01/01/2012 01:20 pm',
          fijo: '111',
          draw: 'Dia',
        },
        {
          _id: 't-1-dup2',
          tstamp: 1325420000,
          dia: 'Domingo',
          fecha: '01/01/2012 01:20 pm',
          fijo: '111',
          draw: 'Dia',
        },
        {
          _id: 't-2-noche',
          tstamp: 1325450000,
          dia: 'Domingo',
          fecha: '01/01/2012 09:35 pm',
          fijo: '999',
          draw: 'Noche',
        },
        {
          _id: 't-2-noche-dup',
          tstamp: 1325450000,
          dia: 'Domingo',
          fecha: '01/01/2012 09:35 pm',
          fijo: '999',
          draw: 'Noche',
        },
      ];

      jest.spyOn(httpService, 'get').mockReturnValue(
        of({
          data: { result: mockResultWithDuplicates },
        }) as any,
      );

      const result = await service.fetchData(2026);

      const jan1Draws = result.filter(
        (r) => (service as any).parseTiradaDate(r.fecha).getDate() === 1,
      );

      expect(jan1Draws.length).toBe(2);
      const draws = jan1Draws.map((d) => d.draw.toLowerCase());
      expect(draws).toContain('dia');
      expect(draws).toContain('noche');
    });
  });

  describe('getNumberHistorySummary', () => {
    it('debe devolver un resumen completo del historial del número', async () => {
      // Configuramos historial para el número '63'
      historyDatabase.set('63', {
        number: '63',
        countNumberNext: { '97': 4, '12': 1 },
        countNumberBefore: { '42': 3, '05': 2 },
        countDecenaNext: { '9': 4, '1': 1 },
        countDecenaBefore: { '4': 3, '0': 2 },
        countUnidadNext: { '7': 4, '2': 1 },
        countUnidadBefore: { '2': 3, '5': 2 },
        lastNumber: 97,
        beforeNumber: 42,
        lastDate: new Date('2026-10-12'),
      });

      const mockPicks: Partial<PickEntity>[] = [
        {
          id: 100,
          _id: 'p-1',
          fechaExacta: new Date('2026-10-12'),
          fecha: new Date('2026-10-12'),
          dia: 'Lunes',
          draw: 'Noche',
          fijo: '163',
          centena: 1,
          decena: 6,
          unidad: 3,
          corrido: '441',
        },
      ];

      (pickRepository.findAndCount as jest.Mock) = jest
        .fn()
        .mockResolvedValue([mockPicks, 1]);

      const summary = await service.getNumberHistorySummary('63');

      expect(summary).toBeDefined();
      expect(summary.number).toBe('63');
      expect(summary.decena).toBe(6);
      expect(summary.unidad).toBe(3);
      expect(summary.lastNumber).toBe(97);
      expect(summary.beforeNumber).toBe(42);
      expect(summary.totalOccurrences).toBe(1);

      // Verificamos resumen de números siguientes (Next)
      expect(summary.nextSummary.totalTransitions).toBe(5);
      expect(summary.nextSummary.mostFrequentNumber).toEqual({
        value: '97',
        count: 4,
        percentage: 80,
      });
      expect(summary.nextSummary.mostFrequentDecena).toEqual({
        value: '9',
        count: 4,
        percentage: 80,
      });

      // Verificamos resumen de números anteriores (Before)
      expect(summary.beforeSummary.totalTransitions).toBe(5);
      expect(summary.beforeSummary.mostFrequentNumber).toEqual({
        value: '42',
        count: 3,
        percentage: 60,
      });

      // Verificamos sorteos recientes
      expect(summary.recentDraws.length).toBe(1);
      expect(summary.recentDraws[0].fijo).toBe('163');
    });

    it('debe normalizar entradas de 3 dígitos (ej. 163 -> 63) y de 1 dígito (ej. 5 -> 05)', async () => {
      (pickRepository.findAndCount as jest.Mock) = jest
        .fn()
        .mockResolvedValue([[], 0]);

      const summary3Digits = await service.getNumberHistorySummary('163');
      expect(summary3Digits.number).toBe('63');

      const summary1Digit = await service.getNumberHistorySummary('5');
      expect(summary1Digit.number).toBe('05');
    });

    it('debe lanzar BadRequestException si el número contiene caracteres no numéricos', async () => {
      await expect(service.getNumberHistorySummary('abc')).rejects.toThrow();
    });
  });

  describe('getConsecutiveNumbersSummary', () => {
    it('debe buscar correctamente números consecutivos (ej. 98 DIA -> 68 NOCHE y 98 NOCHE -> 68 DIA) y resumir números, decenas y unidades posteriores', async () => {
      const mockPicks: Partial<PickEntity>[] = [
        // Secuencia 1: 98 Dia -> 68 Noche (mismo día 2026-10-10) -> 45 Dia (2026-10-11)
        {
          id: 1,
          fechaExacta: new Date('2026-10-10'),
          fecha: new Date('2026-10-10 13:30'),
          draw: 'Dia',
          dia: 'Sábado',
          fijo: '098',
          decena: 9,
          unidad: 8,
          centena: 0,
        },
        {
          id: 2,
          fechaExacta: new Date('2026-10-10'),
          fecha: new Date('2026-10-10 21:45'),
          draw: 'Noche',
          dia: 'Sábado',
          fijo: '168',
          decena: 6,
          unidad: 8,
          centena: 1,
        },
        {
          id: 3,
          fechaExacta: new Date('2026-10-11'),
          fecha: new Date('2026-10-11 13:30'),
          draw: 'Dia',
          dia: 'Domingo',
          fijo: '245',
          decena: 4,
          unidad: 5,
          centena: 2,
        },
        // Secuencia 2: 98 Noche (2026-10-11) -> 68 Dia (2026-10-12) -> 45 Noche (2026-10-12)
        {
          id: 4,
          fechaExacta: new Date('2026-10-11'),
          fecha: new Date('2026-10-11 21:45'),
          draw: 'Noche',
          dia: 'Domingo',
          fijo: '398',
          decena: 9,
          unidad: 8,
          centena: 3,
        },
        {
          id: 5,
          fechaExacta: new Date('2026-10-12'),
          fecha: new Date('2026-10-12 13:30'),
          draw: 'Dia',
          dia: 'Lunes',
          fijo: '468',
          decena: 6,
          unidad: 8,
          centena: 4,
        },
        {
          id: 6,
          fechaExacta: new Date('2026-10-12'),
          fecha: new Date('2026-10-12 21:45'),
          draw: 'Noche',
          dia: 'Lunes',
          fijo: '545',
          decena: 4,
          unidad: 5,
          centena: 5,
        },
        // Sorteo adicional: decena 9 -> 6 pero con diferentes unidades (91 Dia -> 62 Noche -> 12 Dia)
        {
          id: 7,
          fechaExacta: new Date('2026-10-13'),
          fecha: new Date('2026-10-13 13:30'),
          draw: 'Dia',
          dia: 'Martes',
          fijo: '691',
          decena: 9,
          unidad: 1,
          centena: 6,
        },
        {
          id: 8,
          fechaExacta: new Date('2026-10-13'),
          fecha: new Date('2026-10-13 21:45'),
          draw: 'Noche',
          dia: 'Martes',
          fijo: '762',
          decena: 6,
          unidad: 2,
          centena: 7,
        },
        {
          id: 9,
          fechaExacta: new Date('2026-10-14'),
          fecha: new Date('2026-10-14 13:30'),
          draw: 'Dia',
          dia: 'Miércoles',
          fijo: '812',
          decena: 1,
          unidad: 2,
          centena: 8,
        },
        // Sorteo adicional: unidad 8 -> 8 pero con diferentes decenas (18 Noche -> 28 Dia -> 38 Noche)
        {
          id: 10,
          fechaExacta: new Date('2026-10-14'),
          fecha: new Date('2026-10-14 21:45'),
          draw: 'Noche',
          dia: 'Miércoles',
          fijo: '918',
          decena: 1,
          unidad: 8,
          centena: 9,
        },
        {
          id: 11,
          fechaExacta: new Date('2026-10-15'),
          fecha: new Date('2026-10-15 13:30'),
          draw: 'Dia',
          dia: 'Jueves',
          fijo: '028',
          decena: 2,
          unidad: 8,
          centena: 0,
        },
        {
          id: 12,
          fechaExacta: new Date('2026-10-15'),
          fecha: new Date('2026-10-15 21:45'),
          draw: 'Noche',
          dia: 'Jueves',
          fijo: '138',
          decena: 3,
          unidad: 8,
          centena: 1,
        },
      ];

      (pickRepository.find as jest.Mock) = jest
        .fn()
        .mockResolvedValue(mockPicks);

      const result = await service.getConsecutiveNumbersSummary('98', '68');

      expect(result).toBeDefined();
      expect(result.query.firstNumber).toBe('98');
      expect(result.query.secondNumber).toBe('68');
      expect(result.query.firstDecena).toBe(9);
      expect(result.query.firstUnidad).toBe(8);
      expect(result.query.secondDecena).toBe(6);
      expect(result.query.secondUnidad).toBe(8);

      // 1. Resumen de Números Consecutivos (98 -> 68)
      expect(result.numberSummary.totalOccurrences).toBe(2);
      expect(result.numberSummary.totalWithNextDraw).toBe(2);
      expect(result.numberSummary.mostFrequentNextNumber).toEqual({
        value: '45',
        count: 2,
        percentage: 100,
      });
      expect(result.numberSummary.mostFrequentNextDecena).toEqual({
        value: '4',
        count: 2,
        percentage: 100,
      });
      expect(result.numberSummary.mostFrequentNextUnidad).toEqual({
        value: '5',
        count: 2,
        percentage: 100,
      });
      expect(result.numberSummary.occurrences.length).toBe(2);

      // 2. Resumen de Decenas Consecutivas (9 -> 6)
      // Debe incluir: 98->68, 98->68, y 91->62 = 3 ocurrencias
      expect(result.decenaSummary.totalOccurrences).toBe(3);
      expect(result.decenaSummary.mostFrequentNextDecena).toEqual({
        value: '4',
        count: 2,
        percentage: 66.67,
      });

      // 3. Resumen de Unidades Consecutivas (8 -> 8)
      // Debe incluir: 98->68, 98->68, 18->28, y 28->38 = 4 ocurrencias (3 de ellas con sorteo posterior)
      expect(result.unidadSummary.totalOccurrences).toBe(4);
      expect(result.unidadSummary.totalWithNextDraw).toBe(3);
      expect(result.unidadSummary.mostFrequentNextUnidad).toEqual({
        value: '5',
        count: 2,
        percentage: 66.67,
      });
    });

    it('debe normalizar entradas de 3 dígitos y 1 dígito', async () => {
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue([]);

      const result = await service.getConsecutiveNumbersSummary('198', '8');
      expect(result.query.firstNumber).toBe('98');
      expect(result.query.secondNumber).toBe('08');
      expect(result.query.firstDecena).toBe(9);
      expect(result.query.secondDecena).toBe(0);
      expect(result.query.secondUnidad).toBe(8);
    });

    it('debe lanzar BadRequestException si falta algún número o no son numéricos', async () => {
      await expect(
        service.getConsecutiveNumbersSummary('', '68'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getConsecutiveNumbersSummary('98', undefined),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getConsecutiveNumbersSummary('abc', '68'),
      ).rejects.toThrow(BadRequestException);
    });

    it('no debe considerar consecutivos sorteos que no coincidan en turnos ni fechas contiguas', async () => {
      const nonConsecutivePicks: Partial<PickEntity>[] = [
        // Dos sorteos Dia en días consecutivos (salteando Noche)
        {
          id: 1,
          fechaExacta: new Date('2026-10-10'),
          fecha: new Date('2026-10-10 13:30'),
          draw: 'Dia',
          fijo: '098',
          decena: 9,
          unidad: 8,
        },
        {
          id: 2,
          fechaExacta: new Date('2026-10-11'),
          fecha: new Date('2026-10-11 13:30'),
          draw: 'Dia',
          fijo: '068',
          decena: 6,
          unidad: 8,
        },
      ];

      (pickRepository.find as jest.Mock) = jest
        .fn()
        .mockResolvedValue(nonConsecutivePicks);

      const result = await service.getConsecutiveNumbersSummary('98', '68');
      expect(result.numberSummary.totalOccurrences).toBe(0);
      expect(result.decenaSummary.totalOccurrences).toBe(0);
      expect(result.unidadSummary.totalOccurrences).toBe(0);
    });

    it('debe filtrar el desenlace D3 por turno con targetDraw (dia)', async () => {
      const mockPicks: Partial<PickEntity>[] = [
        { id: 1, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 13:30'), draw: 'Dia', dia: 'Sábado', fijo: '098', decena: 9, unidad: 8, centena: 0 },
        { id: 2, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 21:45'), draw: 'Noche', dia: 'Sábado', fijo: '168', decena: 6, unidad: 8, centena: 1 },
        // D3 candidate: Noche 45 (no debe contar con targetDraw=dia)
        { id: 3, fechaExacta: new Date('2026-10-11'), fecha: new Date('2026-10-11 21:45'), draw: 'Noche', dia: 'Domingo', fijo: '245', decena: 4, unidad: 5, centena: 2 },
      ];
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue(mockPicks);

      const all = await service.getConsecutiveNumbersSummary('98', '68');
      expect(all.query.targetDraw).toBe('all');
      expect(all.numberSummary.totalWithNextDraw).toBe(1);

      const diaOnly = await service.getConsecutiveNumbersSummary('98', '68', 'dia');
      expect(diaOnly.query.targetDraw).toBe('dia');
      expect(diaOnly.numberSummary.totalWithNextDraw).toBe(0);

      const nocheOnly = await service.getConsecutiveNumbersSummary('98', '68', 'noche');
      expect(nocheOnly.query.targetDraw).toBe('noche');
      expect(nocheOnly.numberSummary.totalWithNextDraw).toBe(1);
      expect(nocheOnly.numberSummary.mostFrequentNextNumber?.value).toBe('45');
    });

    it('debe lanzar BadRequestException si targetDraw no es válido', async () => {
      await expect(
        service.getConsecutiveNumbersSummary('98', '68', 'tarde'),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe calcular el semáforo de confianza según el tamaño muestral', async () => {
      const mockPicks: Partial<PickEntity>[] = [
        { id: 1, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 13:30'), draw: 'Dia', dia: 'Sábado', fijo: '098', decena: 9, unidad: 8, centena: 0 },
        { id: 2, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 21:45'), draw: 'Noche', dia: 'Sábado', fijo: '168', decena: 6, unidad: 8, centena: 1 },
        { id: 3, fechaExacta: new Date('2026-10-11'), fecha: new Date('2026-10-11 13:30'), draw: 'Dia', dia: 'Domingo', fijo: '245', decena: 4, unidad: 5, centena: 2 },
      ];
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue(mockPicks);

      const result = await service.getConsecutiveNumbersSummary('98', '68');
      // 2 transiciones exactas -> LOW; 2 en decenas/unidades -> LOW.
      expect(result.sampleConfidence.number).toBe('LOW');
      expect(result.sampleConfidence.decena).toBe('LOW');
      expect(result.sampleConfidence.unidad).toBe('LOW');

      const empty = await service.getConsecutiveNumbersSummary('11', '22');
      expect(empty.sampleConfidence.number).toBe('NONE');
    });

    it('debe construir candidatos convergentes con score ponderado y triple match', async () => {
      // Construye 3 pares 98->68 cuyo desenlace es 68: la decena líder es 6,
      // la unidad líder es 8 y el exacto 68 ya tiene antecedente -> triple.
      const mockPicks: Partial<PickEntity>[] = [
        { id: 1, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 13:30'), draw: 'Dia', dia: 'Sábado', fijo: '098', decena: 9, unidad: 8, centena: 0 },
        { id: 2, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 21:45'), draw: 'Noche', dia: 'Sábado', fijo: '168', decena: 6, unidad: 8, centena: 1 },
        { id: 3, fechaExacta: new Date('2026-10-11'), fecha: new Date('2026-10-11 13:30'), draw: 'Dia', dia: 'Domingo', fijo: '268', decena: 6, unidad: 8, centena: 2 },
        { id: 4, fechaExacta: new Date('2026-10-11'), fecha: new Date('2026-10-11 21:45'), draw: 'Noche', dia: 'Domingo', fijo: '398', decena: 9, unidad: 8, centena: 3 },
        { id: 5, fechaExacta: new Date('2026-10-12'), fecha: new Date('2026-10-12 13:30'), draw: 'Dia', dia: 'Lunes', fijo: '468', decena: 6, unidad: 8, centena: 4 },
        { id: 6, fechaExacta: new Date('2026-10-12'), fecha: new Date('2026-10-12 21:45'), draw: 'Noche', dia: 'Lunes', fijo: '568', decena: 6, unidad: 8, centena: 5 },
      ];
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue(mockPicks);

      const result = await service.getConsecutiveNumbersSummary('98', '68');
      const insights = result.decisionInsights;
      expect(insights.candidates.length).toBeGreaterThan(0);
      const top = insights.candidates[0];
      // Score = 0.45*P(dec=6) + 0.45*P(uni=8) + 0.10*P(exacto=68)
      // = 0.45*100 + 0.45*100 + 0.10*100 = 100
      expect(top.terminal).toBe('68');
      expect(top.score).toBe(100);
      expect(top.isTripleMatch).toBe(true);
      expect(insights.isActiveInLatestDraw).toBe(true);
    });

    it('isActiveInLatestDraw es false cuando el par ya tiene desenlace', async () => {
      const mockPicks: Partial<PickEntity>[] = [
        { id: 1, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 13:30'), draw: 'Dia', dia: 'Sábado', fijo: '098', decena: 9, unidad: 8, centena: 0 },
        { id: 2, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 21:45'), draw: 'Noche', dia: 'Sábado', fijo: '168', decena: 6, unidad: 8, centena: 1 },
        { id: 3, fechaExacta: new Date('2026-10-11'), fecha: new Date('2026-10-11 13:30'), draw: 'Dia', dia: 'Domingo', fijo: '245', decena: 4, unidad: 5, centena: 2 },
      ];
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue(mockPicks);

      const result = await service.getConsecutiveNumbersSummary('98', '68');
      expect(result.decisionInsights.isActiveInLatestDraw).toBe(false);
    });
  });

  describe('getDaySummary', () => {
    const mockPicksForDays: Partial<PickEntity>[] = [
      // Lunes 2026-10-12 Dia: fijo 163 (num 63, dec 6, uni 3)
      {
        id: 1,
        fechaExacta: new Date('2026-10-12'),
        fecha: new Date('2026-10-12 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '163',
        centena: 1,
        decena: 6,
        unidad: 3,
      },
      // Lunes 2026-10-12 Noche: fijo 263 (num 63, dec 6, uni 3)
      {
        id: 2,
        fechaExacta: new Date('2026-10-12'),
        fecha: new Date('2026-10-12 21:45'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '263',
        centena: 2,
        decena: 6,
        unidad: 3,
      },
      // Lunes 2026-10-19 Dia: fijo 363 (num 63, dec 6, uni 3)
      {
        id: 3,
        fechaExacta: new Date('2026-10-19'),
        fecha: new Date('2026-10-19 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '363',
        centena: 3,
        decena: 6,
        unidad: 3,
      },
      // Lunes 2026-10-19 Noche: fijo 497 (num 97, dec 9, uni 7)
      {
        id: 4,
        fechaExacta: new Date('2026-10-19'),
        fecha: new Date('2026-10-19 21:45'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '497',
        centena: 4,
        decena: 9,
        unidad: 7,
      },
      // Lunes 2026-10-26 Dia: fijo 597 (num 97, dec 9, uni 7)
      {
        id: 5,
        fechaExacta: new Date('2026-10-26'),
        fecha: new Date('2026-10-26 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '597',
        centena: 5,
        decena: 9,
        unidad: 7,
      },
      // Lunes 2026-10-26 Noche: fijo 005 (num 05, dec 0, uni 5)
      {
        id: 6,
        fechaExacta: new Date('2026-10-26'),
        fecha: new Date('2026-10-26 21:45'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '005',
        centena: 0,
        decena: 0,
        unidad: 5,
      },
      // Duplicado idéntico de Lunes 2026-10-26 Noche (debe ser deduplicado)
      {
        id: 7,
        fechaExacta: new Date('2026-10-26'),
        fecha: new Date('2026-10-26 21:45'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '005',
        centena: 0,
        decena: 0,
        unidad: 5,
      },
      // Martes 2026-10-13 Dia: fijo 163 (NO debe ser incluido en Lunes)
      {
        id: 8,
        fechaExacta: new Date('2026-10-13'),
        fecha: new Date('2026-10-13 13:30'),
        dia: 'Martes',
        draw: 'Dia',
        fijo: '163',
        centena: 1,
        decena: 6,
        unidad: 3,
      },
    ];

    beforeEach(() => {
      (pickRepository.find as jest.Mock) = jest
        .fn()
        .mockResolvedValue(mockPicksForDays);
    });

    it('debe devolver los 10 números que más aparecen, las 5 decenas y las 5 unidades para un día de la semana', async () => {
      const result = await service.getDaySummary('lunes');

      expect(result).toBeDefined();
      expect(result.day).toBe('Lunes');
      expect(result.dayOfWeek).toBe(1);
      expect(result.totalDraws).toBe(6); // 6 tiradas únicas de Lunes (la duplicada se descartó)

      // Verificamos top números (máximo 10)
      expect(result.topNumbers.length).toBeLessThanOrEqual(10);
      expect(result.topNumbers[0].number).toBe('63');
      expect(result.topNumbers[0].count).toBe(3);
      expect(result.topNumbers[0].percentage).toBe(50); // 3 / 6 * 100

      expect(result.topNumbers[1].number).toBe('97');
      expect(result.topNumbers[1].count).toBe(2);
      expect(result.topNumbers[1].percentage).toBe(33.33); // 2 / 6 * 100

      expect(result.topNumbers[2].number).toBe('05');
      expect(result.topNumbers[2].count).toBe(1);
      expect(result.topNumbers[2].percentage).toBe(16.67); // 1 / 6 * 100

      // Verificamos top decenas (máximo 5)
      expect(result.topDecenas.length).toBeLessThanOrEqual(5);
      expect(result.topDecenas[0].decena).toBe(6);
      expect(result.topDecenas[0].count).toBe(3);
      expect(result.topDecenas[0].percentage).toBe(50);

      expect(result.topDecenas[1].decena).toBe(9);
      expect(result.topDecenas[1].count).toBe(2);
      expect(result.topDecenas[1].percentage).toBe(33.33);

      expect(result.topDecenas[2].decena).toBe(0);
      expect(result.topDecenas[2].count).toBe(1);
      expect(result.topDecenas[2].percentage).toBe(16.67);

      // Verificamos top unidades (máximo 5)
      expect(result.topUnidades.length).toBeLessThanOrEqual(5);
      expect(result.topUnidades[0].unidad).toBe(3);
      expect(result.topUnidades[0].count).toBe(3);
      expect(result.topUnidades[0].percentage).toBe(50);

      expect(result.topUnidades[1].unidad).toBe(7);
      expect(result.topUnidades[1].count).toBe(2);
      expect(result.topUnidades[1].percentage).toBe(33.33);

      expect(result.topUnidades[2].unidad).toBe(5);
      expect(result.topUnidades[2].count).toBe(1);
      expect(result.topUnidades[2].percentage).toBe(16.67);

      // Verificamos más frecuentes
      expect(result.mostFrequentNumber?.number).toBe('63');
      expect(result.mostFrequentDecena?.decena).toBe(6);
      expect(result.mostFrequentUnidad?.unidad).toBe(3);
    });

    it('debe admitir variaciones del nombre del día (acentos, mayúsculas, inglés, números)', async () => {
      const res1 = await service.getDaySummary('LUNES');
      expect(res1.day).toBe('Lunes');

      const res2 = await service.getDaySummary('monday');
      expect(res2.day).toBe('Lunes');

      const res3 = await service.getDaySummary('1');
      expect(res3.day).toBe('Lunes');

      const res4 = await service.getDaySummary('miércoles');
      expect(res4.day).toBe('Miércoles');

      const res5 = await service.getDaySummary('miercoles');
      expect(res5.day).toBe('Miércoles');

      const res6 = await service.getDaySummary('sábado');
      expect(res6.day).toBe('Sábado');

      const res7 = await service.getDaySummary('sabado');
      expect(res7.day).toBe('Sábado');

      const res8 = await service.getDaySummary('domingo');
      expect(res8.day).toBe('Domingo');

      const res9 = await service.getDaySummary('0');
      expect(res9.day).toBe('Domingo');

      const res10 = await service.getDaySummary('7');
      expect(res10.day).toBe('Domingo');
    });

    it('debe permitir filtrar por turno de sorteo (draw: DIA o NOCHE)', async () => {
      const resDia = await service.getDaySummary('lunes', 'dia');
      // Solo las tiradas de Dia: id 1 (63), id 3 (63), id 5 (97) = total 3
      expect(resDia.totalDraws).toBe(3);
      expect(resDia.drawFilter).toBe('DIA');
      expect(resDia.topNumbers[0].number).toBe('63');
      expect(resDia.topNumbers[0].count).toBe(2);

      const resNoche = await service.getDaySummary('lunes', 'noche');
      // Solo las tiradas de Noche: id 2 (63), id 4 (97), id 6 (05) = total 3
      expect(resNoche.totalDraws).toBe(3);
      expect(resNoche.drawFilter).toBe('NOCHE');
    });

    it('debe lanzar BadRequestException si el día no se proporciona o no es válido', async () => {
      await expect(service.getDaySummary('')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDaySummary(undefined)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDaySummary('invalido')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDaySummary('99')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('debe manejar correctamente cuando no hay sorteos para el día consultado', async () => {
      const result = await service.getDaySummary('domingo');
      expect(result.day).toBe('Domingo');
      expect(result.totalDraws).toBe(0);
      expect(result.topNumbers).toEqual([]);
      expect(result.topDecenas).toEqual([]);
      expect(result.topUnidades).toEqual([]);
      expect(result.mostFrequentNumber).toBeNull();
      expect(result.mostFrequentDecena).toBeNull();
      expect(result.mostFrequentUnidad).toBeNull();
    });
  });

  describe('getDateSummary', () => {
    const mockPicksForDates: Partial<PickEntity>[] = [
      // 2024-01-02 Dia: fijo 112 (num 12, dec 1, uni 2) -> Mes 1, Dia 2
      {
        id: 101,
        fechaExacta: new Date('2024-01-02'),
        fecha: new Date('2024-01-02 13:30'),
        dia: 'Martes',
        draw: 'Dia',
        fijo: '112',
        centena: 1,
        decena: 1,
        unidad: 2,
      },
      // 2025-01-02 Noche: fijo 212 (num 12, dec 1, uni 2) -> Mes 1, Dia 2
      {
        id: 102,
        fechaExacta: new Date('2025-01-02'),
        fecha: new Date('2025-01-02 21:45'),
        dia: 'Jueves',
        draw: 'Noche',
        fijo: '212',
        centena: 2,
        decena: 1,
        unidad: 2,
      },
      // 2026-01-02 Dia: fijo 345 (num 45, dec 4, uni 5) -> Mes 1, Dia 2
      {
        id: 103,
        fechaExacta: new Date('2026-01-02'),
        fecha: new Date('2026-01-02 13:30'),
        dia: 'Viernes',
        draw: 'Dia',
        fijo: '345',
        centena: 3,
        decena: 4,
        unidad: 5,
      },
      // 2026-01-03 Dia: fijo 112 (num 12, dec 1, uni 2) -> Mes 1, Dia 3
      {
        id: 104,
        fechaExacta: new Date('2026-01-03'),
        fecha: new Date('2026-01-03 13:30'),
        dia: 'Sábado',
        draw: 'Dia',
        fijo: '112',
        centena: 1,
        decena: 1,
        unidad: 2,
      },
      // 2026-02-02 Dia: fijo 412 (num 12, dec 1, uni 2) -> Mes 2, Dia 2
      {
        id: 105,
        fechaExacta: new Date('2026-02-02'),
        fecha: new Date('2026-02-02 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '412',
        centena: 4,
        decena: 1,
        unidad: 2,
      },
    ];

    beforeEach(() => {
      (pickRepository.find as jest.Mock) = jest
        .fn()
        .mockResolvedValue(mockPicksForDates);
    });

    it('debe devolver el resumen cuando se pasa mes y dia (ej. mes: 1, dia: 2)', async () => {
      const result = await service.getDateSummary('1', '2');

      expect(result).toBeDefined();
      expect(result.month).toBe(1);
      expect(result.monthName).toBe('Enero');
      expect(result.day).toBe(2);
      expect(result.queryType).toBe('MONTH_AND_DAY');
      expect(result.totalDraws).toBe(3); // Solo los 3 sorteos del 2 de Enero

      // Verificamos números más frecuentes
      expect(result.topNumbers[0].number).toBe('12');
      expect(result.topNumbers[0].count).toBe(2);
      expect(result.topNumbers[0].percentage).toBe(66.67);

      expect(result.topNumbers[1].number).toBe('45');
      expect(result.topNumbers[1].count).toBe(1);
      expect(result.topNumbers[1].percentage).toBe(33.33);

      // Verificamos decenas
      expect(result.topDecenas[0].decena).toBe(1);
      expect(result.topDecenas[0].count).toBe(2);

      // Verificamos unidades
      expect(result.topUnidades[0].unidad).toBe(2);
      expect(result.topUnidades[0].count).toBe(2);

      expect(result.mostFrequentNumber?.number).toBe('12');
      expect(result.mostFrequentDecena?.decena).toBe(1);
      expect(result.mostFrequentUnidad?.unidad).toBe(2);
    });

    it('debe devolver el resumen de todo el mes cuando solo se pasa mes (ej. mes: 1)', async () => {
      const result = await service.getDateSummary('1', undefined);

      expect(result).toBeDefined();
      expect(result.month).toBe(1);
      expect(result.monthName).toBe('Enero');
      expect(result.day).toBeNull();
      expect(result.queryType).toBe('MONTH_ONLY');
      expect(result.totalDraws).toBe(4); // Todos los sorteos de Enero (sin importar el día ni año)

      expect(result.topNumbers[0].number).toBe('12');
      expect(result.topNumbers[0].count).toBe(3); // 2 del día 2 + 1 del día 3
      expect(result.topNumbers[0].percentage).toBe(75);
    });

    it('debe devolver el resumen de todo el día cuando solo se pasa dia (ej. dia: 2)', async () => {
      const result = await service.getDateSummary(undefined, '2');

      expect(result).toBeDefined();
      expect(result.month).toBeNull();
      expect(result.monthName).toBeNull();
      expect(result.day).toBe(2);
      expect(result.queryType).toBe('DAY_ONLY');
      expect(result.totalDraws).toBe(4); // Los 3 sorteos del 2 de Enero + el 1 sorteo del 2 de Febrero

      expect(result.topNumbers[0].number).toBe('12');
      expect(result.topNumbers[0].count).toBe(3);
      expect(result.topNumbers[0].percentage).toBe(75);
    });

    it('debe admitir nombres de meses (ej. "enero", "febrero", "january")', async () => {
      const resEnero = await service.getDateSummary('enero', '2');
      expect(resEnero.month).toBe(1);
      expect(resEnero.monthName).toBe('Enero');

      const resFeb = await service.getDateSummary('febrero', undefined);
      expect(resFeb.month).toBe(2);
      expect(resFeb.monthName).toBe('Febrero');
      expect(resFeb.totalDraws).toBe(1);
    });

    it('debe permitir filtrar por turno de sorteo (draw: DIA o NOCHE)', async () => {
      const resDia = await service.getDateSummary('1', '2', 'dia');
      expect(resDia.totalDraws).toBe(2); // Los 2 sorteos de Dia del 2 de Enero
      expect(resDia.drawFilter).toBe('DIA');

      const resNoche = await service.getDateSummary('1', '2', 'noche');
      expect(resNoche.totalDraws).toBe(1); // El sorteo de Noche del 2 de Enero
      expect(resNoche.drawFilter).toBe('NOCHE');
    });

    it('debe lanzar BadRequestException si no se pasa ni mes ni día, o si tienen valores inválidos', async () => {
      await expect(
        service.getDateSummary(undefined, undefined),
      ).rejects.toThrow(BadRequestException);
      await expect(service.getDateSummary('', '')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDateSummary('13', '2')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDateSummary('0', '2')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDateSummary('1', '32')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDateSummary('1', '0')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getDateSummary('febrero', '30')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('debe manejar cuando no hay coincidencias (totalDraws: 0)', async () => {
      const result = await service.getDateSummary('12', '25');
      expect(result.totalDraws).toBe(0);
      expect(result.topNumbers).toEqual([]);
      expect(result.topDecenas).toEqual([]);
      expect(result.topUnidades).toEqual([]);
      expect(result.mostFrequentNumber).toBeNull();
      expect(result.mostFrequentDecena).toBeNull();
      expect(result.mostFrequentUnidad).toBeNull();
    });
  });

  describe('getRecentDaysSummary', () => {
    // 10 días de tiradas (2 tiradas por día, Dia y Noche) desde 2026-10-05 hasta 2026-10-14
    const mockPicksForRecentDays = [
      // 2026-10-05: Dia: 120 (dec 2, uni 0), Noche: 344 (dec 4, uni 4 - doble)
      {
        id: 1,
        fechaExacta: new Date('2026-10-05'),
        fecha: new Date('2026-10-05 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '120',
        centena: 1,
        decena: 2,
        unidad: 0,
      },
      {
        id: 2,
        fechaExacta: new Date('2026-10-05'),
        fecha: new Date('2026-10-05 21:30'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '344',
        centena: 3,
        decena: 4,
        unidad: 4,
      },

      // 2026-10-06: Dia: 562 (dec 6, uni 2), Noche: 782 (dec 8, uni 2)
      {
        id: 3,
        fechaExacta: new Date('2026-10-06'),
        fecha: new Date('2026-10-06 13:30'),
        dia: 'Martes',
        draw: 'Dia',
        fijo: '562',
        centena: 5,
        decena: 6,
        unidad: 2,
      },
      {
        id: 4,
        fechaExacta: new Date('2026-10-06'),
        fecha: new Date('2026-10-06 21:30'),
        dia: 'Martes',
        draw: 'Noche',
        fijo: '782',
        centena: 7,
        decena: 8,
        unidad: 2,
      },

      // 2026-10-07: Dia: 901 (dec 0, uni 1), Noche: 234 (dec 3, uni 4)
      {
        id: 5,
        fechaExacta: new Date('2026-10-07'),
        fecha: new Date('2026-10-07 13:30'),
        dia: 'Miércoles',
        draw: 'Dia',
        fijo: '901',
        centena: 9,
        decena: 0,
        unidad: 1,
      },
      {
        id: 6,
        fechaExacta: new Date('2026-10-07'),
        fecha: new Date('2026-10-07 21:30'),
        dia: 'Miércoles',
        draw: 'Noche',
        fijo: '234',
        centena: 2,
        decena: 3,
        unidad: 4,
      },

      // 2026-10-08: Dia: 456 (dec 5, uni 6), Noche: 677 (dec 7, uni 7 - doble)
      {
        id: 7,
        fechaExacta: new Date('2026-10-08'),
        fecha: new Date('2026-10-08 13:30'),
        dia: 'Jueves',
        draw: 'Dia',
        fijo: '456',
        centena: 4,
        decena: 5,
        unidad: 6,
      },
      {
        id: 8,
        fechaExacta: new Date('2026-10-08'),
        fecha: new Date('2026-10-08 21:30'),
        dia: 'Jueves',
        draw: 'Noche',
        fijo: '677',
        centena: 6,
        decena: 7,
        unidad: 7,
      },

      // 2026-10-09: Dia: 890 (dec 9, uni 0), Noche: 112 (dec 1, uni 2)
      {
        id: 9,
        fechaExacta: new Date('2026-10-09'),
        fecha: new Date('2026-10-09 13:30'),
        dia: 'Viernes',
        draw: 'Dia',
        fijo: '890',
        centena: 8,
        decena: 9,
        unidad: 0,
      },
      {
        id: 10,
        fechaExacta: new Date('2026-10-09'),
        fecha: new Date('2026-10-09 21:30'),
        dia: 'Viernes',
        draw: 'Noche',
        fijo: '112',
        centena: 1,
        decena: 1,
        unidad: 2,
      },

      // 2026-10-10: Dia: 345 (dec 4, uni 5), Noche: 567 (dec 6, uni 7)
      {
        id: 11,
        fechaExacta: new Date('2026-10-10'),
        fecha: new Date('2026-10-10 13:30'),
        dia: 'Sábado',
        draw: 'Dia',
        fijo: '345',
        centena: 3,
        decena: 4,
        unidad: 5,
      },
      {
        id: 12,
        fechaExacta: new Date('2026-10-10'),
        fecha: new Date('2026-10-10 21:30'),
        dia: 'Sábado',
        draw: 'Noche',
        fijo: '567',
        centena: 5,
        decena: 6,
        unidad: 7,
      },

      // 2026-10-11: Dia: 789 (dec 8, uni 9), Noche: 902 (dec 0, uni 2)
      {
        id: 13,
        fechaExacta: new Date('2026-10-11'),
        fecha: new Date('2026-10-11 13:30'),
        dia: 'Domingo',
        draw: 'Dia',
        fijo: '789',
        centena: 7,
        decena: 8,
        unidad: 9,
      },
      {
        id: 14,
        fechaExacta: new Date('2026-10-11'),
        fecha: new Date('2026-10-11 21:30'),
        dia: 'Domingo',
        draw: 'Noche',
        fijo: '902',
        centena: 9,
        decena: 0,
        unidad: 2,
      },

      // 2026-10-12: Dia: 211 (dec 1, uni 1 - doble), Noche: 432 (dec 3, uni 2)
      {
        id: 15,
        fechaExacta: new Date('2026-10-12'),
        fecha: new Date('2026-10-12 13:30'),
        dia: 'Lunes',
        draw: 'Dia',
        fijo: '211',
        centena: 2,
        decena: 1,
        unidad: 1,
      },
      {
        id: 16,
        fechaExacta: new Date('2026-10-12'),
        fecha: new Date('2026-10-12 21:30'),
        dia: 'Lunes',
        draw: 'Noche',
        fijo: '432',
        centena: 4,
        decena: 3,
        unidad: 2,
      },

      // 2026-10-13: Dia: 654 (dec 5, uni 4), Noche: 877 (dec 7, uni 7 - doble)
      {
        id: 17,
        fechaExacta: new Date('2026-10-13'),
        fecha: new Date('2026-10-13 13:30'),
        dia: 'Martes',
        draw: 'Dia',
        fijo: '654',
        centena: 6,
        decena: 5,
        unidad: 4,
      },
      {
        id: 18,
        fechaExacta: new Date('2026-10-13'),
        fecha: new Date('2026-10-13 21:30'),
        dia: 'Martes',
        draw: 'Noche',
        fijo: '877',
        centena: 8,
        decena: 7,
        unidad: 7,
      },

      // 2026-10-14: Dia: 142 (dec 4, uni 2), Noche: 355 (dec 5, uni 5 - doble)
      {
        id: 19,
        fechaExacta: new Date('2026-10-14'),
        fecha: new Date('2026-10-14 13:30'),
        dia: 'Miércoles',
        draw: 'Dia',
        fijo: '142',
        centena: 1,
        decena: 4,
        unidad: 2,
      },
      {
        id: 20,
        fechaExacta: new Date('2026-10-14'),
        fecha: new Date('2026-10-14 21:30'),
        dia: 'Miércoles',
        draw: 'Noche',
        fijo: '355',
        centena: 3,
        decena: 5,
        unidad: 5,
      },
    ];

    beforeEach(() => {
      (pickRepository.find as jest.Mock) = jest
        .fn()
        .mockResolvedValue(mockPicksForRecentDays);
    });

    it('debe devolver por defecto 7 días de resumen si no se especifica parámetro', async () => {
      const result = await service.getRecentDaysSummary();

      expect(result).toBeDefined();
      expect(result.daysRequested).toBe(7);
      expect(result.daysFound).toBe(7);
      expect(result.startDate).toBe('2026-10-08');
      expect(result.endDate).toBe('2026-10-14');
      expect(result.totalDraws).toBe(14); // 7 días x 2 sorteos = 14 tiradas

      // Comportamiento de decenas
      expect(result.decenas).toBeDefined();
      expect(result.decenas.total).toBe(14);
      expect(result.decenas.allDecenas.length).toBe(10);
      expect(result.decenas.digitsDetail.length).toBe(10);
      expect(result.decenas.parity).toBeDefined();
      expect(result.decenas.parity.even + result.decenas.parity.odd).toBe(14);

      // Comportamiento de unidades
      expect(result.unidades).toBeDefined();
      expect(result.unidades.total).toBe(14);
      expect(result.unidades.allUnidades.length).toBe(10);
      expect(result.unidades.digitsDetail.length).toBe(10);
      expect(result.unidades.parity).toBeDefined();
      expect(result.unidades.parity.even + result.unidades.parity.odd).toBe(14);

      // Dobles en el período
      expect(result.doubles).toBeDefined();
      expect(result.doubles.total).toBeGreaterThanOrEqual(1);

      // Top números
      expect(result.topNumbers.length).toBeGreaterThan(0);
      expect(result.mostFrequentNumber).toBeDefined();

      // Desglose diario
      expect(result.dailyBreakdown.length).toBe(7);
      expect(result.dailyBreakdown[0].date).toBe('2026-10-14'); // más reciente primero

      // Tiradas recientes
      expect(result.recentDraws.length).toBe(10);
    });

    it('debe calcular correctamente el atraso (drawsSinceLastSeen) y los pares para decenas y unidades', async () => {
      const result = await service.getRecentDaysSummary(7);

      // El último sorteo en 2026-10-14 Noche es id 20: fijo 355 (dec 5, uni 5)
      // Por tanto, la decena 5 y la unidad 5 tienen drawsSinceLastSeen = 0
      const dec5Detail = result.decenas.digitsDetail.find((d) => d.digit === 5);
      expect(dec5Detail).toBeDefined();
      expect(dec5Detail?.drawsSinceLastSeen).toBe(0);
      expect(dec5Detail?.lastSeenDate).toBe('2026-10-14');
      expect(dec5Detail?.lastSeenDraw).toBe('NOCHE');

      const uni5Detail = result.unidades.digitsDetail.find(
        (u) => u.digit === 5,
      );
      expect(uni5Detail).toBeDefined();
      expect(uni5Detail?.drawsSinceLastSeen).toBe(0);
      expect(uni5Detail?.lastSeenDate).toBe('2026-10-14');
      expect(uni5Detail?.lastSeenDraw).toBe('NOCHE');

      // Comprobar que pairs en decena 5 contiene las unidades con las que salió
      expect(dec5Detail?.pairs.length).toBeGreaterThan(0);
      const dec5PairsSum = dec5Detail?.pairs.reduce(
        (acc, p) => acc + p.count,
        0,
      );
      expect(dec5PairsSum).toBe(dec5Detail?.count);
    });

    it('debe admitir un rango personalizado de días (ej. 10 días)', async () => {
      const result = await service.getRecentDaysSummary(10);

      expect(result.daysRequested).toBe(10);
      expect(result.daysFound).toBe(10);
      expect(result.startDate).toBe('2026-10-05');
      expect(result.endDate).toBe('2026-10-14');
      expect(result.totalDraws).toBe(20);
      expect(result.dailyBreakdown.length).toBe(10);
    });

    it('debe permitir filtrar por turno de sorteo (draw: DIA o NOCHE)', async () => {
      const resDia = await service.getRecentDaysSummary(7, 'dia');
      expect(resDia.drawFilter).toBe('DIA');
      expect(resDia.totalDraws).toBe(7); // 1 tirada de Dia por cada uno de los 7 días
      expect(
        resDia.recentDraws.every((d) => d.draw.toLowerCase().startsWith('dia')),
      ).toBe(true);

      const resNoche = await service.getRecentDaysSummary(7, 'noche');
      expect(resNoche.drawFilter).toBe('NOCHE');
      expect(resNoche.totalDraws).toBe(7); // 1 tirada de Noche por cada uno de los 7 días
      expect(
        resNoche.recentDraws.every((d) =>
          d.draw.toLowerCase().startsWith('noche'),
        ),
      ).toBe(true);
    });

    it('debe validar que los días estén dentro del rango permitido (7 a 180)', async () => {
      await expect(service.getRecentDaysSummary(6)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getRecentDaysSummary(0)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getRecentDaysSummary(-5)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getRecentDaysSummary(366)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getRecentDaysSummary('abc')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.getRecentDaysSummary('7.5')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('debe manejar adecuadamente cuando la base de datos está vacía (0 tiradas)', async () => {
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue([]);

      const result = await service.getRecentDaysSummary(7);

      expect(result.totalDraws).toBe(0);
      expect(result.daysFound).toBe(0);
      expect(result.startDate).toBeNull();
      expect(result.endDate).toBeNull();
      expect(result.decenas.total).toBe(0);
      expect(result.decenas.allDecenas.length).toBe(10);
      expect(result.decenas.mostFrequent).toBeNull();
      expect(result.unidades.total).toBe(0);
      expect(result.unidades.allUnidades.length).toBe(10);
      expect(result.unidades.mostFrequent).toBeNull();
      expect(result.dailyBreakdown).toEqual([]);
      expect(result.recentDraws).toEqual([]);
    });
  });

  describe('syncFromExternalApi', () => {
    let setTimeoutSpy: jest.SpyInstance;
    beforeEach(() => {
      setTimeoutSpy = jest
        .spyOn(global, 'setTimeout')
        .mockImplementation((cb: any) => {
          cb();
          return 0 as any;
        });
    });
    afterEach(() => {
      setTimeoutSpy.mockRestore();
    });

    const tiradaNueva = (over: Partial<IPickTirada>): IPickTirada => ({
      _id: 't-1',
      tstamp: 1,
      dia: 'Sábado',
      fecha: '10/10/2026 01:30 pm',
      fijo: '098',
      suma: '17',
      corrido: '111',
      corrido1: '222',
      corrido2: '333',
      fireball: '',
      draw: 'Dia',
      id: 'p-1',
      createAt: '',
      updateAt: '',
      rating: [],
      comments: [],
      ...over,
    });

    it('debe devolver un resultado determinista con métricas y contexto de decisión', async () => {
      const httpService = (service as any).httpService;
      makeQueryBuilderMock(pickRepository, null);
      jest.spyOn(httpService, 'get').mockReturnValue(
        of({
          data: {
            result: [
              tiradaNueva({ _id: 't-1', fijo: '098', draw: 'Dia', fecha: '10/10/2026 01:30 pm' }),
              tiradaNueva({ _id: 't-2', fijo: '168', draw: 'Noche', fecha: '10/10/2026 09:45 pm' }),
            ],
          },
        }) as any,
      );
      // BD vacía: no hay tirada previa (findOne de incremental),
      // no existe por _id y find devuelve vacío (sin duplicados lógicos).
      (pickRepository.findOne as jest.Mock) = jest.fn().mockResolvedValue(null);
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue([]);
      (pickRepository.save as jest.Mock) = jest.fn().mockImplementation((e) => Promise.resolve({ ...e, id: 1 }));

      const result = await service.syncFromExternalApi({
        fromDate: '2026-10-10',
        toDate: '2026-10-10',
      });

      expect(result.state).toBe('COMPLETED');
      expect(result.mode).toBe('CUSTOM_RANGE');
      expect(result.metrics.insertedNew).toBe(2);
      expect(result.metrics.skippedExisting).toBe(0);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
      // Contexto de decisión: las 2 últimas tiradas reales.
      expect(result.decisionContext.latestDraw?.fijo).toBe('168');
      expect(result.decisionContext.penultimateDraw?.fijo).toBe('098');
      expect(result.decisionContext.areStrictlyConsecutive).toBe(true);
      // Ãšltima es Noche -> el turno esperado es el Día siguiente.
      expect(result.decisionContext.expectedNextTurn?.expectedDraw).toBe('Dia');
    });

    it('debe contar skippedExisting cuando la tirada ya existe por _id', async () => {
      const httpService = (service as any).httpService;
      jest.spyOn(httpService, 'get').mockReturnValue(
        of({
          data: {
            result: [tiradaNueva({ _id: 't-existe', fijo: '098', draw: 'Dia' })],
          },
        }) as any,
      );
      (pickRepository.findOne as jest.Mock) = jest
        .fn()
        .mockResolvedValue({ id: 9 } as any);

      const result = await service.syncFromExternalApi({
        fromDate: '2026-10-10',
        toDate: '2026-10-10',
      });

      expect(result.metrics.insertedNew).toBe(0);
      expect(result.metrics.skippedExisting).toBe(1);
      expect(pickRepository.save).not.toHaveBeenCalled();
    });

    it('debe lanzar ConflictException (409) si ya hay una sincronización en curso', async () => {
      const httpService = (service as any).httpService;
      const callsBefore = (httpService.get as jest.Mock).mock.calls.length;
      // Primera llamada: consume un lote y se bloquea en la pausa entre lotes.
      let releaseGate: () => void;
      const gate = new Promise<void>((resolve) => {
        releaseGate = resolve;
      });
      let callCount = 0;
      (httpService.get as jest.Mock).mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return of({ data: { result: [] } }) as any;
        }
        // Llamadas posteriores: retornan una promesa que solo se libera al final.
        return new Promise((resolve) => {
          gate.then(() => resolve({ data: { result: [] } }));
        }) as any;
      });
      (pickRepository.findOne as jest.Mock) = jest.fn().mockResolvedValue(null);

      const first = service.syncFromExternalApi({
        fromDate: '2026-10-10',
        toDate: '2026-10-11',
      });
      // Dar tiempo a que la primera pase el primer await y quede RUNNING.
      await new Promise(process.nextTick);
      await new Promise(process.nextTick);

      // Segunda llamada mientras la primera sigue en RUNNING.
      await expect(
        service.syncFromExternalApi({ fromDate: '2026-10-10', toDate: '2026-10-11' }),
      ).rejects.toThrow(/sincronización en curso/i);

      releaseGate!();
      const result = await first;
      expect(result.state).toBe('COMPLETED');
      // Tras terminar se puede volver a sincronizar.
      (httpService.get as jest.Mock).mockImplementation(() => of({ data: { result: [] } }) as any);
      const second = await service.syncFromExternalApi({
        fromDate: '2026-10-10',
        toDate: '2026-10-11',
      });
      expect(second.state).toBe('COMPLETED');
    });

    it('getSyncStatus debe informar IDLE con contexto de decisión desde la BD', async () => {
      const draws: Partial<PickEntity>[] = [
        { id: 1, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 13:30'), draw: 'Dia', dia: 'Sábado', fijo: '098', decena: 9, unidad: 8, centena: 0 },
        { id: 2, fechaExacta: new Date('2026-10-10'), fecha: new Date('2026-10-10 21:45'), draw: 'Noche', dia: 'Sábado', fijo: '168', decena: 6, unidad: 8, centena: 1 },
      ];
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue(draws);

      const status = await service.getSyncStatus();
      expect(status.state).toBe('IDLE');
      expect(status.decisionContext.latestDraw?.number2Digits).toBe('68');
      expect(status.decisionContext.penultimateDraw?.number2Digits).toBe('98');
      expect(status.decisionContext.areStrictlyConsecutive).toBe(true);
      expect(status.decisionContext.expectedNextTurn).toEqual({
        expectedDate: '2026-10-11',
        expectedDraw: 'Dia',
      });
    });

    it('addTirada debe retornar INSERTED para tiradas nuevas y SKIPPED sin espera para existentes', async () => {
      makeQueryBuilderMock(pickRepository, null);
      (pickRepository.findOne as jest.Mock) = jest.fn().mockResolvedValue(null);
      (pickRepository.find as jest.Mock) = jest.fn().mockResolvedValue([]);
      (pickRepository.save as jest.Mock) = jest.fn().mockResolvedValue({ id: 1 });

      const inserted = await service.addTirada(tiradaNueva({ _id: 't-new' }));
      expect(inserted).toBe('INSERTED');

      (pickRepository.findOne as jest.Mock) = jest.fn().mockResolvedValue({ id: 2 });
      const skipped = await service.addTirada(tiradaNueva({ _id: 't-old' }));
      expect(skipped).toBe('SKIPPED');
    });
  });
});
