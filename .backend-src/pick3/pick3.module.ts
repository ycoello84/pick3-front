import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Pick3Controller } from './pick3.controller';
import { Pick3Service } from './pick3.service';
import { Pick3Draw } from './entities/pick3-draw.entity';
import { Pick3NumberStat } from './entities/pick3-number-stat.entity';
import { PickEntity } from './entities/pick.entity';
import { PickHistoryEntity } from './entities/pick-history.entity';
import { HttpModule } from '@nestjs/axios';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Pick3Draw,
      Pick3NumberStat,
      PickEntity,
      PickHistoryEntity,
    ]),
    HttpModule,
  ],
  controllers: [Pick3Controller],
  providers: [Pick3Service],
})
export class Pick3Module {}
