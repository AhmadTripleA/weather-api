import { WeatherProvider } from 'src/modules/weather-provider/weather-provider.entity';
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
  @Column({ type: 'uuid', primary: true })
  id: string;

  @Column({ type: 'varchar', nullable: false })
  provider_id: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  // **Relations**

  @JoinColumn({ name: 'provider_id', referencedColumnName: 'id' })
  @ManyToOne(() => WeatherProvider, (provider) => provider.call_logs)
  provider: WeatherProvider;
}
