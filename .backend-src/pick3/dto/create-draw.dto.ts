import {
  IsEnum,
  IsString,
  Length,
  IsOptional,
  IsInt,
  Min,
  Max,
  Matches,
} from 'class-validator';
import { DrawType } from '../entities/pick3-draw.entity';

export class CreateDrawDto {
  @IsString()
  drawDate: string;

  @IsEnum(DrawType)
  drawType: DrawType;

  @IsString()
  @Length(3, 3)
  @Matches(/^[0-9]{3}$/, {
    message: 'El número debe ser de 3 dígitos (000-999)',
  })
  number: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9)
  fireball?: number;
}
