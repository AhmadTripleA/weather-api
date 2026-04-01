import { WeatherProvider } from '../../weather-provider/weather-provider.entity';
import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('weather_provider_call_logs')
export class WeatherProviderCallLogs {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: false })
  provider_id: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'boolean', nullable: false, default: false })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  error_message?: string | null;

  // **Relations**

  @JoinColumn({ name: 'provider_id' })
  @ManyToOne(() => WeatherProvider, (provider) => provider.call_logs, { onDelete: 'CASCADE' })
  provider: WeatherProvider;
}
