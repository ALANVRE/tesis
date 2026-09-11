import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

@Entity('preguntas')
export class Pregunta {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  testId: number;

  @Column({ type: 'text' })
  texto: string;

  @Column({ type: 'json' })
  opciones: string[];

  @Column({ type: 'varchar', length: 50 })
  area: string;

  @Column({ type: 'varchar', length: 50 })
  tipo: string;

  @Column({ type: 'int', default: 0 })
  orden: number;
}
