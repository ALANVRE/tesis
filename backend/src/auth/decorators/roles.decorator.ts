import { Reflector } from '@nestjs/core';
import type { User } from '../entities/user.entity';

export const Roles = Reflector.createDecorator<User['rol'][]>();
