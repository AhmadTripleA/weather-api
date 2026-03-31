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

  @Column({ type: 'varchar', nullable: false })
  provider_id: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @Column({ type: 'boolean', nullable: false, default: false })
  success: boolean;

  // **Relations**

  @JoinColumn({ name: 'provider_id', referencedColumnName: 'id' })
  @ManyToOne(() => WeatherProvider, (provider) => provider.call_logs)
  provider: WeatherProvider;
}
