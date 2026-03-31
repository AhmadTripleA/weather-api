import { WeatherProvider } from 'src/modules/weather-provider/weather-provider.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('weather_request_logs')
export class WeatherRequestLogs {
  @PrimaryGeneratedColumn('uuid')
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', nullable: false, length: 255 })
  user_agent: string;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  location_query: string;

  @Column({ type: 'float', nullable: true })
  latitude: number;

  @Column({ type: 'float', nullable: true })
  longitude: number;

  @Column({ type: 'varchar', nullable: false, length: 255 })
  provider_id: string;

  @Column({ type: 'int2', nullable: false })
  http_code: number;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  // **Relations**

  @JoinColumn({ name: 'provider_id', referencedColumnName: 'id' })
  @ManyToOne(() => WeatherProvider, (provider) => provider.call_logs)
  provider: WeatherProvider;
}
