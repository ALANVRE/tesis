import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tests') // Así se llamará la tabla en PostgreSQL
export class Test {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  nombre: string;

  @Column({ type: 'text' })
  descripcion: string;

  @Column({ type: 'text', nullable: true })
  instrucciones: string | null;

  @Column({ type: 'int', nullable: true })
  versionPublicada: number | null;

  @Column({ default: true })
  activo: boolean;

  @Column({ type: 'varchar', length: 50 })
  tiempo: string;

  @Column({ type: 'int' })
  preguntas: number;

  @Column({ type: 'varchar', length: 30, default: 'CHASIDE' })
  tipo: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  fechaCreacion: Date;
}
