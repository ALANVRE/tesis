import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Roles } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

@Roles(['admin'])
class RestrictedController {
  regular() {}

  @Roles(['student'])
  student() {}
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it.each([
    ['regular', undefined, false],
    ['regular', 'student', false],
    ['regular', 'admin', true],
    ['student', 'admin', false],
    ['student', 'student', true],
  ] as const)(
    'enforces the configured role for %s with %s',
    (method, role, expected) => {
      const context = new ExecutionContextHost(
        [role ? { user: { rol: role } } : {}],
        RestrictedController,
        RestrictedController.prototype[method],
      );
      expect(guard.canActivate(context)).toBe(expected);
    },
  );
});
