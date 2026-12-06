import { Type, ValidationPipe } from '@nestjs/common';
import { StudentPageDto } from '../auth/dto/student-page.dto';
import { AssignmentPageDto } from '../grupos/dto/assignment-page.dto';
import { ResultadosQueryDto } from '../resultados/dto/resultados-query.dto';

describe('HTTP query validation', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  const decode = (metatype: Type, input: Record<string, unknown>) =>
    pipe.transform(input, { type: 'query', metatype });

  it('keeps typed defaults and accepts the zero cursor', async () => {
    await expect(decode(StudentPageDto, {})).resolves.toMatchObject({
      page: 1,
      limit: 10,
    });
    await expect(
      decode(AssignmentPageDto, { after: '0', kind: 'grupo', limit: '20' }),
    ).resolves.toMatchObject({ after: 0, kind: 'grupo', limit: 20 });
  });

  const rejected: Array<[Type, Record<string, unknown>]> = [
    [StudentPageDto, { page: '0' }],
    [StudentPageDto, { limit: '101' }],
    [StudentPageDto, { group: '1.5' }],
    [StudentPageDto, { grupoId: '1' }],
    [AssignmentPageDto, { kind: 'todos' }],
    [AssignmentPageDto, { after: '-1' }],
    [AssignmentPageDto, { recipientId: '2147483648' }],
    [AssignmentPageDto, { limit: ['2', '3'] }],
    [ResultadosQueryDto, { tipo: 123 }],
    [ResultadosQueryDto, { limit: '101' }],
  ];
  it.each(rejected)(
    'rejects an invalid or unexpected HTTP query parameter',
    async (dto, input) => {
      await expect(decode(dto, input)).rejects.toMatchObject({ status: 400 });
    },
  );
});
