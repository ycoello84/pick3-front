import { Test, TestingModule } from '@nestjs/testing';
import { Pick3Controller } from './pick3.controller';
import { Pick3Service } from './pick3.service';

describe('Pick3Controller', () => {
  let controller: Pick3Controller;
  let service: Pick3Service;

  const mockPick3Service = {
    recordNewDraw: jest.fn(),
    fetchData: jest.fn(),
    addTirada: jest.fn(),
    getNumberHistorySummary: jest.fn(),
    getConsecutiveNumbersSummary: jest.fn(),
    getDaySummary: jest.fn(),
    getDateSummary: jest.fn(),
    getRecentDaysSummary: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [Pick3Controller],
      providers: [
        {
          provide: Pick3Service,
          useValue: mockPick3Service,
        },
      ],
    }).compile();

    controller = module.get<Pick3Controller>(Pick3Controller);
    service = module.get<Pick3Service>(Pick3Service);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('GET history/:number', () => {
    it('debe llamar a getNumberHistorySummary con el número proporcionado y retornar el resultado', async () => {
      const mockSummary = {
        number: '63',
        decena: 6,
        unidad: 3,
        totalOccurrences: 10,
        lastNumber: 97,
        beforeNumber: 42,
        nextSummary: { totalTransitions: 10 },
        beforeSummary: { totalTransitions: 10 },
        recentDraws: [],
      };

      mockPick3Service.getNumberHistorySummary.mockResolvedValue(mockSummary);

      const result = await controller.getNumberHistorySummary('63');

      expect(mockPick3Service.getNumberHistorySummary).toHaveBeenCalledWith(
        '63',
      );
      expect(result).toEqual(mockSummary);
    });
  });

  describe('GET consecutive/:first/:second', () => {
    it('debe llamar a getConsecutiveNumbersSummary con first y second de los route params', async () => {
      const mockConsecutiveResult = {
        query: { firstNumber: '98', secondNumber: '68' },
        numberSummary: { totalOccurrences: 2 },
        decenaSummary: { totalOccurrences: 5 },
        unidadSummary: { totalOccurrences: 4 },
      };

      mockPick3Service.getConsecutiveNumbersSummary.mockResolvedValue(
        mockConsecutiveResult,
      );

      const result = await controller.getConsecutiveSummary('98', '68');

      expect(
        mockPick3Service.getConsecutiveNumbersSummary,
      ).toHaveBeenCalledWith('98', '68', undefined);
      expect(result).toEqual(mockConsecutiveResult);
    });
  });

  describe('GET consecutive (Query params)', () => {
    it('debe llamar a getConsecutiveNumbersSummary con first y second pasados por query params', async () => {
      const mockConsecutiveResult = {
        query: { firstNumber: '98', secondNumber: '68' },
      };

      mockPick3Service.getConsecutiveNumbersSummary.mockResolvedValue(
        mockConsecutiveResult,
      );

      const result = await controller.getConsecutiveSummaryByQuery('98', '68');

      expect(
        mockPick3Service.getConsecutiveNumbersSummary,
      ).toHaveBeenCalledWith('98', '68', undefined);
      expect(result).toEqual(mockConsecutiveResult);
    });
  });

  describe('GET day/:day y GET day (Query params)', () => {
    const mockDaySummary = {
      day: 'Lunes',
      dayOfWeek: 1,
      drawFilter: 'ALL',
      totalDraws: 15,
      mostFrequentNumber: { number: '63', count: 5, percentage: 33.33 },
      mostFrequentDecena: { decena: 6, count: 8, percentage: 53.33 },
      mostFrequentUnidad: { unidad: 3, count: 7, percentage: 46.67 },
      topNumbers: [{ number: '63', count: 5, percentage: 33.33 }],
      topDecenas: [{ decena: 6, count: 8, percentage: 53.33 }],
      topUnidades: [{ unidad: 3, count: 7, percentage: 46.67 }],
      allDecenas: [],
      allUnidades: [],
      recentDraws: [],
    };

    it('debe llamar a getDaySummary mediante GET /pick3/day/:day', async () => {
      mockPick3Service.getDaySummary.mockResolvedValue(mockDaySummary);

      const result = await controller.getDaySummary('lunes', 'dia');

      expect(mockPick3Service.getDaySummary).toHaveBeenCalledWith(
        'lunes',
        'dia',
      );
      expect(result).toEqual(mockDaySummary);
    });

    it('debe llamar a getDaySummary mediante GET /pick3/day (Query params)', async () => {
      mockPick3Service.getDaySummary.mockResolvedValue(mockDaySummary);

      const result = await controller.getDaySummaryByQuery('lunes', undefined);

      expect(mockPick3Service.getDaySummary).toHaveBeenCalledWith(
        'lunes',
        undefined,
      );
      expect(result).toEqual(mockDaySummary);
    });

    it('debe llamar a getDaySummary mediante GET /pick3/summary/day/:day', async () => {
      mockPick3Service.getDaySummary.mockResolvedValue(mockDaySummary);

      const result = await controller.getDaySummaryByPath('lunes', undefined);

      expect(mockPick3Service.getDaySummary).toHaveBeenCalledWith(
        'lunes',
        undefined,
      );
      expect(result).toEqual(mockDaySummary);
    });

    it('debe llamar a getDaySummary mediante GET /pick3/summary/day (Query params)', async () => {
      mockPick3Service.getDaySummary.mockResolvedValue(mockDaySummary);

      const result = await controller.getDaySummaryBySummaryQuery(
        'lunes',
        'noche',
      );

      expect(mockPick3Service.getDaySummary).toHaveBeenCalledWith(
        'lunes',
        'noche',
      );
      expect(result).toEqual(mockDaySummary);
    });
  });

  describe('GET date-summary y variantes por mes y día', () => {
    const mockDateSummary = {
      month: 1,
      monthName: 'Enero',
      day: 2,
      queryType: 'MONTH_AND_DAY',
      drawFilter: 'ALL',
      totalDraws: 5,
      mostFrequentNumber: { number: '12', count: 3, percentage: 60 },
      mostFrequentDecena: { decena: 1, count: 3, percentage: 60 },
      mostFrequentUnidad: { unidad: 2, count: 3, percentage: 60 },
      topNumbers: [{ number: '12', count: 3, percentage: 60 }],
      topDecenas: [{ decena: 1, count: 3, percentage: 60 }],
      topUnidades: [{ unidad: 2, count: 3, percentage: 60 }],
      allDecenas: [],
      allUnidades: [],
      recentDraws: [],
    };

    it('debe llamar a getDateSummary con mes y dia por query params (GET /pick3/date-summary)', async () => {
      mockPick3Service.getDateSummary.mockResolvedValue(mockDateSummary);

      const result = await controller.getDateSummary(
        '1',
        '2',
        undefined,
        undefined,
        'dia',
      );

      expect(mockPick3Service.getDateSummary).toHaveBeenCalledWith(
        '1',
        '2',
        'dia',
      );
      expect(result).toEqual(mockDateSummary);
    });

    it('debe llamar a getDateSummary mediante alias GET /pick3/summary/date', async () => {
      mockPick3Service.getDateSummary.mockResolvedValue(mockDateSummary);

      const result = await controller.getDateSummaryAlias(
        undefined,
        undefined,
        '1',
        '2',
        undefined,
      );

      expect(mockPick3Service.getDateSummary).toHaveBeenCalledWith(
        '1',
        '2',
        undefined,
      );
      expect(result).toEqual(mockDateSummary);
    });

    it('debe llamar a getDateSummary mediante GET /pick3/date/:mes/:dia', async () => {
      mockPick3Service.getDateSummary.mockResolvedValue(mockDateSummary);

      const result = await controller.getDateSummaryByRoute(
        '1',
        '2',
        undefined,
      );

      expect(mockPick3Service.getDateSummary).toHaveBeenCalledWith(
        '1',
        '2',
        undefined,
      );
      expect(result).toEqual(mockDateSummary);
    });

    it('debe llamar a getDateSummary solo con mes mediante GET /pick3/month/:mes', async () => {
      mockPick3Service.getDateSummary.mockResolvedValue({
        ...mockDateSummary,
        day: null,
        queryType: 'MONTH_ONLY',
      });

      const result = await controller.getMonthSummaryByRoute('1', undefined);

      expect(mockPick3Service.getDateSummary).toHaveBeenCalledWith(
        '1',
        undefined,
        undefined,
      );
      expect(result.queryType).toBe('MONTH_ONLY');
    });

    it('debe llamar a getDateSummary solo con día mediante GET /pick3/day-of-month/:dia', async () => {
      mockPick3Service.getDateSummary.mockResolvedValue({
        ...mockDateSummary,
        month: null,
        monthName: null,
        queryType: 'DAY_ONLY',
      });

      const result = await controller.getDayOfMonthSummaryByRoute(
        '2',
        undefined,
      );

      expect(mockPick3Service.getDateSummary).toHaveBeenCalledWith(
        undefined,
        '2',
        undefined,
      );
      expect(result.queryType).toBe('DAY_ONLY');
    });
  });

  describe('GET recent-days y variantes', () => {
    const mockRecentSummary = {
      daysRequested: 7,
      daysFound: 7,
      startDate: '2026-10-08',
      endDate: '2026-10-14',
      drawFilter: 'ALL',
      totalDraws: 14,
      decenas: {
        total: 14,
        mostFrequent: { decena: 4, value: '4', count: 3, percentage: 21.43 },
        leastFrequent: { decena: 9, value: '9', count: 0, percentage: 0 },
        topDecenas: [],
        allDecenas: [],
        digitsDetail: [],
        parity: {
          even: 8,
          odd: 6,
          evenPercentage: 57.14,
          oddPercentage: 42.86,
        },
      },
      unidades: {
        total: 14,
        mostFrequent: { unidad: 2, value: '2', count: 4, percentage: 28.57 },
        leastFrequent: { unidad: 0, value: '0', count: 0, percentage: 0 },
        topUnidades: [],
        allUnidades: [],
        digitsDetail: [],
        parity: { even: 7, odd: 7, evenPercentage: 50, oddPercentage: 50 },
      },
      doubles: { total: 1, percentage: 7.14, occurrences: [] },
      topNumbers: [],
      mostFrequentNumber: null,
      dailyBreakdown: [],
      recentDraws: [],
    };

    it('debe llamar a getRecentDaysSummary sin parámetros (por defecto) mediante GET /pick3/recent-days', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue(
        mockRecentSummary,
      );

      const result = await controller.getRecentDaysSummary(
        undefined,
        undefined,
        undefined,
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        undefined,
        undefined,
      );
      expect(result).toEqual(mockRecentSummary);
    });

    it('debe llamar a getRecentDaysSummary con parámetro days por query params', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue({
        ...mockRecentSummary,
        daysRequested: 30,
      });

      const result = await controller.getRecentDaysSummary(
        '30',
        undefined,
        'dia',
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '30',
        'dia',
      );
      expect(result.daysRequested).toBe(30);
    });

    it('debe llamar a getRecentDaysSummary con parámetro dias (en español) por query params', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue({
        ...mockRecentSummary,
        daysRequested: 15,
      });

      const result = await controller.getRecentDaysSummary(
        undefined,
        '15',
        undefined,
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '15',
        undefined,
      );
      expect(result.daysRequested).toBe(15);
    });

    it('debe llamar a getRecentDaysSummary por ruta GET /pick3/recent-days/:days', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue({
        ...mockRecentSummary,
        daysRequested: 14,
      });

      const result = await controller.getRecentDaysSummaryByRoute(
        '14',
        'noche',
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '14',
        'noche',
      );
      expect(result.daysRequested).toBe(14);
    });

    it('debe llamar a getRecentDaysSummary mediante alias GET /pick3/summary/recent-days', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue(
        mockRecentSummary,
      );

      const result = await controller.getSummaryRecentDays(
        '7',
        undefined,
        undefined,
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '7',
        undefined,
      );
      expect(result).toEqual(mockRecentSummary);
    });

    it('debe llamar a getRecentDaysSummary mediante alias por ruta GET /pick3/summary/recent-days/:days', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue(
        mockRecentSummary,
      );

      const result = await controller.getSummaryRecentDaysByRoute(
        '7',
        undefined,
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '7',
        undefined,
      );
      expect(result).toEqual(mockRecentSummary);
    });

    it('debe llamar a getRecentDaysSummary mediante alias corto GET /pick3/summary/recent', async () => {
      mockPick3Service.getRecentDaysSummary.mockResolvedValue(
        mockRecentSummary,
      );

      const result = await controller.getSummaryRecentAlias(
        '10',
        undefined,
        undefined,
      );

      expect(mockPick3Service.getRecentDaysSummary).toHaveBeenCalledWith(
        '10',
        undefined,
      );
      expect(result).toEqual(mockRecentSummary);
    });
  });
});
