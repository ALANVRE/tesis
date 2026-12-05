import { JWT_SCOPE, jwtSecret } from '../auth.config';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity';

interface JwtPayload {
  sub: number;
  exp: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: jwtSecret(),
      algorithms: ['HS256'],
      ...JWT_SCOPE,
    });
  }

  async validate(payload: JwtPayload): Promise<User> {
    if (
      !Number.isSafeInteger(payload?.sub) ||
      payload.sub < 1 ||
      !Number.isSafeInteger(payload.exp)
    ) {
      throw new UnauthorizedException();
    }
    const user = await this.usersRepository.findOne({
      where: { id: payload.sub },
    });
    if (!user || (user.rol !== 'admin' && user.rol !== 'student')) {
      throw new UnauthorizedException();
    }
    return user;
  }
}
