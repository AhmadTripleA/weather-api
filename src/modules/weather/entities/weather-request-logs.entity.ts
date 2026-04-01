import { WeatherProvider } from '../../weather-provider/weather-provider.entity';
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
  id: string;

  @Column({ type: 'varchar', nullable: false, length: 255 })
  user_agent: string;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  location_query?: string | null;

  @Column({ type: 'float', nullable: true })
  latitude?: number | null;

  @Column({ type: 'float', nullable: true })
  longitude?: number | null;

  @Column({ type: 'uuid', nullable: true })
  provider_id?: string | null;

  @Column({ type: 'int2', nullable: false })
  http_code: number;

  @Column({ type: 'boolean', nullable: false, default: false })
  success: boolean;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  // **Relations**

  @JoinColumn({ name: 'provider_id' })
  @ManyToOne(() => WeatherProvider, (provider) => provider.request_logs, { onDelete: 'SET NULL' })
  provider: WeatherProvider;
}
