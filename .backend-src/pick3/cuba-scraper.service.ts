import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class CubaScraperService {
  private readonly logger = new Logger(CubaScraperService.name);

  constructor(private readonly httpService: HttpService) {}

  // Utilidad para dar formato YYYY-MM-DD
  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Utilidad para pausar ejecuciones y evitar bloqueos por tasa de peticiones (rate limit)
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Recorre la API día por día desde la fecha de inicio hasta hoy.
   */
  async scrapeHistorySince2000(year: number) {
    const fromDate = new Date(`${year}-01-01T00:00:00`);
    const today = new Date();

    const currentDate = new Date(fromDate);

    while (currentDate <= today) {
      const formattedDate = this.formatDate(currentDate);

      // Si la API acepta consultar el mismo día en datefrom y dateto:
      const formattedDateFrom = formattedDate;
      const formattedDateTo = formattedDate;

      const url = `https://bolitacuba.com/api/bolita_cuba/tiradas?os=web&currentPage=1&sort=DESC&find=&draw=&day=&datefrom=${formattedDateFrom}&dateto=${formattedDateTo}&limit=12`;

      try {
        this.logger.log(`Consultando fecha: ${formattedDate}`);
        const response: any = await firstValueFrom(this.httpService.get(url));
        const data = response.data;

        // Aquí procesas y guardas los datos obtenidos
        // await this.saveData(data);
      } catch (error: unknown) {
        this.logger.error(
          `Error consultando la fecha ${formattedDate}:`,
          (error as Error).message,
        );
      }

      // Pausa respetuosa de 500ms para no saturar el servidor remoto
      await this.delay(500);

      // Avanzar un día
      currentDate.setDate(currentDate.getDate() + 1);
    }
  }
}
