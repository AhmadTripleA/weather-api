import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { WeatherProviderCallLogs } from '../weather/entities/weather-provider-call-logs.entity';
import { WeatherRequestLogs } from '../weather/entities/weather-request-logs.entity';

@Entity('weather_provider')
export class WeatherProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: false, length: 100, unique: true })
  code: string;

  @Column({ type: 'varchar', nullable: false, length: 255 })
  label: string;

  @Column({ type: 'smallint', nullable: false })
  order: number;

  @Column({ type: 'boolean', nullable: false, default: true })
  active: boolean;

  // **Relations**

  @OneToMany(() => WeatherProviderCallLogs, (callLogs) => callLogs.provider)
  call_logs: WeatherProviderCallLogs[];

  @OneToMany(() => WeatherRequestLogs, (requestLogs) => requestLogs.provider)
  request_logs: WeatherRequestLogs[];
}
